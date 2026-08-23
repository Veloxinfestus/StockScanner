import { promises as fs } from "node:fs";
import path from "node:path";
import { STRATEGY_IDS, type StrategyId } from "./strategies";

function dataDir(): string {
  return process.env.STOCK_SCANNER_DATA_DIR
    ? path.resolve(process.env.STOCK_SCANNER_DATA_DIR)
    : path.join(process.cwd(), "scan-data");
}

export type GuessOutcome = "OPEN" | "WIN" | "LOSS" | "TIMEOUT";

export type GuessRecord = {
  id: string;
  scannedAt: string;
  ticker: string;
  strategyId: StrategyId;
  side: "long" | "short";
  entry: number;
  stop: number;
  target3R: number;
  riskPerShare: number;
  /** Model probability of +3R before −1R (0..1). */
  rewardRiskProb: number;
  confluenceScore: number;
  outcome: GuessOutcome;
  resolvedAt: string | null;
  rMultiple: number | null;
  resolutionPrice: number | null;
};

export type StrategyStats = {
  strategyId: StrategyId;
  samples: number;
  wins: number;
  losses: number;
  timeouts: number;
  open: number;
  winRate: number | null;
  avgR: number | null;
  weight: number;
};

export type ScannerStats = {
  totalGuesses: number;
  open: number;
  resolved: number;
  wins: number;
  losses: number;
  timeouts: number;
  accuracy: number | null;
  avgR: number | null;
  activeStrategy: StrategyId;
  adaptReady: boolean;
  strategies: StrategyStats[];
  recentGuesses: GuessRecord[];
};

const MIN_SAMPLES_TO_ADAPT = 8;
const RECENT_WINDOW = 40;

async function readGuesses(): Promise<GuessRecord[]> {
  try {
    const raw = await fs.readFile(path.join(dataDir(), "guesses.json"), "utf8");
    const parsed = JSON.parse(raw) as GuessRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeGuesses(rows: GuessRecord[]): Promise<void> {
  const dir = dataDir();
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, "guesses.json"), JSON.stringify(rows, null, 2), "utf8");
}

export async function appendGuesses(rows: GuessRecord[]): Promise<number> {
  if (!rows.length) return 0;
  const existing = await readGuesses();
  const byId = new Map(existing.map((r) => [r.id, r]));
  for (const row of rows) byId.set(row.id, row);
  const merged = [...byId.values()].slice(-2_000);
  await writeGuesses(merged);
  return rows.length;
}

export async function listGuesses(): Promise<GuessRecord[]> {
  return readGuesses();
}

export async function updateGuesses(mutator: (rows: GuessRecord[]) => GuessRecord[]): Promise<GuessRecord[]> {
  const rows = await readGuesses();
  const next = mutator(rows);
  await writeGuesses(next);
  return next;
}

function mean(nums: number[]): number | null {
  if (!nums.length) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export async function computeStrategyWeights(): Promise<{
  weights: Record<StrategyId, number>;
  activeStrategy: StrategyId;
  adaptReady: boolean;
  strategies: StrategyStats[];
}> {
  const guesses = await readGuesses();
  const recent = guesses.slice(-RECENT_WINDOW);
  const strategies: StrategyStats[] = STRATEGY_IDS.map((strategyId) => {
    const rows = recent.filter((g) => g.strategyId === strategyId);
    const wins = rows.filter((g) => g.outcome === "WIN").length;
    const losses = rows.filter((g) => g.outcome === "LOSS").length;
    const timeouts = rows.filter((g) => g.outcome === "TIMEOUT").length;
    const open = rows.filter((g) => g.outcome === "OPEN").length;
    const decided = wins + losses;
    const avgR = mean(
      rows.filter((g) => g.rMultiple != null).map((g) => g.rMultiple as number)
    );
    const winRate = decided > 0 ? wins / decided : null;
    // Base weight 1; boost winners, cut losers once we have samples.
    let weight = 1;
    if (decided >= 3 && winRate != null) {
      weight = clampWeight(0.35 + winRate * 1.4 + (avgR ?? 0) * 0.15);
    }
    return {
      strategyId,
      samples: rows.length,
      wins,
      losses,
      timeouts,
      open,
      winRate,
      avgR,
      weight: Number(weight.toFixed(3)),
    };
  });

  const resolvedCount = recent.filter((g) => g.outcome === "WIN" || g.outcome === "LOSS").length;
  const adaptReady = resolvedCount >= MIN_SAMPLES_TO_ADAPT;

  const weights = {} as Record<StrategyId, number>;
  for (const s of strategies) weights[s.strategyId] = adaptReady ? s.weight : 1;

  const ranked = [...strategies].sort((a, b) => {
    if (adaptReady) return b.weight - a.weight;
    return b.samples - a.samples;
  });
  const activeStrategy = ranked[0]?.strategyId ?? "momentum";

  return { weights, activeStrategy, adaptReady, strategies };
}

function clampWeight(v: number): number {
  return Math.max(0.25, Math.min(2.2, v));
}

export async function getScannerStats(): Promise<ScannerStats> {
  const guesses = await readGuesses();
  const { weights, activeStrategy, adaptReady, strategies } = await computeStrategyWeights();
  void weights;

  const wins = guesses.filter((g) => g.outcome === "WIN").length;
  const losses = guesses.filter((g) => g.outcome === "LOSS").length;
  const timeouts = guesses.filter((g) => g.outcome === "TIMEOUT").length;
  const open = guesses.filter((g) => g.outcome === "OPEN").length;
  const decided = wins + losses;
  const avgR = mean(
    guesses.filter((g) => g.rMultiple != null).map((g) => g.rMultiple as number)
  );

  return {
    totalGuesses: guesses.length,
    open,
    resolved: wins + losses + timeouts,
    wins,
    losses,
    timeouts,
    accuracy: decided > 0 ? wins / decided : null,
    avgR,
    activeStrategy,
    adaptReady,
    strategies,
    recentGuesses: [...guesses].reverse().slice(0, 40),
  };
}
