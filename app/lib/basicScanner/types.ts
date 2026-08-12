/** OHLCV bar used across the basic scanner. */
export type Bar = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type TrendDirection = "uptrend" | "downtrend" | "sideways";

export type FactorSignal = "bullish" | "bearish" | "neutral" | "mixed";

export type FactorCard = {
  id: string;
  label: string;
  signal: FactorSignal;
  score: number; // -1 .. +1
  detail: string;
};

export type AvoidFlag = {
  code: string;
  severity: "warn" | "block";
  message: string;
};

/** Snapshot of measurable conditions at scan time — feed for future stats. */
export type FeatureSnapshot = {
  ticker: string;
  scannedAt: string;
  price: number;
  volume: number;
  relativeVolume: number;
  atr: number;
  atrPct: number;
  rsi: number;
  macd: number;
  macdSignal: number;
  macdHist: number;
  vwap: number | null;
  distanceFromVwapPct: number | null;
  ema9: number;
  ema21: number;
  sma50: number | null;
  sma200: number | null;
  bbWidth: number;
  bbPercentB: number;
  gapPct: number;
  trend: TrendDirection;
  trendStrength: number;
  consecutiveGreen: number;
  consecutiveRed: number;
  higherHighs: boolean;
  higherLows: boolean;
  lowerHighs: boolean;
  lowerLows: boolean;
  candlePatterns: string[];
  previousDayHigh: number | null;
  previousDayLow: number | null;
  nearPsychological: boolean;
  psychologicalLevel: number | null;
  spyChangePct: number | null;
  qqqChangePct: number | null;
  relativeStrengthSpy: number | null;
  relativeStrengthQqq: number | null;
  sessionBucket: string;
  dayOfWeek: string;
};

export type TradeSetup = {
  side: "long" | "short" | "none";
  entry: number;
  stop: number;
  target1R: number;
  target2R: number;
  target3R: number;
  riskPerShare: number;
  rewardRisk: number;
  /** Placeholder until enough labeled history exists. */
  estimatedTp3BeforeSl1: number | null;
  expectedValueR: number | null;
};

export type ScanCandidate = {
  ticker: string;
  name?: string;
  features: FeatureSnapshot;
  factors: FactorCard[];
  confluenceScore: number; // 0..100
  setup: TradeSetup;
  avoid: AvoidFlag[];
  rejected: boolean;
  rejectReasons: string[];
};

export type BasicScanResult = {
  scannedAt: string;
  sessionBucket: string;
  universeSize: number;
  market: {
    spyChangePct: number | null;
    qqqChangePct: number | null;
  };
  candidates: ScanCandidate[];
  loggedSnapshots: number;
};
