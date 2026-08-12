import { runBasicScan } from "../app/lib/basicScanner/index";

async function main() {
  const r = await runBasicScan({
    symbols: ["AAPL", "NVDA", "TSLA"],
    limit: 3,
    persist: true,
  });
  console.log(
    JSON.stringify(
      {
        scannedAt: r.scannedAt,
        session: r.sessionBucket,
        market: r.market,
        logged: r.loggedSnapshots,
        top: r.candidates.map((c) => ({
          t: c.ticker,
          score: c.confluenceScore,
          side: c.setup.side,
          rejected: c.rejected,
          reasons: c.rejectReasons,
          factors: c.factors.map((f) => `${f.label}:${f.signal}`),
        })),
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
