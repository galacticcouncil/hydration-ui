import { HYDRATION_CHAIN_KEY, withTimeout } from "@galacticcouncil/utils"
import {
  ownerOf,
  SwapParams,
  XcIntentsRequest,
  XcIntentsTrade,
} from "@galacticcouncil/xc-intents"
import { useMutation } from "@tanstack/react-query"
import Big from "big.js"
import { useTranslation } from "react-i18next"

import { INTENTS_QUERY_KEY } from "@/api/intents"
import {
  useXcIntentsClient,
  xcIntentsSwapQuery,
  xcTwapOwnerOrdersQuery,
} from "@/api/xcIntents"
import { XcSwapFormValues } from "@/modules/trade/swap/sections/XcSwap/hooks/useXcSwapForm"
import { requireXcSwapRecipient } from "@/modules/trade/swap/sections/XcSwap/lib/xcIntentsSwapParams"
import { getXcSwapTradeAmounts } from "@/modules/trade/swap/sections/XcSwap/lib/xcSwapTradeAmounts"
import { isStaleEstimateError } from "@/modules/trade/swap/sections/XcTwap/utils/errors"
import { AnyTransaction } from "@/modules/transactions/types"
import { useAssets } from "@/providers/assetsProvider"
import { useRpcProvider } from "@/providers/rpcProvider"
import {
  TransactionActions,
  TransactionType,
  TransactionXcSwapMeta,
  useTransactionsStore,
} from "@/states/transactions"
import { NATIVE_EVM_ASSET_ID } from "@/utils/consts"
import { getErrorMessage } from "@/utils/errors"

export type XcSwapSubmitVariables = {
  readonly values: XcSwapFormValues
  /** The quote's params when submit was pressed */
  readonly params: SwapParams
  readonly isCurrent: () => boolean
  readonly abandon: () => void
}

export const BUILD_CALL_TIMEOUT_MS = 30_000

/** Signs the cross-chain Market swap: one ICE intent forwarded to the dispatcher. */
export const useSubmitXcSwap = (actions?: TransactionActions) => {
  const { t } = useTranslation(["common", "trade"])
  const { queryClient } = useRpcProvider()
  const client = useXcIntentsClient()
  const { getAsset } = useAssets()
  const { createTransaction } = useTransactionsStore()

  return useMutation({
    mutationFn: async ({
      values,
      params: quoteParams,
      isCurrent,
      abandon,
    }: XcSwapSubmitVariables) => {
      const { sellAsset, sellAmount, destChain, buyAsset, destAddress } = values

      if (!sellAsset) throw new Error("Source asset is required")
      if (!destChain) throw new Error("Destination chain is required")
      if (!buyAsset) throw new Error("Destination asset is required")

      // The quote may have run on a placeholder recipient
      const params: SwapParams = {
        ...quoteParams,
        recipient: requireXcSwapRecipient(destChain, destAddress),
      }
      const swapQuery = xcIntentsSwapQuery(client, params)
      const weth = getAsset(NATIVE_EVM_ASSET_ID)

      let trade: XcIntentsTrade
      let req: XcIntentsRequest
      try {
        trade = await queryClient.fetchQuery(swapQuery)
        // The refetch lands in the form's quote, which shows the errors
        if (!isCurrent() || trade.errors.length) return

        // Mints an unfunded 1Click deposit address that never expires,
        // so it runs on confirm only
        req = await withTimeout(trade.buildCall(), BUILD_CALL_TIMEOUT_MS)
      } catch (error) {
        if (!isCurrent()) return
        const isTimeout =
          error instanceof Error && error.name === "TimeoutError"
        const isStale = isStaleEstimateError(error)

        // Refetching puts the new fees in front of the user
        if (isStale) {
          void queryClient.invalidateQueries({ queryKey: swapQuery.queryKey })
        }

        const review = createTransaction(
          {
            initialError: isTimeout
              ? t("trade:xc.swap.error.routeTimeoutRetry")
              : isStale
                ? t("trade:xc.twap.error.estimateStale")
                : getErrorMessage(error),
            // tx is unused when initialError is set; review modal skips signing.
            tx: {} as AnyTransaction,
          },
          actions,
        )
        // The review only settles once closed; free the submit button now
        // and discard a late result
        if (isTimeout || isStale) abandon()
        return review
      }
      if (!isCurrent()) return
      if (req.kind !== "intent") {
        throw new Error("Expected an ICE intent for a cross-chain swap")
      }

      const amounts = getXcSwapTradeAmounts(trade, {
        sellDecimals: sellAsset.decimals,
        destDecimals: trade.destination.decimals,
        wethDecimals: weth?.decimals ?? 18,
      })

      const meta: TransactionXcSwapMeta = {
        type: TransactionType.XcSwap,
        srcChainKey: HYDRATION_CHAIN_KEY,
        srcAssetSymbol: sellAsset.symbol,
        srcAmount: sellAmount,
        srcChainFee: Big(amounts.maxRelayFee)
          .plus(amounts.deliveryFee)
          .toString(),
        srcChainFeeSymbol: weth?.symbol ?? "WETH",
        dstChainKey: destChain.key,
        dstChainName: destChain.name,
        dstAssetSymbol: buyAsset.symbol,
        dstAmount: amounts.amountOut,
        dstAddress: params.recipient,
        authPath: req.authPath,
      }

      const i18nVars = {
        amount: sellAmount,
        symbol: sellAsset.symbol,
        dstSymbol: buyAsset.symbol,
        dstChain: destChain.name,
      }

      return createTransaction(
        {
          tx: req.tx.get(),
          toasts: {
            submitted: t("trade:xc.swap.toast.submitted", i18nVars),
            success: t("trade:xc.swap.toast.success", i18nVars),
          },
          meta,
          invalidateQueries: [
            INTENTS_QUERY_KEY,
            xcTwapOwnerOrdersQuery(ownerOf(params.account)).queryKey,
          ],
        },
        actions,
      )
    },
  })
}
