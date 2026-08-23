import { clamp } from "./indicators";
import type { FeatureSnapshot } from "./types";

export const STRATEGY_IDS = [
  "momentum",
  "breakout",
  "gap_and_go",
  "orb",
  "vwap",
  "pullback",
  "reversal",
  "volume_spike",
  "support_resistance",
  "trend_continuation",
] as const;

export type StrategyId = (typeof STRATEGY_IDS)[number];

export type StrategyDefinition = {
  id: StrategyId;
  label: string;
  /** 0..1 fit for this name under current features. */
  fit: (f: FeatureSnapshot) => number;
};

function n(v: number | null | undefined, d = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : d;
}

export const STRATEGIES: StrategyDefinition[] = [
  {
    id: "momentum",
    label: "Momentum",
    fit: (f) => {
      const rsi = clamp((f.rsi - 52) / 18, 0, 1);
      const streak = clamp(f.consecutiveGreen / 4, 0, 1);
      const macd = f.macdHist > 0 ? 0.7 : 0.2;
      const trend = f.trend === "uptrend" ? 1 : f.trend === "sideways" ? 0.35 : 0.1;
      return clamp(rsi * 0.3 + streak * 0.25 + macd * 0.2 + trend * 0.25, 0, 1);
    },
  },
  {
    id: "breakout",
    label: "Breakout",
    fit: (f) => {
      const abovePdh =
        f.previousDayHigh && f.price > f.previousDayHigh
          ? clamp((f.price - f.previousDayHigh) / Math.max(f.atr, 0.01), 0, 1)
          : 0;
      const vol = clamp((f.relativeVolume - 1) / 1.8, 0, 1);
      const bb = clamp((f.bbPercentB - 0.7) / 0.3, 0, 1);
      return clamp(abovePdh * 0.45 + vol * 0.35 + bb * 0.2, 0, 1);
    },
  },
  {
    id: "gap_and_go",
    label: "Gap & Go",
    fit: (f) => {
      const gap = clamp((f.gapPct - 1.5) / 5, 0, 1);
      const hold = f.gapPct > 0 && f.distanceFromVwapPct != null && f.distanceFromVwapPct >= -0.3 ? 0.8 : 0.25;
      const vol = clamp((f.relativeVolume - 1.2) / 2, 0, 1);
      const morning = /09:|10:00/.test(f.sessionBucket) ? 1 : 0.35;
      return clamp(gap * 0.4 + hold * 0.2 + vol * 0.25 + morning * 0.15, 0, 1);
    },
  },
  {
    id: "orb",
    label: "Opening Range",
    fit: (f) => {
      const morning = /09:3|09:4|10:00/.test(f.sessionBucket) ? 1 : 0.2;
      const vol = clamp((f.relativeVolume - 0.9) / 1.5, 0, 1);
      const rangePress = clamp(Math.abs(f.bbPercentB - 0.5) * 2, 0, 1);
      return clamp(morning * 0.45 + vol * 0.3 + rangePress * 0.25, 0, 1);
    },
  },
  {
    id: "vwap",
    label: "VWAP",
    fit: (f) => {
      const d = n(f.distanceFromVwapPct);
      const reclaim = d >= 0 && d < 1.2 ? 0.9 : d > 0 ? 0.45 : 0.15;
      const slopeProxy = f.ema9 > f.ema21 ? 0.7 : 0.3;
      const vol = clamp((f.relativeVolume - 0.8) / 1.2, 0, 1);
      return clamp(reclaim * 0.5 + slopeProxy * 0.25 + vol * 0.25, 0, 1);
    },
  },
  {
    id: "pullback",
    label: "Pullback",
    fit: (f) => {
      const trendUp = f.trend === "uptrend" || f.ema9 > f.ema21 ? 1 : 0.2;
      const dip = clamp((58 - f.rsi) / 18, 0, 1);
      const nearMa = Math.abs(f.price - f.ema21) / Math.max(f.atr, 0.01) < 1.2 ? 0.85 : 0.3;
      return clamp(trendUp * 0.4 + dip * 0.35 + nearMa * 0.25, 0, 1);
    },
  },
  {
    id: "reversal",
    label: "Reversal",
    fit: (f) => {
      const oversold = clamp((42 - f.rsi) / 18, 0, 1);
      const hammer = f.candlePatterns.some((p) => /hammer|morning|bullish_engulfing|tweezer_bottom/.test(p))
        ? 0.85
        : 0.25;
      const washout = f.consecutiveRed >= 3 ? 0.7 : 0.3;
      return clamp(oversold * 0.4 + hammer * 0.35 + washout * 0.25, 0, 1);
    },
  },
  {
    id: "volume_spike",
    label: "Volume Spike",
    fit: (f) => {
      const spike = clamp((f.relativeVolume - 2) / 3, 0, 1);
      const move = clamp(Math.abs(n(f.relativeStrengthSpy)) / 3, 0, 1);
      const atr = clamp(f.atrPct / 4, 0, 1);
      return clamp(spike * 0.55 + move * 0.25 + atr * 0.2, 0, 1);
    },
  },
  {
    id: "support_resistance",
    label: "S/R",
    fit: (f) => {
      const nearPdl =
        f.previousDayLow != null
          ? clamp(1 - Math.abs(f.price - f.previousDayLow) / Math.max(f.atr, 0.01), 0, 1)
          : 0;
      const bounce = f.rsi < 45 && f.consecutiveGreen >= 1 ? 0.75 : 0.3;
      const psych = f.nearPsychological ? 0.55 : 0.35;
      return clamp(nearPdl * 0.45 + bounce * 0.35 + psych * 0.2, 0, 1);
    },
  },
  {
    id: "trend_continuation",
    label: "Trend Cont.",
    fit: (f) => {
      const struct = f.higherHighs && f.higherLows ? 1 : 0.2;
      const ma = f.ema9 > f.ema21 ? 0.85 : 0.2;
      const rs = clamp(n(f.relativeStrengthSpy) / 2.5, 0, 1);
      const mkt = n(f.spyChangePct) >= -0.2 ? 0.7 : 0.25;
      return clamp(struct * 0.35 + ma * 0.25 + rs * 0.2 + mkt * 0.2, 0, 1);
    },
  },
];

export const STRATEGY_BY_ID = Object.fromEntries(STRATEGIES.map((s) => [s.id, s])) as Record<
  StrategyId,
  StrategyDefinition
>;

/** Score every strategy; return best + full map. */
export function scoreStrategies(features: FeatureSnapshot): {
  bestId: StrategyId;
  bestFit: number;
  fits: Record<StrategyId, number>;
} {
  const fits = {} as Record<StrategyId, number>;
  let bestId: StrategyId = "momentum";
  let bestFit = -1;
  for (const s of STRATEGIES) {
    const v = s.fit(features);
    fits[s.id] = Number(v.toFixed(4));
    if (v > bestFit) {
      bestFit = v;
      bestId = s.id;
    }
  }
  return { bestId, bestFit, fits };
}

/** Blend strategy fit with adaptive weights → selection score 0..1. */
export function weightedStrategyScore(
  fits: Record<StrategyId, number>,
  weights: Record<StrategyId, number>
): { strategyId: StrategyId; score: number } {
  let bestId: StrategyId = "momentum";
  let best = -1;
  for (const id of STRATEGY_IDS) {
    const score = fits[id] * (weights[id] ?? 1);
    if (score > best) {
      best = score;
      bestId = id;
    }
  }
  return { strategyId: bestId, score: clamp(best, 0, 1) };
}
