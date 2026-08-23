"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readJsonResponse } from "@/app/lib/readJsonResponse";

type TopRow = {
  ticker: string;
  side: string;
  entry: number;
  stop: number;
  target: number;
  rr: number;
  prob: number;
  score: number;
  strategy: string;
  price: number;
};

type ScanPayload = {
  scannedAt: string;
  activeStrategy: string;
  adaptReady: boolean;
  top10: TopRow[];
  error?: string;
};

type Guess = {
  id: string;
  scannedAt: string;
  ticker: string;
  strategyId: string;
  side: string;
  entry: number;
  rewardRiskProb: number;
  outcome: "OPEN" | "WIN" | "LOSS" | "TIMEOUT";
  rMultiple: number | null;
};

type StatsPayload = {
  totalGuesses: number;
  open: number;
  wins: number;
  losses: number;
  timeouts: number;
  accuracy: number | null;
  avgR: number | null;
  activeStrategy: string;
  adaptReady: boolean;
  recentGuesses: Guess[];
  error?: string;
};

const REFRESH_MS = 60_000;

function pct(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${(v * 100).toFixed(0)}%`;
}

function fmtTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "—";
  }
}

export default function HomePage() {
  const [scan, setScan] = useState<ScanPayload | null>(null);
  const [stats, setStats] = useState<StatsPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(true);
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const [scanRes, statsRes] = await Promise.all([
        fetch("/api/scan", { cache: "no-store" }),
        fetch("/api/stats?resolve=1", { cache: "no-store" }),
      ]);
      const scanData = await readJsonResponse<ScanPayload>(scanRes);
      const statsData = await readJsonResponse<StatsPayload>(statsRes);
      if (!scanRes.ok || scanData.error) throw new Error(scanData.error || "Scan failed");
      if (!statsRes.ok || statsData.error) throw new Error(statsData.error || "Stats failed");
      setScan(scanData);
      setStats(statsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refresh failed");
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => {
      void refresh();
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [live, refresh]);

  return (
    <main className="shell">
      <header className="bar">
        <span className="title">Scanner</span>
        <span className="meta">
          {scan ? scan.activeStrategy : "—"}
          {stats?.adaptReady ? " · adaptive" : ""}
        </span>
        <div className="actions">
          <label className="toggle">
            <input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} />
            Live
          </label>
          <button type="button" onClick={() => void refresh()} disabled={busy}>
            {busy ? "…" : "Refresh"}
          </button>
        </div>
      </header>

      {error ? <p className="err">{error}</p> : null}

      <div className="split">
        <section className="pane">
          <h2>Top 10</h2>
          <p className="sub">
            {scan ? fmtTime(scan.scannedAt) : "—"} · by P(+3R before −1R)
          </p>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Ticker</th>
                <th>Side</th>
                <th>Prob</th>
                <th>R:R</th>
                <th>Strategy</th>
              </tr>
            </thead>
            <tbody>
              {(scan?.top10 ?? []).map((row, i) => (
                <tr key={`${row.ticker}-${i}`}>
                  <td>{i + 1}</td>
                  <td className="sym">{row.ticker}</td>
                  <td>{row.side}</td>
                  <td>{pct(row.prob)}</td>
                  <td>1:{row.rr}</td>
                  <td className="muted">{row.strategy}</td>
                </tr>
              ))}
              {!scan?.top10?.length && !busy ? (
                <tr>
                  <td colSpan={6} className="muted">
                    No setups
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </section>

        <section className="pane">
          <h2>Results</h2>
          <div className="stats">
            <div>
              <span className="label">Accuracy</span>
              <strong>{pct(stats?.accuracy)}</strong>
            </div>
            <div>
              <span className="label">W / L / T</span>
              <strong>
                {stats?.wins ?? 0} / {stats?.losses ?? 0} / {stats?.timeouts ?? 0}
              </strong>
            </div>
            <div>
              <span className="label">Open</span>
              <strong>{stats?.open ?? 0}</strong>
            </div>
            <div>
              <span className="label">Avg R</span>
              <strong>
                {stats?.avgR == null ? "—" : stats.avgR.toFixed(2)}
              </strong>
            </div>
          </div>

          <h3>Past</h3>
          <div className="history">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Ticker</th>
                  <th>Prob</th>
                  <th>Out</th>
                  <th>R</th>
                </tr>
              </thead>
              <tbody>
                {(stats?.recentGuesses ?? []).map((g) => (
                  <tr key={g.id}>
                    <td>{fmtTime(g.scannedAt)}</td>
                    <td className="sym">{g.ticker}</td>
                    <td>{pct(g.rewardRiskProb)}</td>
                    <td>{g.outcome}</td>
                    <td>{g.rMultiple == null ? "—" : g.rMultiple.toFixed(1)}</td>
                  </tr>
                ))}
                {!stats?.recentGuesses?.length ? (
                  <tr>
                    <td colSpan={5} className="muted">
                      No history yet
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
