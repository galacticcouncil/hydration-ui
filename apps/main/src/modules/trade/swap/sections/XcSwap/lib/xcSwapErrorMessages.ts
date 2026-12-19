import { TFunction } from "i18next"

import { Trade } from "@/api/trade"
import { XcSwapErrorCode } from "@/modules/trade/swap/sections/XcTwap/utils/errors"

type OnChainSwapError = Trade["swaps"][number]["errors"][number]

export const getOnChainSwapError = (
  swap: Trade,
): OnChainSwapError | undefined => swap.swaps.flatMap((s) => s.errors)[0]

export const getOnChainSwapErrorMessage = (
  error: OnChainSwapError,
  t: TFunction<"trade">,
): string => {
  switch (error) {
    case "InsufficientTradingAmount":
      return t("market.error.insufficientTradingAmount")
    case "MaxOutRatioExceeded":
      return t("market.error.maxOutRatioExceeded")
    case "MaxInRatioExceeded":
      return t("market.error.maxInRatioExceeded")
    case "TradeNotAllowed":
      return t("market.error.tradeNotAllowed")
    default:
      return error
  }
}

type XcSwapErrorVars = {
  /** Destination asset symbol */
  readonly symbol: string
  /** Destination chain name */
  readonly chain: string
}

export const getXcSwapErrorMessage = (
  error: XcSwapErrorCode,
  t: TFunction<"trade">,
  vars: XcSwapErrorVars,
): string => {
  switch (error) {
    case "invalidRefundAddress":
      return t("xc.swap.error.invalidRefundAddress")
    case "unpriced":
      return t("xc.twap.error.unpriced", vars)
    case "gasSpike":
      return t("xc.swap.error.gasSpike")
    case "recipientRejected":
      return t("xc.twap.error.recipientRejected", vars)
    case "orderTooSmall":
      return t("xc.swap.error.orderTooSmall")
    case "belowEd":
      return t("xc.swap.error.belowEd")
    case "estimateFailed":
      return t("xc.swap.error.estimateFailed")
  }
}
