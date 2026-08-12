import type { FeatureSnapshot, TradeSetup } from "./types";

/**
 * Risk/reward setup detection.
 * Objective function for the scanner: P(+3R before −1R) with positive EV after costs.
 * Until labeled history accumulates, estimatedTp3BeforeSl1 stays null.
 */
export function buildSetup(
  features: FeatureSnapshot,
  confluenceScore: number
): TradeSetup {
  const price = features.price;
  const atr = Math.max(features.atr, price * 0.005);

  const preferLong = confluenceScore >= 55;
  const preferShort = confluenceScore <= 40;

  if (!preferLong && !preferShort) {
    return {
      side: "none",
      entry: price,
      stop: price,
      target1R: price,
      target2R: price,
      target3R: price,
      riskPerShare: 0,
      rewardRisk: 0,
      estimatedTp3BeforeSl1: null,
      expectedValueR: null,
    };
  }

  if (preferLong) {
    // Stop: below recent structure / ATR
    let stop = price - atr * 1.1;
    if (features.previousDayLow && features.previousDayLow < price) {
      stop = Math.min(stop, features.previousDayLow - atr * 0.15);
    }
    if (features.vwap && features.vwap < price) {
      stop = Math.min(stop, features.vwap - atr * 0.1);
    }
    const risk = Math.max(price - stop, price * 0.004);
    stop = price - risk;
    return {
      side: "long",
      entry: Number(price.toFixed(4)),
      stop: Number(stop.toFixed(4)),
      target1R: Number((price + risk).toFixed(4)),
      target2R: Number((price + risk * 2).toFixed(4)),
      target3R: Number((price + risk * 3).toFixed(4)),
      riskPerShare: Number(risk.toFixed(4)),
      rewardRisk: 3,
      estimatedTp3BeforeSl1: null,
      expectedValueR: null,
    };
  }

  let stop = price + atr * 1.1;
  if (features.previousDayHigh && features.previousDayHigh > price) {
    stop = Math.max(stop, features.previousDayHigh + atr * 0.15);
  }
  const risk = Math.max(stop - price, price * 0.004);
  stop = price + risk;
  return {
    side: "short",
    entry: Number(price.toFixed(4)),
    stop: Number(stop.toFixed(4)),
    target1R: Number((price - risk).toFixed(4)),
    target2R: Number((price - risk * 2).toFixed(4)),
    target3R: Number((price - risk * 3).toFixed(4)),
    riskPerShare: Number(risk.toFixed(4)),
    rewardRisk: 3,
    estimatedTp3BeforeSl1: null,
    expectedValueR: null,
  };
}
