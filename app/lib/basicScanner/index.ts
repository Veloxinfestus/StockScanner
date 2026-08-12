import { evaluateAvoidFlags } from "./avoid";
import { buildConfluence } from "./confluence";
import { fetchBenchmarkReturns, fetchDailyBars, fetchIntradayBars } from "./data";
import { extractFeatures } from "./features";
import { appendFeatureSnapshots } from "./history";
import { etSessionBucket } from "./indicators";
import { buildSetup } from "./setups";
import type { BasicScanResult, ScanCandidate } from "./types";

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
];

export type BasicScanOptions = {
  symbols?: string[];
  /** Persist feature snapshots for later statistical labeling. */
  persist?: boolean;
  /** Include rejected names in the response (still ranked lower). */
  includeRejected?: boolean;
  limit?: number;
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

export async function runBasicScan(options: BasicScanOptions = {}): Promise<BasicScanResult> {
  const symbols = [...new Set((options.symbols ?? DEFAULT_BASIC_UNIVERSE).map((s) => s.toUpperCase()))];
  const persist = options.persist !== false;
  const includeRejected = options.includeRejected ?? true;
  const limit = options.limit ?? 25;
  const scannedAt = new Date();

  const market = await fetchBenchmarkReturns();
  const marketCtx = {
    spyChangePct: market.spyChangePct,
    qqqChangePct: market.qqqChangePct,
    spyReturn: market.spyReturn5,
    qqqReturn: market.qqqReturn5,
  };

  const scanned = await mapPool(symbols, 4, async (ticker): Promise<ScanCandidate | null> => {
    try {
      const [intraday, daily] = await Promise.all([
        fetchIntradayBars(ticker, "5m", "5d"),
        fetchDailyBars(ticker, "3mo"),
      ]);
      const features = extractFeatures(ticker, intraday, daily, marketCtx, scannedAt);
      if (!features) return null;

      const { factors, score } = buildConfluence(features);
      const setup = buildSetup(features, score);
      const avoid = evaluateAvoidFlags(features, setup);

      return {
        ticker,
        features,
        factors,
        confluenceScore: score,
        setup,
        avoid: avoid.flags,
        rejected: avoid.rejected,
        rejectReasons: avoid.reasons,
      };
    } catch {
      return null;
    }
  });

  let candidates = scanned.filter((c): c is ScanCandidate => c != null);
  candidates.sort((a, b) => {
    if (a.rejected !== b.rejected) return a.rejected ? 1 : -1;
    return b.confluenceScore - a.confluenceScore;
  });

  if (!includeRejected) candidates = candidates.filter((c) => !c.rejected);
  candidates = candidates.slice(0, limit);

  let loggedSnapshots = 0;
  if (persist && candidates.length) {
    loggedSnapshots = await appendFeatureSnapshots(
      candidates.map((c) => ({
        features: c.features,
        confluenceScore: c.confluenceScore,
        setup: c.setup,
      }))
    );
  }

  return {
    scannedAt: scannedAt.toISOString(),
    sessionBucket: etSessionBucket(scannedAt),
    universeSize: symbols.length,
    market: {
      spyChangePct: market.spyChangePct,
      qqqChangePct: market.qqqChangePct,
    },
    candidates,
    loggedSnapshots,
  };
}
