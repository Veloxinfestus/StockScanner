import type { FeatureSnapshot, TradeSetup } from "./types";
import type { StrategyId } from "./strategies";

/**
 * Build a 1:3 R:R setup for the chosen side using ATR / structure / VWAP.
 */
export function buildSetupForSide(
  features: FeatureSnapshot,
  side: "long" | "short",
  rewardRiskProb: number | null = null
): TradeSetup {
  const price = features.price;
  const atr = Math.max(features.atr, price * 0.005);

  if (side === "long") {
    let stop = price - atr * 1.1;
    if (features.previousDayLow && features.previousDayLow < price) {
      stop = Math.min(stop, features.previousDayLow - atr * 0.15);
    }
    if (features.vwap && features.vwap < price) {
      stop = Math.min(stop, features.vwap - atr * 0.1);
    }
    const risk = Math.max(price - stop, price * 0.004);
    stop = price - risk;
    const p = rewardRiskProb;
    return {
      side: "long",
      entry: Number(price.toFixed(4)),
      stop: Number(stop.toFixed(4)),
      target1R: Number((price + risk).toFixed(4)),
      target2R: Number((price + risk * 2).toFixed(4)),
      target3R: Number((price + risk * 3).toFixed(4)),
      riskPerShare: Number(risk.toFixed(4)),
      rewardRisk: 3,
      estimatedTp3BeforeSl1: p,
      expectedValueR: p != null ? Number((p * 3 - (1 - p) * 1).toFixed(3)) : null,
    };
  }

  let stop = price + atr * 1.1;
  if (features.previousDayHigh && features.previousDayHigh > price) {
    stop = Math.max(stop, features.previousDayHigh + atr * 0.15);
  }
  const risk = Math.max(stop - price, price * 0.004);
  stop = price + risk;
  const p = rewardRiskProb;
  return {
    side: "short",
    entry: Number(price.toFixed(4)),
    stop: Number(stop.toFixed(4)),
    target1R: Number((price - risk).toFixed(4)),
    target2R: Number((price - risk * 2).toFixed(4)),
    target3R: Number((price - risk * 3).toFixed(4)),
    riskPerShare: Number(risk.toFixed(4)),
    rewardRisk: 3,
    estimatedTp3BeforeSl1: p,
    expectedValueR: p != null ? Number((p * 3 - (1 - p) * 1).toFixed(3)) : null,
  };
}

/** Legacy helper used by older paths. */
export function buildSetup(features: FeatureSnapshot, confluenceScore: number): TradeSetup {
  if (confluenceScore >= 55) return buildSetupForSide(features, "long");
  if (confluenceScore <= 40) return buildSetupForSide(features, "short");
  return {
    side: "none",
    entry: features.price,
    stop: features.price,
    target1R: features.price,
    target2R: features.price,
    target3R: features.price,
    riskPerShare: 0,
    rewardRisk: 0,
    estimatedTp3BeforeSl1: null,
    expectedValueR: null,
  };
}

export function inferSide(
  features: FeatureSnapshot,
  strategyId: StrategyId,
  confluenceScore: number
): "long" | "short" | "none" {
  if (strategyId === "reversal") {
    if (features.rsi < 40) return "long";
    if (features.rsi > 60) return "short";
  }
  if (strategyId === "gap_and_go") {
    if (features.gapPct >= 1.5) return "long";
    if (features.gapPct <= -1.5) return "short";
  }
  if (confluenceScore >= 54) return "long";
  if (confluenceScore <= 42) return "short";
  if (features.ema9 > features.ema21 && features.rsi >= 48) return "long";
  if (features.ema9 < features.ema21 && features.rsi <= 52) return "short";
  return "none";
}

/**
 * Estimate P(+3R before −1R) from confluence, strategy fit, and adaptive prior.
 */
export function estimateRewardRiskProb(params: {
  confluenceScore: number;
  strategyFit: number;
  strategyWinRate: number | null;
  relativeVolume: number;
  rejected: boolean;
}): number {
  if (params.rejected) return 0.15;
  const base = 0.42;
  const conf = (params.confluenceScore - 50) / 100;
  const fit = (params.strategyFit - 0.5) * 0.35;
  const hist = params.strategyWinRate != null ? (params.strategyWinRate - 0.5) * 0.4 : 0;
  const vol = Math.min(0.08, Math.max(-0.05, (params.relativeVolume - 1) * 0.04));
  const raw = base + conf * 0.45 + fit + hist + vol;
  return Number(Math.max(0.05, Math.min(0.92, raw)).toFixed(4));
}
