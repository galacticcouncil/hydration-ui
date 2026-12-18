import { Account } from "@galacticcouncil/web3-connect"
import { XcIntentsClient, XcIntentsTrade } from "@galacticcouncil/xc-intents"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useEffect, useMemo } from "react"
import { UseFormReturn } from "react-hook-form"

import { useIcePair } from "@/api/ice"
import {
  bestBuyQuery,
  bestSellQuery,
  bestSellTwapQuery,
  Trade,
  TradeOrder,
  TradeType,
} from "@/api/trade"
import { xcIntentsSwapQuery } from "@/api/xcIntents"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { XcSwapFormValues } from "@/modules/trade/swap/sections/XcSwap/hooks/useXcSwapForm"
import { getQuoteFormUpdate } from "@/modules/trade/swap/sections/XcSwap/lib/getQuoteFormUpdate"
import { isTwapEnabled } from "@/modules/trade/swap/sections/XcSwap/lib/isTwapEnabled"
import { getXcIntentsSwapParams } from "@/modules/trade/swap/sections/XcSwap/lib/xcIntentsSwapParams"
import { getXcSwapAmountIn } from "@/modules/trade/swap/sections/XcSwap/lib/xcIntentsSwapParams"
import { isXcDestAsset } from "@/modules/trade/swap/sections/XcSwap/lib/xcSwapAssets"
import { isXcTradeForAmount } from "@/modules/trade/swap/sections/XcSwap/lib/xcSwapTradeAmounts"
import { XcAsset } from "@/modules/trade/swap/sections/XcSwap/types"
import { useRpcProvider } from "@/providers/rpcProvider"
import { scaleHuman } from "@/utils/formatting"

export type XcSwapQuote =
  | { kind: "xc"; swap: XcIntentsTrade }
  | { kind: "oc"; swap: Trade; twap: TradeOrder | undefined }
  | null

type UseXcSwapQuoteParams = {
  form: UseFormReturn<XcSwapFormValues>
  rpc: ReturnType<typeof useRpcProvider>
  client: XcIntentsClient
  account: Account | null
  originAssetMap: Map<string, XcAsset>
  isCrossChain: boolean
  swapSlippage: number
}

export const useXcSwapQuote = ({
  form,
  rpc,
  client,
  account,
  originAssetMap,
  isCrossChain,
  swapSlippage,
}: UseXcSwapQuoteParams) => {
  const { isReady } = rpc

  const [
    sellAsset,
    buyAsset,
    destChain,
    isSingleTrade,
    type,
    sellAmount,
    buyAmount,
    destAddress,
  ] = form.watch([
    "sellAsset",
    "buyAsset",
    "destChain",
    "isSingleTrade",
    "type",
    "sellAmount",
    "buyAmount",
    "destAddress",
  ])

  const [debouncedAmountIn, isAmountInSynced] = useDebouncedValue(sellAmount)
  const [debouncedAmountOut, isAmountOutSynced] = useDebouncedValue(buyAmount)

  const amountIn = getXcSwapAmountIn(sellAsset, debouncedAmountIn)

  // WETH isn't in originAssetMap: selling it takes the unsupported dispatch path
  const xcSwapParams = getXcIntentsSwapParams({
    account,
    assetIn:
      sellAsset && originAssetMap.has(sellAsset.id)
        ? Number(sellAsset.id)
        : null,
    amountIn,
    destination: isXcDestAsset(buyAsset) ? (buyAsset.oneClickId ?? null) : null,
    destChain,
    destAddress,
    slippage: swapSlippage,
  })

  const xcQuoteEnabled = isCrossChain && isReady && !!xcSwapParams

  const {
    data: xcTrade,
    isLoading: isXcQuoteLoading,
    isFetching: isXcQuoteFetching,
    error: xcQuoteError,
  } = useQuery({
    ...xcIntentsSwapQuery(client, xcSwapParams),
    enabled: xcQuoteEnabled,
    placeholderData: amountIn ? keepPreviousData : undefined,
  })

  const isOnChainBuy = !isCrossChain && type === TradeType.Buy
  const omnipoolAssetIn = sellAsset?.id ?? ""
  const omnipoolAssetOut = buyAsset?.id !== undefined ? String(buyAsset.id) : ""

  const omnipoolQueryOptions = isOnChainBuy
    ? bestBuyQuery(rpc, {
        assetIn: omnipoolAssetIn,
        assetOut: omnipoolAssetOut,
        amountOut: debouncedAmountOut,
      })
    : bestSellQuery(rpc, {
        assetIn: omnipoolAssetIn,
        assetOut: omnipoolAssetOut,
        amountIn: debouncedAmountIn,
      })
  const debouncedInput = isOnChainBuy ? debouncedAmountOut : debouncedAmountIn
  const {
    data: omnipoolTrade,
    isLoading: isOmnipoolQuoteLoading,
    isFetching: isOmnipoolQuoteFetching,
    isPlaceholderData: isOmnipoolPlaceholderData,
    error: omnipoolQuoteError,
  } = useQuery({
    ...omnipoolQueryOptions,
    enabled: !isCrossChain && omnipoolQueryOptions.enabled,
    placeholderData: debouncedInput ? keepPreviousData : undefined,
  })

  // The chain no longer accepts buy schedules, so a buy intent is scheduled as
  // a sell of what the buy quote says it costs
  const twapBudget = isOnChainBuy
    ? omnipoolTrade && sellAsset
      ? scaleHuman(omnipoolTrade.amountIn, sellAsset.decimals)
      : ""
    : debouncedAmountIn

  // A TWAP is always an intent, so it has no Router fallback
  const { hasNoRoute, isLoading: isRouteLoading } = useIcePair(
    omnipoolAssetIn,
    omnipoolAssetOut,
  )

  const isTwapAvailable =
    !isCrossChain && isTwapEnabled(omnipoolTrade) && !hasNoRoute

  const {
    data: twap,
    isLoading: isTwapInitialLoading,
    isFetching: isTwapQuoteFetching,
    isPlaceholderData: isTwapPlaceholderData,
  } = useQuery({
    ...bestSellTwapQuery(
      rpc,
      {
        assetIn: omnipoolAssetIn,
        assetOut: omnipoolAssetOut,
        amountIn: twapBudget,
      },
      isTwapAvailable,
    ),
    placeholderData: twapBudget ? keepPreviousData : undefined,
  })

  const isTwapPreviousData =
    isTwapAvailable && isTwapQuoteFetching && isTwapPlaceholderData

  const isTwapLoading =
    isRouteLoading ||
    isTwapInitialLoading ||
    (isOnChainBuy && isOmnipoolQuoteLoading)

  const validXcTrade =
    xcTrade && isXcTradeForAmount(xcTrade, amountIn) ? xcTrade : undefined

  const validOmnipoolTrade =
    omnipoolTrade &&
    omnipoolTrade.type === (isOnChainBuy ? TradeType.Buy : TradeType.Sell) &&
    String(omnipoolTrade.swaps[0]?.assetIn) === omnipoolAssetIn &&
    String(omnipoolTrade.swaps.at(-1)?.assetOut) === omnipoolAssetOut
      ? omnipoolTrade
      : undefined

  // A disabled query still returns its cached order
  const validTwap =
    isTwapAvailable &&
    twap &&
    String(twap.assetIn) === omnipoolAssetIn &&
    String(twap.assetOut) === omnipoolAssetOut
      ? twap
      : undefined

  const quote = useMemo<XcSwapQuote>(() => {
    if (isCrossChain) {
      if (!xcQuoteEnabled) return null
      return validXcTrade ? { kind: "xc", swap: validXcTrade } : null
    }
    return validOmnipoolTrade
      ? { kind: "oc", swap: validOmnipoolTrade, twap: validTwap }
      : null
  }, [
    isCrossChain,
    xcQuoteEnabled,
    validXcTrade,
    validOmnipoolTrade,
    validTwap,
  ])

  const isInputSynced = isOnChainBuy ? isAmountOutSynced : isAmountInSynced

  const isQuoteRefreshing =
    !isInputSynced ||
    (isCrossChain
      ? isXcQuoteFetching
      : isSingleTrade
        ? isOmnipoolQuoteFetching && isOmnipoolPlaceholderData
        : (isOmnipoolQuoteFetching && isOmnipoolPlaceholderData) ||
          isTwapPreviousData)

  const isQuoteLoading = isCrossChain
    ? isXcQuoteLoading
    : isOmnipoolQuoteLoading
  const quoteError = isCrossChain ? xcQuoteError : omnipoolQuoteError

  useEffect(() => {
    if (isQuoteRefreshing) return

    const { field, value } = getQuoteFormUpdate({
      quote,
      type,
      sellAsset,
      buyAsset,
      isSingleTrade,
    })

    if (form.getValues(field) !== value) {
      form.setValue(field, value, { shouldValidate: true })
    }
  }, [quote, buyAsset, sellAsset, form, isSingleTrade, type, isQuoteRefreshing])

  return {
    quote,
    xcSwapParams,
    isQuoteLoading,
    isTwapAvailable,
    isTwapLoading,
    isQuoteRefreshing,
    quoteError,
  }
}
