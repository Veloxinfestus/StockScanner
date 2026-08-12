import { detectCandlePatterns } from "./candles";
import {
  atr,
  bollinger,
  consecutiveDirection,
  detectTrend,
  ema,
  etDayOfWeek,
  etSessionBucket,
  last,
  macd,
  nearestPsychological,
  relativeVolume,
  rsi,
  sessionVwap,
  sma,
  swingStructure,
} from "./indicators";
import type { Bar, FeatureSnapshot } from "./types";

export type MarketContext = {
  spyChangePct: number | null;
  qqqChangePct: number | null;
  spyReturn: number | null;
  qqqReturn: number | null;
};

function stockReturn(closes: number[], lookback = 5): number | null {
  if (closes.length <= lookback) return null;
  const a = closes[closes.length - 1 - lookback];
  const b = closes[closes.length - 1];
  if (!a) return null;
  return ((b - a) / a) * 100;
}

export function extractFeatures(
  ticker: string,
  bars: Bar[],
  dailyBars: Bar[],
  market: MarketContext,
  scannedAt = new Date()
): FeatureSnapshot | null {
  if (bars.length < 30) return null;

  const closes = bars.map((b) => b.close);
  const volumes = bars.map((b) => b.volume);
  const price = closes[closes.length - 1];
  const volume = volumes[volumes.length - 1] ?? 0;

  const ema9Series = ema(closes, 9);
  const ema21Series = ema(closes, 21);
  const sma50Series = closes.length >= 50 ? sma(closes, 50) : [];
  const sma200Series = closes.length >= 200 ? sma(closes, 200) : [];
  const rsiSeries = rsi(closes, 14);
  const atrSeries = atr(bars, 14);
  const macdSeries = macd(closes);
  const bb = bollinger(closes, 20, 2);
  const vwapSeries = sessionVwap(bars);
  const structure = swingStructure(bars);
  const ema9 = last(ema9Series) ?? price;
  const ema21 = last(ema21Series) ?? price;
  const { trend, strength } = detectTrend(structure, ema9, ema21);
  const streak = consecutiveDirection(closes);
  const atrVal = last(atrSeries.filter((v) => Number.isFinite(v))) ?? price * 0.01;
  const vwap = last(vwapSeries.filter((v) => Number.isFinite(v))) ?? null;
  const rsiVal = last(rsiSeries.filter((v) => Number.isFinite(v))) ?? 50;
  const macdVal = last(macdSeries.macd) ?? 0;
  const macdSig = last(macdSeries.signal) ?? 0;
  const macdHist = last(macdSeries.hist) ?? 0;
  const bbWidth = last(bb.width.filter((v) => Number.isFinite(v))) ?? 0;
  const percentB = last(bb.percentB.filter((v) => Number.isFinite(v))) ?? 0.5;
  const psych = nearestPsychological(price);

  let gapPct = 0;
  let previousDayHigh: number | null = null;
  let previousDayLow: number | null = null;
  if (dailyBars.length >= 2) {
    const prev = dailyBars[dailyBars.length - 2];
    const today = dailyBars[dailyBars.length - 1];
    previousDayHigh = prev.high;
    previousDayLow = prev.low;
    if (prev.close > 0) gapPct = ((today.open - prev.close) / prev.close) * 100;
  }

  const stockRet = stockReturn(closes, 5);
  const relativeStrengthSpy =
    stockRet != null && market.spyReturn != null ? stockRet - market.spyReturn : null;
  const relativeStrengthQqq =
    stockRet != null && market.qqqReturn != null ? stockRet - market.qqqReturn : null;

  return {
    ticker: ticker.toUpperCase(),
    scannedAt: scannedAt.toISOString(),
    price,
    volume,
    relativeVolume: relativeVolume(volumes, 20),
    atr: atrVal,
    atrPct: (atrVal / price) * 100,
    rsi: Number(rsiVal.toFixed(2)),
    macd: macdVal,
    macdSignal: macdSig,
    macdHist,
    vwap,
    distanceFromVwapPct: vwap ? ((price - vwap) / vwap) * 100 : null,
    ema9,
    ema21,
    sma50: sma50Series.length ? last(sma50Series.filter((v) => Number.isFinite(v))) ?? null : null,
    sma200: sma200Series.length ? last(sma200Series.filter((v) => Number.isFinite(v))) ?? null : null,
    bbWidth,
    bbPercentB: percentB,
    gapPct,
    trend,
    trendStrength: strength,
    consecutiveGreen: streak.green,
    consecutiveRed: streak.red,
    higherHighs: structure.higherHighs,
    higherLows: structure.higherLows,
    lowerHighs: structure.lowerHighs,
    lowerLows: structure.lowerLows,
    candlePatterns: detectCandlePatterns(bars),
    previousDayHigh,
    previousDayLow,
    nearPsychological: psych.near,
    psychologicalLevel: psych.level,
    spyChangePct: market.spyChangePct,
    qqqChangePct: market.qqqChangePct,
    relativeStrengthSpy,
    relativeStrengthQqq,
    sessionBucket: etSessionBucket(scannedAt),
    dayOfWeek: etDayOfWeek(scannedAt),
  };
}
