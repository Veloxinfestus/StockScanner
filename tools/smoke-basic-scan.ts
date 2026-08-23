import { runBasicScan } from "../src/app/lib/basicScanner/index";
import { getScannerStats } from "../src/app/lib/basicScanner/guesses";

async function main() {
  const r = await runBasicScan({
    symbols: ["AAPL", "NVDA", "TSLA", "AMD", "META", "MSFT", "AMZN", "GOOGL", "PLTR", "HOOD"],
    limit: 10,
    persist: true,
    resolve: true,
  });
  const stats = await getScannerStats();
  console.log(
    JSON.stringify(
      {
        activeStrategy: r.activeStrategy,
        adaptReady: r.adaptReady,
        top10: r.top10.map((c) => ({
          t: c.ticker,
          side: c.setup.side,
          prob: c.rewardRiskProb,
          strategy: c.strategyLabel,
        })),
        guessesLogged: r.guessesLogged,
        accuracy: stats.accuracy,
        open: stats.open,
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
