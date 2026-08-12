import type { Bar } from "./types";

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function last<T>(arr: T[]): T | undefined {
  return arr.length ? arr[arr.length - 1] : undefined;
}

export function sma(values: number[], period: number): number[] {
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < values.length; i += 1) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    out.push(i >= period - 1 ? sum / period : NaN);
  }
  return out;
}

export function ema(values: number[], period: number): number[] {
  if (!values.length) return [];
  const alpha = 2 / (period + 1);
  const out: number[] = [values[0]];
  for (let i = 1; i < values.length; i += 1) {
    out.push(alpha * values[i] + (1 - alpha) * out[i - 1]);
  }
  return out;
}

export function rsi(closes: number[], period = 14): number[] {
  const out: number[] = Array(closes.length).fill(NaN);
  if (closes.length <= period) return out;

  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i += 1) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  let avgGain = gain / period;
  let avgLoss = loss / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i += 1) {
    const d = closes[i] - closes[i - 1];
    const g = d > 0 ? d : 0;
    const l = d < 0 ? -d : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export function trueRange(bars: Bar[]): number[] {
  const out: number[] = [bars[0] ? bars[0].high - bars[0].low : NaN];
  for (let i = 1; i < bars.length; i += 1) {
    const h = bars[i].high;
    const l = bars[i].low;
    const pc = bars[i - 1].close;
    out.push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)));
  }
  return out;
}

export function atr(bars: Bar[], period = 14): number[] {
  return sma(trueRange(bars), period);
}

export function macd(
  closes: number[],
  fast = 12,
  slow = 26,
  signalPeriod = 9
): { macd: number[]; signal: number[]; hist: number[] } {
  const fastE = ema(closes, fast);
  const slowE = ema(closes, slow);
  const line = fastE.map((f, i) => f - slowE[i]);
  const signal = ema(
    line.map((v) => (Number.isFinite(v) ? v : 0)),
    signalPeriod
  );
  const hist = line.map((v, i) => v - signal[i]);
  return { macd: line, signal, hist };
}

export function bollinger(
  closes: number[],
  period = 20,
  mult = 2
): { mid: number[]; upper: number[]; lower: number[]; width: number[]; percentB: number[] } {
  const mid = sma(closes, period);
  const upper: number[] = [];
  const lower: number[] = [];
  const width: number[] = [];
  const percentB: number[] = [];

  for (let i = 0; i < closes.length; i += 1) {
    if (i < period - 1 || !Number.isFinite(mid[i])) {
      upper.push(NaN);
      lower.push(NaN);
      width.push(NaN);
      percentB.push(NaN);
      continue;
    }
    const slice = closes.slice(i - period + 1, i + 1);
    const mean = mid[i];
    const variance = slice.reduce((s, v) => s + (v - mean) ** 2, 0) / period;
    const std = Math.sqrt(variance);
    const u = mean + mult * std;
    const l = mean - mult * std;
    upper.push(u);
    lower.push(l);
    width.push(mean !== 0 ? (u - l) / mean : NaN);
    percentB.push(u !== l ? (closes[i] - l) / (u - l) : 0.5);
  }

  return { mid, upper, lower, width, percentB };
}

/** Session VWAP approximation from bars (resets when date changes in ET). */
export function sessionVwap(bars: Bar[]): number[] {
  const out: number[] = [];
  let cumPv = 0;
  let cumV = 0;
  let dayKey = "";

  for (const bar of bars) {
    const d = new Date(bar.time);
    const key = d.toLocaleDateString("en-US", { timeZone: "America/New_York" });
    if (key !== dayKey) {
      dayKey = key;
      cumPv = 0;
      cumV = 0;
    }
    const typical = (bar.high + bar.low + bar.close) / 3;
    cumPv += typical * bar.volume;
    cumV += bar.volume;
    out.push(cumV > 0 ? cumPv / cumV : NaN);
  }
  return out;
}

export function slope(values: number[], lookback = 5): number {
  const slice = values.slice(-lookback).filter((v) => Number.isFinite(v));
  if (slice.length < 2) return 0;
  const first = slice[0];
  const end = slice[slice.length - 1];
  if (first === 0) return 0;
  return (end - first) / Math.abs(first);
}

export function relativeVolume(volumes: number[], lookback = 20): number {
  if (volumes.length < 2) return 1;
  const latest = volumes[volumes.length - 1] ?? 0;
  const prior = volumes.slice(-(lookback + 1), -1).filter((v) => v > 0);
  if (!prior.length) return 1;
  const avg = prior.reduce((a, b) => a + b, 0) / prior.length;
  return avg > 0 ? latest / avg : 1;
}

export function consecutiveDirection(closes: number[]): { green: number; red: number } {
  let green = 0;
  let red = 0;
  for (let i = closes.length - 1; i > 0; i -= 1) {
    if (closes[i] > closes[i - 1]) {
      if (red > 0) break;
      green += 1;
    } else if (closes[i] < closes[i - 1]) {
      if (green > 0) break;
      red += 1;
    } else break;
  }
  return { green, red };
}

export function swingStructure(bars: Bar[], lookback = 12): {
  higherHighs: boolean;
  higherLows: boolean;
  lowerHighs: boolean;
  lowerLows: boolean;
} {
  const slice = bars.slice(-lookback);
  if (slice.length < 6) {
    return { higherHighs: false, higherLows: false, lowerHighs: false, lowerLows: false };
  }
  const mid = Math.floor(slice.length / 2);
  const first = slice.slice(0, mid);
  const second = slice.slice(mid);
  const hh1 = Math.max(...first.map((b) => b.high));
  const hh2 = Math.max(...second.map((b) => b.high));
  const ll1 = Math.min(...first.map((b) => b.low));
  const ll2 = Math.min(...second.map((b) => b.low));
  return {
    higherHighs: hh2 > hh1,
    higherLows: ll2 > ll1,
    lowerHighs: hh2 < hh1,
    lowerLows: ll2 < ll1,
  };
}

export function detectTrend(structure: ReturnType<typeof swingStructure>, ema9: number, ema21: number): {
  trend: "uptrend" | "downtrend" | "sideways";
  strength: number;
} {
  let score = 0;
  if (structure.higherHighs && structure.higherLows) score += 2;
  if (structure.lowerHighs && structure.lowerLows) score -= 2;
  if (ema9 > ema21) score += 1;
  if (ema9 < ema21) score -= 1;

  if (score >= 2) return { trend: "uptrend", strength: clamp(score / 3, 0, 1) };
  if (score <= -2) return { trend: "downtrend", strength: clamp(-score / 3, 0, 1) };
  return { trend: "sideways", strength: 0.25 };
}

export function nearestPsychological(price: number): { near: boolean; level: number | null } {
  const levels = [5, 10, 20, 25, 50, 75, 100, 150, 200, 250, 500, 1000];
  for (const level of levels) {
    const dist = Math.abs(price - level) / price;
    if (dist <= 0.01) return { near: true, level };
  }
  // Round-number tens for mid-priced names
  const round10 = Math.round(price / 10) * 10;
  if (round10 > 0 && Math.abs(price - round10) / price <= 0.008) {
    return { near: true, level: round10 };
  }
  return { near: false, level: null };
}

export function etSessionBucket(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  const m = hour * 60 + minute;

  if (m < 9 * 60 + 30) return "premarket";
  if (m < 9 * 60 + 35) return "09:30-09:35";
  if (m < 9 * 60 + 45) return "09:35-09:45";
  if (m < 10 * 60) return "09:45-10:00";
  if (m < 11 * 60) return "10:00-11:00";
  if (m < 12 * 60) return "11:00-12:00";
  if (m < 13 * 60) return "12:00-13:00";
  if (m < 14 * 60) return "13:00-14:00";
  if (m < 15 * 60) return "14:00-15:00";
  if (m < 15 * 60 + 30) return "15:00-15:30";
  if (m < 16 * 60) return "15:30-16:00";
  return "after-hours";
}

export function etDayOfWeek(date = new Date()): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "long",
  }).format(date);
}
