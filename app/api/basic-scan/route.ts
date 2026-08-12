import { NextResponse } from "next/server";
import { DEFAULT_BASIC_UNIVERSE, runBasicScan } from "@/app/lib/basicScanner";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * Basic confluence scanner — feature snapshot + factor scorecard + R:R setup.
 * GET /api/basic-scan?symbols=AAPL,NVDA&limit=20&persist=1
 */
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
    const limit = Number(searchParams.get("limit") ?? "20");
    const persist = searchParams.get("persist") !== "0";
    const includeRejected = searchParams.get("includeRejected") !== "0";

    const result = await runBasicScan({
      symbols,
      limit: Number.isFinite(limit) ? Math.min(Math.max(limit, 1), 50) : 20,
      persist,
      includeRejected,
    });

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Basic scan failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      symbols?: string[];
      limit?: number;
      persist?: boolean;
      includeRejected?: boolean;
    };

    const result = await runBasicScan({
      symbols: body.symbols?.length ? body.symbols : DEFAULT_BASIC_UNIVERSE,
      limit: body.limit ?? 20,
      persist: body.persist !== false,
      includeRejected: body.includeRejected !== false,
    });

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Basic scan failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
