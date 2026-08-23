import { clamp } from "./indicators";
import type { FactorCard, FeatureSnapshot } from "./types";

function card(
  id: string,
  label: string,
  score: number,
  detail: string
): FactorCard {
  const s = clamp(score, -1, 1);
  let signal: FactorCard["signal"] = "neutral";
  if (s >= 0.35) signal = "bullish";
  else if (s <= -0.35) signal = "bearish";
  else if (Math.abs(s) >= 0.15) signal = "mixed";
  return { id, label, signal, score: Number(s.toFixed(3)), detail };
}

/**
 * Multi-factor confluence — not "more buy signals = better".
 * Each factor is scored independently; the composite is a weighted average.
 * Historical validation should decide which weights actually matter.
 */
export function buildConfluence(features: FeatureSnapshot): {
  factors: FactorCard[];
  score: number;
} {
  const factors: FactorCard[] = [];

  // Market
  const mkt =
    ((features.spyChangePct ?? 0) + (features.qqqChangePct ?? 0)) / 2 / 1.5;
  factors.push(
    card(
      "market",
      "Market",
      clamp(mkt, -1, 1),
      `SPY ${fmtPct(features.spyChangePct)} · QQQ ${fmtPct(features.qqqChangePct)}`
    )
  );

  // Trend
  let trendScore = 0;
  if (features.trend === "uptrend") trendScore = 0.55 + features.trendStrength * 0.45;
  else if (features.trend === "downtrend") trendScore = -(0.55 + features.trendStrength * 0.45);
  if (features.ema9 > features.ema21) trendScore += 0.15;
  else trendScore -= 0.15;
  factors.push(
    card(
      "trend",
      "Trend",
      trendScore,
      `${features.trend} · HH/HL ${yn(features.higherHighs)}/${yn(features.higherLows)} · EMA9/21 ${
        features.ema9 > features.ema21 ? "bull" : "bear"
      }`
    )
  );

  // Momentum
  let mom = (features.rsi - 50) / 25;
  if (features.macdHist > 0) mom += 0.2;
  else mom -= 0.2;
  if (features.consecutiveGreen >= 3) mom += 0.15;
  if (features.consecutiveRed >= 3) mom -= 0.15;
  factors.push(
    card(
      "momentum",
      "Momentum",
      mom,
      `RSI ${features.rsi.toFixed(1)} · MACD hist ${features.macdHist.toFixed(3)} · streak G${features.consecutiveGreen}/R${features.consecutiveRed}`
    )
  );

  // Volume
  const volScore = clamp((features.relativeVolume - 1) / 1.5, -1, 1);
  factors.push(
    card(
      "volume",
      "Volume",
      volScore,
      `RVOL ${features.relativeVolume.toFixed(2)}× · ATR ${features.atrPct.toFixed(2)}%`
    )
  );

  // VWAP
  let vwapScore = 0;
  if (features.distanceFromVwapPct != null) {
    const d = features.distanceFromVwapPct;
    if (d > 0 && d < 1.5) vwapScore = 0.55;
    else if (d >= 1.5) vwapScore = 0.15; // extended
    else if (d > -1.2) vwapScore = -0.25;
    else vwapScore = -0.55;
  }
  factors.push(
    card(
      "vwap",
      "VWAP",
      vwapScore,
      features.distanceFromVwapPct == null
        ? "VWAP unavailable"
        : `${features.distanceFromVwapPct >= 0 ? "+" : ""}${features.distanceFromVwapPct.toFixed(2)}% from VWAP`
    )
  );

  // Relative strength
  const rs = features.relativeStrengthSpy ?? features.relativeStrengthQqq ?? 0;
  factors.push(
    card(
      "relative_strength",
      "Relative strength",
      clamp(rs / 3, -1, 1),
      `vs SPY ${fmtPct(features.relativeStrengthSpy)} · vs QQQ ${fmtPct(features.relativeStrengthQqq)}`
    )
  );

  // Gap
  const gap = features.gapPct;
  let gapScore = 0;
  if (gap >= 2 && gap <= 6 && features.relativeVolume >= 1.5) gapScore = 0.55;
  else if (gap > 6) gapScore = 0.15;
  else if (gap <= -2) gapScore = -0.35;
  factors.push(
    card("gap", "Gap", gapScore, `Gap ${gap >= 0 ? "+" : ""}${gap.toFixed(2)}%`)
  );

  // Bollinger / volatility regime
  let bbScore = 0;
  if (features.bbPercentB > 0.8) bbScore = 0.25;
  else if (features.bbPercentB < 0.2) bbScore = -0.15;
  if (features.bbWidth < 0.04) bbScore += 0.1; // squeeze — breakout watch
  factors.push(
    card(
      "volatility",
      "Volatility",
      bbScore,
      `%B ${features.bbPercentB.toFixed(2)} · BB width ${(features.bbWidth * 100).toFixed(2)}%`
    )
  );

  // Levels
  let levelScore = 0;
  if (
    features.previousDayHigh &&
    features.price > features.previousDayHigh &&
    features.relativeVolume >= 1.2
  ) {
    levelScore = 0.45;
  } else if (features.previousDayLow && features.price < features.previousDayLow) {
    levelScore = -0.45;
  }
  if (features.nearPsychological) levelScore -= 0.1;
  factors.push(
    card(
      "levels",
      "Levels",
      levelScore,
      `PDH ${features.previousDayHigh?.toFixed(2) ?? "—"} · PDL ${
        features.previousDayLow?.toFixed(2) ?? "—"
      }${features.nearPsychological ? ` · near $${features.psychologicalLevel}` : ""}`
    )
  );

  // Candles (informational — not trusted as edge)
  const bullishCandles = features.candlePatterns.filter((p) =>
    /hammer|morning|bullish_engulfing|three_white|tweezer_bottom/.test(p)
  );
  const bearishCandles = features.candlePatterns.filter((p) =>
    /shooting|evening|bearish_engulfing|three_black|tweezer_top|hanging/.test(p)
  );
  const candleScore =
    bullishCandles.length && !bearishCandles.length
      ? 0.25
      : bearishCandles.length && !bullishCandles.length
        ? -0.25
        : 0;
  factors.push(
    card(
      "candles",
      "Candles",
      candleScore,
      features.candlePatterns.length
        ? features.candlePatterns.join(", ")
        : "no pattern flagged"
    )
  );

  // Time of day (soft prior — open/power hour slightly favor momentum)
  let timeScore = 0;
  const bucket = features.sessionBucket;
  if (bucket.startsWith("09:3") || bucket.startsWith("09:4") || bucket === "10:00-11:00") {
    timeScore = 0.15;
  } else if (bucket === "12:00-13:00" || bucket === "13:00-14:00") {
    timeScore = -0.2;
  } else if (bucket.startsWith("15:")) {
    timeScore = 0.1;
  }
  factors.push(card("time", "Time of day", timeScore, bucket));

  const weights: Record<string, number> = {
    market: 1.2,
    trend: 1.4,
    momentum: 1.1,
    volume: 1.3,
    vwap: 1.1,
    relative_strength: 1.2,
    gap: 0.8,
    volatility: 0.6,
    levels: 0.9,
    candles: 0.4,
    time: 0.5,
  };

  let weighted = 0;
  let totalW = 0;
  for (const f of factors) {
    const w = weights[f.id] ?? 1;
    weighted += f.score * w;
    totalW += w;
  }
  const avg = totalW > 0 ? weighted / totalW : 0;
  // Map -1..1 → 0..100
  const score = Number(clamp(((avg + 1) / 2) * 100, 0, 100).toFixed(1));

  return { factors, score };
}

function fmtPct(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
}

function yn(v: boolean): string {
  return v ? "Y" : "N";
}
