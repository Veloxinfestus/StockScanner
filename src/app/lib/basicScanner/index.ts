import { evaluateAvoidFlags } from "./avoid";
import { buildConfluence } from "./confluence";
import { fetchBenchmarkReturns, fetchDailyBars, fetchIntradayBars } from "./data";
import { extractFeatures } from "./features";
import { appendGuesses, computeStrategyWeights, type GuessRecord } from "./guesses";
import { appendFeatureSnapshots } from "./history";
import { etSessionBucket } from "./indicators";
import { resolveOpenGuesses } from "./resolve";
import {
  buildSetupForSide,
  estimateRewardRiskProb,
  inferSide,
} from "./setups";
import {
  scoreStrategies,
  weightedStrategyScore,
  STRATEGY_BY_ID,
  type StrategyId,
} from "./strategies";
import type { BasicScanResult, FactorCard, FeatureSnapshot, ScanCandidate, TradeSetup } from "./types";

export const DEFAULT_BASIC_UNIVERSE = [
  "AAPL",
  "MSFT",
  "NVDA",
  "AMD",
  "TSLA",
  "META",
  "AMZN",
  "GOOGL",
  "AVGO",
  "NFLX",
  "PLTR",
  "COIN",
  "SMCI",
  "MU",
  "CRM",
  "UBER",
  "SHOP",
  "HOOD",
  "JPM",
  "XOM",
  "BA",
  "DIS",
  "NKE",
  "SOFI",
];

export type RankedPick = ScanCandidate & {
  strategyId: StrategyId;
  strategyLabel: string;
  strategyFit: number;
  rewardRiskProb: number;
};

export type EngineScanResult = BasicScanResult & {
  activeStrategy: StrategyId;
  adaptReady: boolean;
  top10: RankedPick[];
  guessesLogged: number;
  resolvedThisRun: number;
};

export type BasicScanOptions = {
  symbols?: string[];
  persist?: boolean;
  includeRejected?: boolean;
  limit?: number;
  /** Resolve open guesses before ranking (default true). */
  resolve?: boolean;
};

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next;
      next += 1;
      results[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
  return results;
}

function uniqueSymbols(symbols: string[]): string[] {
  return [...new Set(symbols.map((s) => s.toUpperCase()))];
}

export async function runBasicScan(options: BasicScanOptions = {}): Promise<EngineScanResult> {
  const symbols = uniqueSymbols(options.symbols ?? DEFAULT_BASIC_UNIVERSE);
  const persist = options.persist !== false;
  const includeRejected = options.includeRejected ?? false;
  const limit = options.limit ?? 10;
  const shouldResolve = options.resolve !== false;
  const scannedAt = new Date();

  let resolvedThisRun = 0;
  if (shouldResolve) {
    try {
      const res = await resolveOpenGuesses(40);
      resolvedThisRun = res.updated;
    } catch {
      resolvedThisRun = 0;
    }
  }

  const { weights, activeStrategy, adaptReady, strategies } = await computeStrategyWeights();
  const winRateByStrategy = Object.fromEntries(
    strategies.map((s) => [s.strategyId, s.winRate])
  ) as Record<StrategyId, number | null>;

  const market = await fetchBenchmarkReturns();
  const marketCtx = {
    spyChangePct: market.spyChangePct,
    qqqChangePct: market.qqqChangePct,
    spyReturn: market.spyReturn5,
    qqqReturn: market.qqqReturn5,
  };

  const scanned = await mapPool(symbols, 4, async (ticker): Promise<RankedPick | null> => {
    try {
      const [intraday, daily] = await Promise.all([
        fetchIntradayBars(ticker, "5m", "5d"),
        fetchDailyBars(ticker, "3mo"),
      ]);
      const features = extractFeatures(ticker, intraday, daily, marketCtx, scannedAt);
      if (!features) return null;

      const { factors, score } = buildConfluence(features);
      const { fits } = scoreStrategies(features);
      const { strategyId } = weightedStrategyScore(fits, weights);
      const fit = fits[strategyId];
      const side = inferSide(features, strategyId, score);
      if (side === "none") return null;

      const rewardRiskProb = estimateRewardRiskProb({
        confluenceScore: score,
        strategyFit: fit,
        strategyWinRate: winRateByStrategy[strategyId],
        relativeVolume: features.relativeVolume,
        rejected: false,
      });

      const setup = buildSetupForSide(features, side, rewardRiskProb);
      const avoid = evaluateAvoidFlags(features, setup);
      if (avoid.rejected && !includeRejected) return null;

      const adjustedProb = avoid.rejected
        ? Math.min(rewardRiskProb, 0.2)
        : rewardRiskProb;

      return {
        ticker,
        features,
        factors,
        confluenceScore: score,
        setup: { ...setup, estimatedTp3BeforeSl1: adjustedProb },
        avoid: avoid.flags,
        rejected: avoid.rejected,
        rejectReasons: avoid.reasons,
        strategyId,
        strategyLabel: STRATEGY_BY_ID[strategyId].label,
        strategyFit: Number(fit.toFixed(3)),
        rewardRiskProb: Number(adjustedProb.toFixed(4)),
        // stash weighted strategy score in unused field via confluence boost for sort stability
      };
    } catch {
      return null;
    }
  });

  let candidates = scanned.filter((c): c is RankedPick => c != null);
  // Rank by reward/risk probability (primary), then EV, then confluence.
  candidates.sort((a, b) => {
    if (b.rewardRiskProb !== a.rewardRiskProb) return b.rewardRiskProb - a.rewardRiskProb;
    const evA = a.setup.expectedValueR ?? -99;
    const evB = b.setup.expectedValueR ?? -99;
    if (evB !== evA) return evB - evA;
    return b.confluenceScore - a.confluenceScore;
  });

  const top10 = candidates.slice(0, Math.min(10, limit));

  let loggedSnapshots = 0;
  let guessesLogged = 0;
  if (persist && top10.length) {
    loggedSnapshots = await appendFeatureSnapshots(
      top10.map((c) => ({
        features: c.features,
        confluenceScore: c.confluenceScore,
        setup: c.setup,
      }))
    );
    const guesses: GuessRecord[] = top10
      .filter((c) => c.setup.side !== "none")
      .map((c) => ({
        id: `${c.ticker}:${scannedAt.toISOString()}:${c.strategyId}`,
        scannedAt: scannedAt.toISOString(),
        ticker: c.ticker,
        strategyId: c.strategyId,
        side: c.setup.side as "long" | "short",
        entry: c.setup.entry,
        stop: c.setup.stop,
        target3R: c.setup.target3R,
        riskPerShare: c.setup.riskPerShare,
        rewardRiskProb: c.rewardRiskProb,
        confluenceScore: c.confluenceScore,
        outcome: "OPEN",
        resolvedAt: null,
        rMultiple: null,
        resolutionPrice: null,
      }));
    guessesLogged = await appendGuesses(guesses);
  }

  return {
    scannedAt: scannedAt.toISOString(),
    sessionBucket: etSessionBucket(scannedAt),
    universeSize: symbols.length,
    market: {
      spyChangePct: market.spyChangePct,
      qqqChangePct: market.qqqChangePct,
    },
    candidates: top10,
    loggedSnapshots,
    activeStrategy,
    adaptReady,
    top10,
    guessesLogged,
    resolvedThisRun,
  };
}

// Re-exports used by API routes / UI
export type { FeatureSnapshot, FactorCard, TradeSetup, ScanCandidate, StrategyId };
