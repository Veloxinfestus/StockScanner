import { NextResponse } from "next/server";
import { DEFAULT_BASIC_UNIVERSE, runBasicScan } from "@/app/lib/basicScanner";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Live top-10 scan ranked by reward/risk probability. */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const symbolsParam = searchParams.get("symbols");
    const symbols = symbolsParam
      ? symbolsParam
          .split(",")
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean)
      : DEFAULT_BASIC_UNIVERSE;

    const result = await runBasicScan({
      symbols,
      limit: 10,
      persist: searchParams.get("persist") !== "0",
      includeRejected: false,
      resolve: searchParams.get("resolve") !== "0",
    });

    return NextResponse.json({
      scannedAt: result.scannedAt,
      sessionBucket: result.sessionBucket,
      universeSize: result.universeSize,
      market: result.market,
      activeStrategy: result.activeStrategy,
      adaptReady: result.adaptReady,
      guessesLogged: result.guessesLogged,
      resolvedThisRun: result.resolvedThisRun,
      top10: result.top10.map((c) => ({
        ticker: c.ticker,
        side: c.setup.side,
        entry: c.setup.entry,
        stop: c.setup.stop,
        target: c.setup.target3R,
        rr: c.setup.rewardRisk,
        prob: c.rewardRiskProb,
        score: c.confluenceScore,
        strategy: c.strategyLabel,
        strategyId: c.strategyId,
        rvol: c.features.relativeVolume,
        price: c.features.price,
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Scan failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  return GET(request);
}
