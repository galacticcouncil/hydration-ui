import type { IntentStatus } from "@galacticcouncil/indexer/neckwork"

import { XcScanTradeDetail } from "@/api/xcIntents"

export type XcSwapOutcome = "success" | "warning" | "error"

/**
 * A cross-chain swap's toast outcome from its scan v2 trade; null while it
 * isn't final. Scan has no `failed`: a swap that went nowhere ends `expired`
 * (its ETH refunded), and one that partly went through refunds a payout.
 */
export const resolveXcSwapTrade = (
  detail: XcScanTradeDetail | null,
): XcSwapOutcome | null => {
  switch (detail?.trade.status) {
    case "completed":
      return detail.payouts.some(({ state }) => state === "refunded")
        ? "warning"
        : "success"
    case "closed":
      return "warning"
    case "expired":
      return "error"
    default:
      return null
  }
}

/**
 * As `resolveXcSwapTrade`, but also an error when the ICE intent ended
 * unfilled: nothing was forwarded, so scan never gets a trade to settle on.
 */
export const resolveXcSwap = (
  detail: XcScanTradeDetail | null,
  intentStatus: IntentStatus | null,
): XcSwapOutcome | null => {
  if (detail) return resolveXcSwapTrade(detail)

  return intentStatus === "expired" || intentStatus === "cancelled"
    ? "error"
    : null
}
