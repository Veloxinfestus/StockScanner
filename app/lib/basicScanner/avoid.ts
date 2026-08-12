import type { AvoidFlag, FeatureSnapshot, TradeSetup } from "./types";

/** Things the scanner should explicitly flag or reject. */
export function evaluateAvoidFlags(
  features: FeatureSnapshot,
  setup: TradeSetup
): { flags: AvoidFlag[]; rejected: boolean; reasons: string[] } {
  const flags: AvoidFlag[] = [];

  if (features.price < 5) {
    flags.push({
      code: "low_price",
      severity: "block",
      message: `Price $${features.price.toFixed(2)} below $5 liquidity floor`,
    });
  }

  if (features.relativeVolume < 0.6) {
    flags.push({
      code: "low_volume",
      severity: "warn",
      message: `Weak relative volume (${features.relativeVolume.toFixed(2)}×)`,
    });
  }

  if (features.atrPct > 8) {
    flags.push({
      code: "extreme_volatility",
      severity: "warn",
      message: `ATR ${features.atrPct.toFixed(1)}% is extreme for clean R:R`,
    });
  }

  if (features.sessionBucket === "12:00-13:00" || features.sessionBucket === "13:00-14:00") {
    flags.push({
      code: "lunch_chop",
      severity: "warn",
      message: "Lunch chop window — expect false breaks",
    });
  }

  if (
    features.spyChangePct != null &&
    features.qqqChangePct != null &&
    features.spyChangePct < -0.6 &&
    features.qqqChangePct < -0.6 &&
    setup.side === "long"
  ) {
    flags.push({
      code: "weak_market",
      severity: "block",
      message: "Broad market weak while setup is long",
    });
  }

  if (
    setup.side === "long" &&
    features.distanceFromVwapPct != null &&
    features.distanceFromVwapPct > 3
  ) {
    flags.push({
      code: "extended_from_vwap",
      severity: "warn",
      message: `Extended +${features.distanceFromVwapPct.toFixed(1)}% above VWAP`,
    });
  }

  if (setup.side === "long" && features.relativeStrengthSpy != null && features.relativeStrengthSpy < -2) {
    flags.push({
      code: "laggard",
      severity: "warn",
      message: "Lagging SPY — fighting relative weakness",
    });
  }

  if (setup.side === "none") {
    flags.push({
      code: "no_setup",
      severity: "block",
      message: "Confluence not strong enough for a directional setup",
    });
  }

  if (setup.riskPerShare > 0 && setup.entry > 0) {
    const stopPct = (setup.riskPerShare / setup.entry) * 100;
    if (stopPct > 4) {
      flags.push({
        code: "wide_stop",
        severity: "block",
        message: `Stop is ${stopPct.toFixed(1)}% wide — poor intraday R:R geometry`,
      });
    }
  }

  if (features.nearPsychological && setup.side !== "none") {
    flags.push({
      code: "psych_level",
      severity: "warn",
      message: `Near psychological level $${features.psychologicalLevel}`,
    });
  }

  const blockReasons = flags.filter((f) => f.severity === "block").map((f) => f.message);
  return {
    flags,
    rejected: blockReasons.length > 0,
    reasons: blockReasons,
  };
}
