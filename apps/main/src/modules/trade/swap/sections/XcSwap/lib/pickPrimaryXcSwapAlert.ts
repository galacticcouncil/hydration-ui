import { XcSwapAlert } from "@/modules/trade/swap/sections/XcSwap/hooks/useXcSwapAlerts"

// The cross-chain estimate adds at most one alert, picked by getXcSwapError
const ALERT_SOURCE_PRIORITY = [
  "wallet-incompatible",
  "src-asset-unsupported",
  "quote-error",
  "xc-trade-error",
] as const

export const pickPrimaryXcSwapAlert = (
  alerts: readonly XcSwapAlert[],
): XcSwapAlert | null => {
  for (const key of ALERT_SOURCE_PRIORITY) {
    const alert = alerts.find((candidate) => candidate.key === key)

    if (alert) {
      return alert
    }
  }

  return alerts[0] ?? null
}
