import { HYDRATION_CHAIN_KEY } from "@galacticcouncil/utils"
import { useMemo } from "react"
import { useFormContext } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { TradeType } from "@/api/trade"
import { XcSwapFormValues } from "@/modules/trade/swap/sections/XcSwap/hooks/useXcSwapForm"
import { pickPrimaryXcSwapAlert } from "@/modules/trade/swap/sections/XcSwap/lib/pickPrimaryXcSwapAlert"
import {
  getOnChainSwapError,
  getOnChainSwapErrorMessage,
  getXcSwapErrorMessage,
} from "@/modules/trade/swap/sections/XcSwap/lib/xcSwapErrorMessages"
import { useXcSwap } from "@/modules/trade/swap/sections/XcSwap/XcSwapProvider"
import { getXcSwapError } from "@/modules/trade/swap/sections/XcTwap/utils/errors"

export type XcSwapAlertSeverity = "error" | "warning" | "info"

export type XcSwapAlert = {
  key: string
  message: string
  severity: XcSwapAlertSeverity
}

export type XcSwapAlertsState = {
  alerts: XcSwapAlert[]
  hasBlockingAlerts: boolean
}

export const useXcSwapAlerts = (): XcSwapAlertsState => {
  const { t } = useTranslation("trade")
  const {
    originAssetMap,
    quote,
    quoteError,
    requiredWalletMode,
    isWalletCompatible,
    isCrossChain,
  } = useXcSwap()
  const { watch } = useFormContext<XcSwapFormValues>()
  const [sellAsset, sellAmount, buyAmount, type, isSingleTrade, destChain] =
    watch([
      "sellAsset",
      "sellAmount",
      "buyAmount",
      "type",
      "isSingleTrade",
      "destChain",
    ])
  const hasTradeAmount = type === TradeType.Sell ? !!sellAmount : !!buyAmount
  const xcDestChain = destChain?.key !== HYDRATION_CHAIN_KEY ? destChain : null

  const sellAssetUnsupported =
    isCrossChain &&
    !!sellAsset &&
    originAssetMap.size > 0 &&
    !originAssetMap.has(sellAsset.id)

  return useMemo<XcSwapAlertsState>(() => {
    const blockingAlerts: XcSwapAlert[] = []

    if (requiredWalletMode && !isWalletCompatible) {
      blockingAlerts.push({
        key: "wallet-incompatible",
        message: t("xc.swap.alert.nonEvmWallet"),
        severity: "info",
      })

      return {
        alerts: blockingAlerts,
        hasBlockingAlerts: true,
      }
    }

    if (sellAssetUnsupported) {
      blockingAlerts.push({
        key: "src-asset-unsupported",
        message: t("xc.swap.alert.srcAssetUnsupported"),
        severity: "error",
      })
    }

    if (quoteError && hasTradeAmount) {
      blockingAlerts.push({
        key: "quote-error",
        message: !isCrossChain
          ? quoteError.message
          : quoteError.name === "TimeoutError"
            ? t("xc.swap.error.routeTimeout")
            : t("xc.swap.error.estimateFailed"),
        severity: "error",
      })
    }

    if (quote?.kind === "oc" && isSingleTrade) {
      const error = getOnChainSwapError(quote.swap)

      if (error) {
        blockingAlerts.push({
          key: `oc-trade-error-${error}`,
          message: getOnChainSwapErrorMessage(error, t),
          severity: "error",
        })
      }
    }

    const xcError =
      quote?.kind === "xc" ? getXcSwapError(quote.swap.errors) : null

    if (xcError) {
      blockingAlerts.push({
        key: "xc-trade-error",
        message: getXcSwapErrorMessage(xcError, t, {
          symbol: quote?.kind === "xc" ? quote.swap.destination.symbol : "",
          chain: xcDestChain?.name ?? "",
        }),
        severity: "error",
      })
    }

    const primaryAlert = pickPrimaryXcSwapAlert(blockingAlerts)
    const alerts = primaryAlert ? [primaryAlert] : []

    return {
      alerts,
      hasBlockingAlerts: blockingAlerts.some(
        (alert) => alert.severity !== "info",
      ),
    }
  }, [
    xcDestChain,
    hasTradeAmount,
    isCrossChain,
    isSingleTrade,
    isWalletCompatible,
    quote,
    quoteError,
    requiredWalletMode,
    sellAssetUnsupported,
    t,
  ])
}
