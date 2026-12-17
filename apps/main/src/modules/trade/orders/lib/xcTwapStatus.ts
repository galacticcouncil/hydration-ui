import { XcScanTradeStatus } from "@/api/xcIntents"
import { XcTradeKind } from "@/modules/trade/orders/lib/orderData"

export type XcTwapStatus =
  | "active"
  | "waitingFirstOrder"
  | "waitingFill"
  | "payingOut"
  | "cancelling"
  | "closed"
  | "completed"
  | "expired"
  | "unavailable"

export type XcTwapScanState = XcScanTradeStatus | "notIndexed" | "failed"

type Input = {
  readonly kind: XcTradeKind
  readonly scanStatus: XcTwapScanState
  /** The ICE intent is still on chain */
  readonly intentLive: boolean
  /** Every order filled on Hydration */
  readonly intentCompleted: boolean
  /** Scan `held`, destination units; null when unreadable (NEAR) */
  readonly held: string | null | undefined
}

/**
 * An xc TWAP's status label. "unavailable" means the row keeps its
 * chain / neckwork status and says the payout details are unavailable.
 */
export const getXcTwapStatus = ({
  kind,
  scanStatus,
  intentLive,
  intentCompleted,
  held,
}: Input): XcTwapStatus => {
  switch (scanStatus) {
    case "notIndexed":
      if (!intentLive) return "unavailable"
      return kind === "swap" ? "waitingFill" : "waitingFirstOrder"
    case "pending":
      if (intentLive) return "active"
      // Filled with nothing held yet: the last order is still bridging.
      // Otherwise (e.g. cancelled) it's scan lag, so fall back
      return intentCompleted || BigInt(held ?? 0) > 0n
        ? "payingOut"
        : "unavailable"
    case "closing":
      return "cancelling"
    case "closed":
    case "completed":
    case "expired":
      return scanStatus
    case "failed":
    case "unknown":
      return "unavailable"
  }
}
