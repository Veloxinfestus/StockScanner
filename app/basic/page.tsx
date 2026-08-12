"use client";

import { useCallback, useState } from "react";
import { readJsonResponse } from "@/app/lib/readJsonResponse";

type FactorSignal = "bullish" | "bearish" | "neutral" | "mixed";

type FactorCard = {
  id: string;
  label: string;
  signal: FactorSignal;
  score: number;
  detail: string;
};

type AvoidFlag = {
  code: string;
  severity: "warn" | "block";
  message: string;
};

type TradeSetup = {
  side: "long" | "short" | "none";
  entry: number;
  stop: number;
  target1R: number;
  target2R: number;
  target3R: number;
  riskPerShare: number;
  rewardRisk: number;
  estimatedTp3BeforeSl1: number | null;
  expectedValueR: number | null;
};

type ScanCandidate = {
  ticker: string;
  confluenceScore: number;
  factors: FactorCard[];
  setup: TradeSetup;
  avoid: AvoidFlag[];
  rejected: boolean;
  rejectReasons: string[];
  features: {
    price: number;
    rsi: number;
    relativeVolume: number;
    gapPct: number;
    trend: string;
    atrPct: number;
    distanceFromVwapPct: number | null;
    candlePatterns: string[];
    sessionBucket: string;
  };
};

type BasicScanResult = {
  scannedAt: string;
  sessionBucket: string;
  universeSize: number;
  market: { spyChangePct: number | null; qqqChangePct: number | null };
  candidates: ScanCandidate[];
  loggedSnapshots: number;
  error?: string;
};

function signalDot(signal: FactorSignal): string {
  if (signal === "bullish") return "bg-emerald-400";
  if (signal === "bearish") return "bg-rose-400";
  if (signal === "mixed") return "bg-amber-400";
  return "bg-slate-500";
}

function fmtPct(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
}

export default function BasicScannerPage() {
  const [symbols, setSymbols] = useState("AAPL,MSFT,NVDA,AMD,TSLA,META,AMZN,GOOGL,PLTR,COIN");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BasicScanResult | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const runScan = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        symbols: symbols.trim(),
        limit: "20",
        persist: "1",
      });
      const res = await fetch(`/api/basic-scan?${params.toString()}`, { cache: "no-store" });
      const data = await readJsonResponse<BasicScanResult>(res);
      if (!res.ok || data.error) {
        throw new Error(data.error || `Scan failed (${res.status})`);
      }
      setResult(data);
      setExpanded(data.candidates[0]?.ticker ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scan failed");
    } finally {
      setLoading(false);
    }
  }, [symbols]);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400/80">Basic scanner</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl">
          Confluence + R:R
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-400">
          Scores multi-factor confluence, proposes a 1:3 risk/reward setup, and logs feature snapshots
          for later statistical labeling. Does not assume indicators work — history decides.
        </p>
      </div>

      <section className="rounded-2xl border border-white/[0.08] bg-slate-900/60 p-4 sm:p-5">
        <label className="block text-xs font-medium uppercase tracking-wider text-slate-400" htmlFor="symbols">
          Symbols
        </label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <input
            id="symbols"
            value={symbols}
            onChange={(e) => setSymbols(e.target.value)}
            className="w-full flex-1 rounded-xl border border-white/[0.1] bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-400/40 focus:ring-2"
            placeholder="AAPL,NVDA,TSLA"
          />
          <button
            type="button"
            onClick={runScan}
            disabled={loading}
            className="rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Scanning…" : "Run scan"}
          </button>
        </div>
        {error ? <p className="mt-3 text-sm text-rose-400">{error}</p> : null}
      </section>

      {result ? (
        <section className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-400">
            <span>
              Session <span className="text-slate-200">{result.sessionBucket}</span>
            </span>
            <span className="text-slate-600">·</span>
            <span>
              SPY <span className="text-slate-200">{fmtPct(result.market.spyChangePct)}</span>
            </span>
            <span className="text-slate-600">·</span>
            <span>
              QQQ <span className="text-slate-200">{fmtPct(result.market.qqqChangePct)}</span>
            </span>
            <span className="text-slate-600">·</span>
            <span>
              Logged <span className="text-slate-200">{result.loggedSnapshots}</span> snapshots
            </span>
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/[0.08]">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-white/[0.03] text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">Ticker</th>
                  <th className="px-4 py-3 font-semibold">Score</th>
                  <th className="px-4 py-3 font-semibold">Side</th>
                  <th className="px-4 py-3 font-semibold">Entry / Stop / 3R</th>
                  <th className="px-4 py-3 font-semibold">RVOL</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {result.candidates.map((c) => {
                  const open = expanded === c.ticker;
                  return (
                    <tr key={c.ticker} className="border-t border-white/[0.06] align-top">
                      <td className="px-4 py-3" colSpan={6}>
                        <button
                          type="button"
                          onClick={() => setExpanded(open ? null : c.ticker)}
                          className="flex w-full flex-col gap-3 text-left"
                        >
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-6 sm:items-center">
                            <div className="font-semibold text-slate-100">{c.ticker}</div>
                            <div className="tabular-nums text-cyan-300">{c.confluenceScore.toFixed(1)}</div>
                            <div className="uppercase text-slate-300">{c.setup.side}</div>
                            <div className="tabular-nums text-slate-300">
                              {c.setup.side === "none"
                                ? "—"
                                : `${c.setup.entry.toFixed(2)} / ${c.setup.stop.toFixed(2)} / ${c.setup.target3R.toFixed(2)}`}
                            </div>
                            <div className="tabular-nums text-slate-300">
                              {c.features.relativeVolume.toFixed(2)}×
                            </div>
                            <div
                              className={
                                c.rejected ? "text-rose-400" : "text-emerald-400"
                              }
                            >
                              {c.rejected ? "Avoid" : "Candidate"}
                            </div>
                          </div>
                        </button>

                        {open ? (
                          <div className="mt-3 grid gap-4 border-t border-white/[0.06] pt-3 lg:grid-cols-[1.2fr_0.8fr]">
                            <div>
                              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                Factor scorecard
                              </p>
                              <div className="space-y-2">
                                {c.factors.map((f) => (
                                  <div
                                    key={f.id}
                                    className="flex items-start gap-3 rounded-xl bg-slate-950/70 px-3 py-2"
                                  >
                                    <span
                                      className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${signalDot(f.signal)}`}
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-baseline justify-between gap-2">
                                        <span className="font-medium text-slate-200">{f.label}</span>
                                        <span className="text-xs tabular-nums text-slate-500">
                                          {f.score >= 0 ? "+" : ""}
                                          {f.score.toFixed(2)}
                                        </span>
                                      </div>
                                      <p className="truncate text-xs text-slate-500">{f.detail}</p>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>

                            <div className="space-y-3">
                              <div className="rounded-xl bg-slate-950/70 p-3">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                  Setup
                                </p>
                                <dl className="mt-2 space-y-1 text-sm text-slate-300">
                                  <div className="flex justify-between gap-3">
                                    <dt>Trend</dt>
                                    <dd className="text-slate-100">{c.features.trend}</dd>
                                  </div>
                                  <div className="flex justify-between gap-3">
                                    <dt>RSI</dt>
                                    <dd className="tabular-nums">{c.features.rsi.toFixed(1)}</dd>
                                  </div>
                                  <div className="flex justify-between gap-3">
                                    <dt>Gap</dt>
                                    <dd className="tabular-nums">{fmtPct(c.features.gapPct)}</dd>
                                  </div>
                                  <div className="flex justify-between gap-3">
                                    <dt>vs VWAP</dt>
                                    <dd className="tabular-nums">
                                      {fmtPct(c.features.distanceFromVwapPct)}
                                    </dd>
                                  </div>
                                  <div className="flex justify-between gap-3">
                                    <dt>P(+3R before −1R)</dt>
                                    <dd className="text-slate-500">needs history</dd>
                                  </div>
                                </dl>
                              </div>

                              {c.avoid.length ? (
                                <div className="rounded-xl bg-slate-950/70 p-3">
                                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                    Avoid flags
                                  </p>
                                  <ul className="mt-2 space-y-1 text-xs">
                                    {c.avoid.map((f) => (
                                      <li
                                        key={f.code}
                                        className={
                                          f.severity === "block" ? "text-rose-400" : "text-amber-400"
                                        }
                                      >
                                        {f.message}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ) : null}

                              {c.features.candlePatterns.length ? (
                                <p className="text-xs text-slate-500">
                                  Candles: {c.features.candlePatterns.join(", ")}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </main>
  );
}
