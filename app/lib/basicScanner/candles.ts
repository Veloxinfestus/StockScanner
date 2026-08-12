import type { Bar } from "./types";

/** Very basic candlestick detectors — for logging/testing, not assumed edge. */
export function detectCandlePatterns(bars: Bar[]): string[] {
  if (bars.length < 3) return [];
  const patterns: string[] = [];
  const a = bars[bars.length - 3];
  const b = bars[bars.length - 2];
  const c = bars[bars.length - 1];

  const body = (x: Bar) => Math.abs(x.close - x.open);
  const range = (x: Bar) => Math.max(x.high - x.low, 1e-9);
  const upperWick = (x: Bar) => x.high - Math.max(x.open, x.close);
  const lowerWick = (x: Bar) => Math.min(x.open, x.close) - x.low;
  const bullish = (x: Bar) => x.close > x.open;
  const bearish = (x: Bar) => x.close < x.open;

  // Doji
  if (body(c) / range(c) < 0.1) patterns.push("doji");

  // Hammer / hanging man
  if (lowerWick(c) > body(c) * 2 && upperWick(c) < body(c) * 0.5) {
    patterns.push(bullish(c) || c.close >= c.open ? "hammer" : "hanging_man");
    patterns.push("pin_bar");
  }

  // Inverted hammer / shooting star
  if (upperWick(c) > body(c) * 2 && lowerWick(c) < body(c) * 0.5) {
    patterns.push(bullish(c) ? "inverted_hammer" : "shooting_star");
  }

  // Marubozu
  if (body(c) / range(c) > 0.9) patterns.push("marubozu");

  // Spinning top
  if (body(c) / range(c) < 0.35 && upperWick(c) > body(c) * 0.5 && lowerWick(c) > body(c) * 0.5) {
    patterns.push("spinning_top");
  }

  // Inside / outside bar
  if (c.high <= b.high && c.low >= b.low) patterns.push("inside_bar");
  if (c.high >= b.high && c.low <= b.low) patterns.push("outside_bar");

  // Engulfing
  if (bearish(b) && bullish(c) && c.open <= b.close && c.close >= b.open) {
    patterns.push("bullish_engulfing");
  }
  if (bullish(b) && bearish(c) && c.open >= b.close && c.close <= b.open) {
    patterns.push("bearish_engulfing");
  }

  // Harami
  if (body(c) < body(b) * 0.6 && c.high <= Math.max(b.open, b.close) && c.low >= Math.min(b.open, b.close)) {
    patterns.push("harami");
    if (body(c) / range(c) < 0.1) patterns.push("harami_cross");
  }

  // Morning / evening star (3-bar)
  if (
    bearish(a) &&
    body(b) / range(b) < 0.35 &&
    bullish(c) &&
    c.close > (a.open + a.close) / 2
  ) {
    patterns.push("morning_star");
  }
  if (
    bullish(a) &&
    body(b) / range(b) < 0.35 &&
    bearish(c) &&
    c.close < (a.open + a.close) / 2
  ) {
    patterns.push("evening_star");
  }

  // Three white soldiers / three black crows
  if (bullish(a) && bullish(b) && bullish(c) && c.close > b.close && b.close > a.close) {
    patterns.push("three_white_soldiers");
  }
  if (bearish(a) && bearish(b) && bearish(c) && c.close < b.close && b.close < a.close) {
    patterns.push("three_black_crows");
  }

  // Tweezer
  if (Math.abs(b.high - c.high) / b.high < 0.0015 && bearish(c)) patterns.push("tweezer_top");
  if (Math.abs(b.low - c.low) / b.low < 0.0015 && bullish(c)) patterns.push("tweezer_bottom");

  return [...new Set(patterns)];
}
