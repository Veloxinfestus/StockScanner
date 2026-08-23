import { promises as fs } from "node:fs";
import path from "node:path";
import type { FeatureSnapshot, TradeSetup } from "./types";

export type LabeledSnapshot = {
  id: string;
  features: FeatureSnapshot;
  confluenceScore: number;
  setup: TradeSetup;
  /** Filled later by a resolver / backfill job. */
  outcomes: {
    reachedPlus1R: boolean | null;
    reachedPlus2R: boolean | null;
    reachedPlus3R: boolean | null;
    reachedMinus1R: boolean | null;
    plus3RBeforeMinus1R: boolean | null;
    mfeR: number | null;
    maeR: number | null;
    return5m: number | null;
    return15m: number | null;
    return30m: number | null;
    return1h: number | null;
    returnClose: number | null;
  };
};

const DATA_DIR = process.env.STOCK_SCANNER_DATA_DIR
  ? path.resolve(process.env.STOCK_SCANNER_DATA_DIR)
  : path.join(process.cwd(), "scan-data");
const LOG_FILE = path.join(DATA_DIR, "basic_feature_log.json");

async function readLog(): Promise<LabeledSnapshot[]> {
  try {
    const raw = await fs.readFile(LOG_FILE, "utf8");
    const parsed = JSON.parse(raw) as LabeledSnapshot[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeLog(rows: LabeledSnapshot[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(LOG_FILE, JSON.stringify(rows, null, 2), "utf8");
}

export async function appendFeatureSnapshots(
  rows: Array<{
    features: FeatureSnapshot;
    confluenceScore: number;
    setup: TradeSetup;
  }>
): Promise<number> {
  if (!rows.length) return 0;
  const existing = await readLog();
  const stamped = rows.map((row) => ({
    id: `${row.features.ticker}:${row.features.scannedAt}`,
    features: row.features,
    confluenceScore: row.confluenceScore,
    setup: row.setup,
    outcomes: {
      reachedPlus1R: null,
      reachedPlus2R: null,
      reachedPlus3R: null,
      reachedMinus1R: null,
      plus3RBeforeMinus1R: null,
      mfeR: null,
      maeR: null,
      return5m: null,
      return15m: null,
      return30m: null,
      return1h: null,
      returnClose: null,
    },
  }));

  const byId = new Map(existing.map((r) => [r.id, r]));
  for (const row of stamped) byId.set(row.id, row);
  const merged = [...byId.values()].slice(-5_000);
  await writeLog(merged);
  return stamped.length;
}

/**
 * Conditional stats helper: given a predicate on features, summarize labeled outcomes.
 * Returns nulls when sample size is too small — avoids pretending weak history is edge.
 */
export async function conditionalStats(
  predicate: (row: LabeledSnapshot) => boolean,
  minSamples = 30
): Promise<{
  samples: number;
  winRate3R: number | null;
  avgMfeR: number | null;
  avgMaeR: number | null;
} | null> {
  const rows = (await readLog()).filter(predicate);
  const labeled = rows.filter((r) => r.outcomes.plus3RBeforeMinus1R != null);
  if (labeled.length < minSamples) {
    return {
      samples: labeled.length,
      winRate3R: null,
      avgMfeR: null,
      avgMaeR: null,
    };
  }
  const wins = labeled.filter((r) => r.outcomes.plus3RBeforeMinus1R).length;
  const mfes = labeled.map((r) => r.outcomes.mfeR).filter((v): v is number => v != null);
  const maes = labeled.map((r) => r.outcomes.maeR).filter((v): v is number => v != null);
  return {
    samples: labeled.length,
    winRate3R: wins / labeled.length,
    avgMfeR: mfes.length ? mfes.reduce((a, b) => a + b, 0) / mfes.length : null,
    avgMaeR: maes.length ? maes.reduce((a, b) => a + b, 0) / maes.length : null,
  };
}
