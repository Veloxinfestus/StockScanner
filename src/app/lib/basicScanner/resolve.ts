import { fetchIntradayBars } from "./data";
import { listGuesses, updateGuesses, type GuessOutcome, type GuessRecord } from "./guesses";

const TIMEOUT_MS = 3 * 60 * 60 * 1000; // 3 hours

/**
 * Resolve OPEN guesses using post-signal 5m bars.
 * Conservative: if stop and target both pierced in same bar → LOSS.
 */
export async function resolveOpenGuesses(limit = 30): Promise<{
  checked: number;
  updated: number;
}> {
  const open = (await listGuesses()).filter((g) => g.outcome === "OPEN").slice(-limit);
  if (!open.length) return { checked: 0, updated: 0 };

  const byTicker = new Map<string, GuessRecord[]>();
  for (const g of open) {
    const list = byTicker.get(g.ticker) ?? [];
    list.push(g);
    byTicker.set(g.ticker, list);
  }

  const updates = new Map<string, GuessRecord>();
  const now = Date.now();

  for (const [ticker, guesses] of byTicker) {
    let bars;
    try {
      bars = await fetchIntradayBars(ticker, "5m", "5d");
    } catch {
      continue;
    }
    for (const guess of guesses) {
      const signalMs = Date.parse(guess.scannedAt);
      const after = bars.filter((b) => b.time > signalMs);
      if (!after.length) {
        if (now - signalMs > TIMEOUT_MS) {
          updates.set(guess.id, {
            ...guess,
            outcome: "TIMEOUT",
            resolvedAt: new Date().toISOString(),
            rMultiple: 0,
            resolutionPrice: guess.entry,
          });
        }
        continue;
      }

      let outcome: GuessOutcome | null = null;
      let resolutionPrice: number | null = null;
      let rMultiple: number | null = null;

      for (const bar of after) {
        if (guess.side === "long") {
          const hitStop = bar.low <= guess.stop;
          const hitTp = bar.high >= guess.target3R;
          if (hitStop && hitTp) {
            outcome = "LOSS";
            resolutionPrice = guess.stop;
            rMultiple = -1;
            break;
          }
          if (hitStop) {
            outcome = "LOSS";
            resolutionPrice = guess.stop;
            rMultiple = -1;
            break;
          }
          if (hitTp) {
            outcome = "WIN";
            resolutionPrice = guess.target3R;
            rMultiple = 3;
            break;
          }
        } else {
          const hitStop = bar.high >= guess.stop;
          const hitTp = bar.low <= guess.target3R;
          if (hitStop && hitTp) {
            outcome = "LOSS";
            resolutionPrice = guess.stop;
            rMultiple = -1;
            break;
          }
          if (hitStop) {
            outcome = "LOSS";
            resolutionPrice = guess.stop;
            rMultiple = -1;
            break;
          }
          if (hitTp) {
            outcome = "WIN";
            resolutionPrice = guess.target3R;
            rMultiple = 3;
            break;
          }
        }
      }

      if (!outcome && now - signalMs > TIMEOUT_MS) {
        const last = after[after.length - 1];
        const move =
          guess.side === "long" ? last.close - guess.entry : guess.entry - last.close;
        outcome = "TIMEOUT";
        resolutionPrice = last.close;
        rMultiple = guess.riskPerShare > 0 ? move / guess.riskPerShare : 0;
      }

      if (outcome) {
        updates.set(guess.id, {
          ...guess,
          outcome,
          resolvedAt: new Date().toISOString(),
          rMultiple: rMultiple != null ? Number(rMultiple.toFixed(3)) : null,
          resolutionPrice,
        });
      }
    }
  }

  if (!updates.size) return { checked: open.length, updated: 0 };

  await updateGuesses((rows) => rows.map((r) => updates.get(r.id) ?? r));
  return { checked: open.length, updated: updates.size };
}
