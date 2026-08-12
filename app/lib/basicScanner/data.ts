import type { Bar } from "./types";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

async function fetchJson(url: string, timeoutMs = 10_000): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": UA, Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function parseChart(payload: unknown): Bar[] {
  const result = (payload as { chart?: { result?: Array<Record<string, unknown>> } })?.chart
    ?.result?.[0];
  if (!result) return [];
  const timestamps = (result.timestamp as number[] | undefined) ?? [];
  const quote = (result.indicators as { quote?: Array<Record<string, number[]>> })?.quote?.[0];
  if (!quote) return [];
  const opens = quote.open ?? [];
  const highs = quote.high ?? [];
  const lows = quote.low ?? [];
  const closes = quote.close ?? [];
  const volumes = quote.volume ?? [];

  const bars: Bar[] = [];
  for (let i = 0; i < timestamps.length; i += 1) {
    const open = opens[i];
    const high = highs[i];
    const low = lows[i];
    const close = closes[i];
    const volume = volumes[i] ?? 0;
    if (![open, high, low, close].every((v) => Number.isFinite(v))) continue;
    bars.push({
      time: timestamps[i] * 1000,
      open,
      high,
      low,
      close,
      volume: Number.isFinite(volume) ? volume : 0,
    });
  }
  return bars;
}

export async function fetchIntradayBars(symbol: string, interval = "5m", range = "5d"): Promise<Bar[]> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol
  )}?interval=${interval}&range=${range}`;
  const payload = await fetchJson(url);
  return parseChart(payload);
}

export async function fetchDailyBars(symbol: string, range = "3mo"): Promise<Bar[]> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol
  )}?interval=1d&range=${range}`;
  const payload = await fetchJson(url);
  return parseChart(payload);
}

export type QuoteChange = {
  symbol: string;
  changePct: number | null;
  price: number | null;
};

export async function fetchQuoteChanges(symbols: string[]): Promise<QuoteChange[]> {
  const url = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(
    symbols.join(",")
  )}`;
  const payload = await fetchJson(url, 12_000);
  const quotes =
    (
      payload as {
        quoteResponse?: {
          result?: Array<{
            symbol?: string;
            regularMarketChangePercent?: number;
            regularMarketPrice?: number;
          }>;
        };
      }
    )?.quoteResponse?.result ?? [];

  return symbols.map((symbol) => {
    const q = quotes.find((x) => x.symbol === symbol);
    return {
      symbol,
      changePct:
        typeof q?.regularMarketChangePercent === "number" ? q.regularMarketChangePercent : null,
      price: typeof q?.regularMarketPrice === "number" ? q.regularMarketPrice : null,
    };
  });
}

export async function fetchBenchmarkReturns(): Promise<{
  spyChangePct: number | null;
  qqqChangePct: number | null;
  spyReturn5: number | null;
  qqqReturn5: number | null;
}> {
  const [quotes, spyDaily, qqqDaily] = await Promise.all([
    fetchQuoteChanges(["SPY", "QQQ"]),
    fetchDailyBars("SPY", "1mo"),
    fetchDailyBars("QQQ", "1mo"),
  ]);

  const retN = (bars: Bar[], n: number) => {
    if (bars.length < n + 1) return null;
    const a = bars[bars.length - 1 - n].close;
    const b = bars[bars.length - 1].close;
    return a ? ((b - a) / a) * 100 : null;
  };

  const dayChangeFromDaily = (bars: Bar[]) => {
    if (bars.length < 2) return null;
    const prev = bars[bars.length - 2].close;
    const last = bars[bars.length - 1].close;
    return prev ? ((last - prev) / prev) * 100 : null;
  };

  const spy = quotes.find((q) => q.symbol === "SPY");
  const qqq = quotes.find((q) => q.symbol === "QQQ");

  return {
    spyChangePct: spy?.changePct ?? dayChangeFromDaily(spyDaily),
    qqqChangePct: qqq?.changePct ?? dayChangeFromDaily(qqqDaily),
    spyReturn5: retN(spyDaily, 5),
    qqqReturn5: retN(qqqDaily, 5),
  };
}
