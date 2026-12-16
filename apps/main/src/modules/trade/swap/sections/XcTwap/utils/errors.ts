import type { XcIntentsError } from "@galacticcouncil/xc-intents"

export type XcTwapErrorView = {
  /** `destAddress` field error */
  readonly recipient: "recipientRejected" | null
  /** `sellAmount` field error */
  readonly sellAmount: "minBudget" | "belowEd" | null
  /** Blocking alert under the form */
  readonly alert: "unpriced" | "gasSpike" | "estimateFailed" | null
}

export const XC_TWAP_NO_ERRORS: XcTwapErrorView = {
  recipient: null,
  sellAmount: null,
  alert: null,
}

/** Where each estimate error shows on the form. */
export const getXcTwapErrorView = (
  errors: ReadonlyArray<`${XcIntentsError}`>,
  hasThrown = false,
): XcTwapErrorView => {
  if (hasThrown) return { ...XC_TWAP_NO_ERRORS, alert: "estimateFailed" }

  const has = (error: `${XcIntentsError}`) => errors.includes(error)

  // The rest can't occur given the form's rules
  const isOther = errors.some(
    (error) =>
      error !== "RecipientRejected" &&
      error !== "Unpriced" &&
      error !== "GasSpike" &&
      error !== "BelowExistentialDeposit" &&
      error !== "OrderTooSmall",
  )

  return {
    recipient: has("RecipientRejected") ? "recipientRejected" : null,
    sellAmount: has("OrderTooSmall")
      ? "minBudget"
      : has("BelowExistentialDeposit")
        ? "belowEd"
        : null,
    alert: has("Unpriced")
      ? "unpriced"
      : has("GasSpike")
        ? "gasSpike"
        : isOther
          ? "estimateFailed"
          : null,
  }
}

export type XcSwapErrorCode =
  | "invalidRefundAddress"
  | "unpriced"
  | "gasSpike"
  | "recipientRejected"
  | "orderTooSmall"
  | "belowEd"
  | "estimateFailed"

// Market shows one alert: what the user can't fix first, then recipient, then amount
const XC_SWAP_ERROR_PRIORITY: ReadonlyArray<
  [`${XcIntentsError}`, XcSwapErrorCode]
> = [
  ["InvalidRefundAddress", "invalidRefundAddress"],
  ["Unpriced", "unpriced"],
  ["GasSpike", "gasSpike"],
  ["RecipientRejected", "recipientRejected"],
  ["OrderTooSmall", "orderTooSmall"],
  ["BelowExistentialDeposit", "belowEd"],
]

/** The Market cross-chain swap's one blocking error; TWAP-only errors read as a failed estimate. */
export const getXcSwapError = (
  errors: ReadonlyArray<`${XcIntentsError}`>,
): XcSwapErrorCode | null => {
  if (!errors.length) return null

  const match = XC_SWAP_ERROR_PRIORITY.find(([error]) => errors.includes(error))

  return match ? match[1] : "estimateFailed"
}

// buildCall() throws a plain Error ending in "estimate again" when the relay
// fee rose past the order since the estimate; the SDK has no typed error for it
export const isStaleEstimateError = (error: unknown) =>
  error instanceof Error && error.message.endsWith("estimate again")
