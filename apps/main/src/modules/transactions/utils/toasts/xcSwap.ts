import { DEFAULT_SWAP_DEADLINE_MIN } from "@galacticcouncil/xc-intents"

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

/** The intent expires after the SDK's deadline; the rest is slack for scan to index a late fill. */
const NO_TRADE_AFTER_MINUTES = DEFAULT_SWAP_DEADLINE_MIN + 30

/**
 * As `resolveXcSwapTrade`, but also an error once scan should have had a trade
 * and doesn't: the intent expired unfilled, or its forward to the dispatcher
 * failed and left the WETH with the user.
 */
export const resolveXcSwap = (
  detail: XcScanTradeDetail | null,
  ageMinutes: number,
): XcSwapOutcome | null => {
  if (detail) return resolveXcSwapTrade(detail)

  return ageMinutes >= NO_TRADE_AFTER_MINUTES ? "error" : null
}
