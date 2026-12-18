import { getTradeLimits } from "@galacticcouncil/sdk-next/sor"
import { HYDRATION_CHAIN_KEY } from "@galacticcouncil/utils"
import { useAccount, WalletMode } from "@galacticcouncil/web3-connect"
import { SwapParams } from "@galacticcouncil/xc-intents"
import { useSearch } from "@tanstack/react-router"
import Big from "big.js"
import { createContext, useContext, useEffect, useMemo, useState } from "react"
import { FormProvider } from "react-hook-form"

import { HealthFactorResult } from "@/api/aave"
import { useKrakenSpotPrice } from "@/api/external/kraken"
import { TradeType } from "@/api/trade"
import { useXcIntentsClient } from "@/api/xcIntents"
import { useIsIceSwap } from "@/modules/trade/swap/sections/XcSwap/hooks/useIsIceSwap"
import { useMaxSellAmount } from "@/modules/trade/swap/sections/XcSwap/hooks/useMaxSellAmount"
import { useSubmitByQuote } from "@/modules/trade/swap/sections/XcSwap/hooks/useSubmitByQuote"
import { useXcDestBalance } from "@/modules/trade/swap/sections/XcSwap/hooks/useXcDestBalance"
import { useXcSwapAssetPairs } from "@/modules/trade/swap/sections/XcSwap/hooks/useXcSwapAssetPairs"
import {
  useXcSwapForm,
  XcSwapFormValues,
} from "@/modules/trade/swap/sections/XcSwap/hooks/useXcSwapForm"
import { useXcSwapHealthFactor } from "@/modules/trade/swap/sections/XcSwap/hooks/useXcSwapHealthFactor"
import {
  useXcSwapQuote,
  XcSwapQuote,
} from "@/modules/trade/swap/sections/XcSwap/hooks/useXcSwapQuote"
import { useXcSwapRequiredWalletMode } from "@/modules/trade/swap/sections/XcSwap/hooks/useXcSwapRequiredWalletMode"
import { useXcSwapSelection } from "@/modules/trade/swap/sections/XcSwap/hooks/useXcSwapSelection"
import {
  XcAsset,
  XcChainAssetPair,
} from "@/modules/trade/swap/sections/XcSwap/types"
import { useRpcProvider } from "@/providers/rpcProvider"
import { useTradeSettings } from "@/states/tradeSettings"
import { scaleHuman } from "@/utils/formatting"

export type { XcSwapQuote }

type XcSwapContextValue = {
  readonly sourceChainAssetPairs: XcChainAssetPair[]
  readonly originAssetMap: Map<string, XcAsset>
  readonly destChainAssetPairs: XcChainAssetPair[]
  readonly isCrossChain: boolean
  readonly quote: XcSwapQuote
  /** What the cross-chain quote was asked with; null until it can run */
  readonly xcSwapParams: SwapParams | null
  readonly isQuoteLoading: boolean
  readonly isTwapAvailable: boolean
  readonly isTwapLoading: boolean
  readonly isQuoteRefreshing: boolean
  readonly healthFactor: HealthFactorResult | undefined
  readonly isHealthFactorLoading: boolean
  readonly isSelectionLoading: boolean
  readonly maxSwapSellBalance: string
  readonly maxTwapSellBalance: string
  readonly isMaxSwapSellBalanceLoading: boolean
  readonly isMaxTwapSellBalanceLoading: boolean
  readonly destBalance: string | undefined
  readonly isDestBalanceLoading: boolean
  readonly destSpotPrice: number | undefined
  readonly isDestSpotPriceLoading: boolean
  readonly onSubmit: (values: XcSwapFormValues) => void
  readonly isLoading: boolean
  readonly quoteError: Error | null
  readonly requiredWalletMode: WalletMode | null
  readonly isWalletCompatible: boolean
}

const XcSwapContext = createContext<XcSwapContextValue>({
  sourceChainAssetPairs: [],
  originAssetMap: new Map(),
  destChainAssetPairs: [],
  isCrossChain: false,
  quote: null,
  xcSwapParams: null,
  isQuoteLoading: false,
  isTwapAvailable: false,
  isTwapLoading: false,
  isQuoteRefreshing: false,
  healthFactor: undefined,
  isHealthFactorLoading: false,
  isSelectionLoading: true,
  maxSwapSellBalance: "0",
  maxTwapSellBalance: "0",
  isMaxSwapSellBalanceLoading: false,
  isMaxTwapSellBalanceLoading: false,
  destBalance: undefined,
  isDestBalanceLoading: false,
  destSpotPrice: undefined,
  isDestSpotPriceLoading: false,
  onSubmit: () => {},
  isLoading: false,
  quoteError: null,
  requiredWalletMode: null,
  isWalletCompatible: true,
})

export const useXcSwap = () => useContext(XcSwapContext)

type XcSwapProviderProps = {
  children: React.ReactNode
  assetIn: string
  assetOut: string
}

export const XcSwapProvider: React.FC<XcSwapProviderProps> = ({
  children,
  assetIn,
  assetOut,
}) => {
  const { account } = useAccount()
  const rpc = useRpcProvider()
  const { destPlatform } = useSearch({ from: "/trade/_history" })

  const {
    maxSwapSellBalance,
    maxTwapSellBalance,
    isMaxSwapSellBalanceLoading,
    isMaxTwapSellBalanceLoading,
  } = useMaxSellAmount({
    assetIn,
    assetOut,
    enabled: destPlatform === HYDRATION_CHAIN_KEY,
  })

  const [isIceSwap, setIsIceSwap] = useState(true)

  const form = useXcSwapForm({
    maxSwapSellBalance,
    maxTwapSellBalance,
    isMaxSwapSellBalanceLoading,
    isMaxTwapSellBalanceLoading,
    isIceSwap,
  })
  const {
    swap: {
      single: { swapSlippage },
    },
  } = useTradeSettings()
  const client = useXcIntentsClient()
  const {
    sourceChainAssetPairs,
    originAssetMap,
    destChainAssetPairs,
    isOriginLoading,
    isDestLoading,
  } = useXcSwapAssetPairs()

  const { isSelectionLoading, isCrossChain } = useXcSwapSelection({
    form,
    sourceChainAssetPairs,
    destChainAssetPairs,
    assetIn,
    assetOut,
    destPlatform,
    isOriginLoading,
    isDestLoading,
  })

  const {
    quote,
    xcSwapParams,
    isQuoteLoading,
    isTwapAvailable,
    isTwapLoading,
    isQuoteRefreshing,
    quoteError,
  } = useXcSwapQuote({
    form,
    rpc,
    client,
    account,
    originAssetMap,
    isCrossChain,
    swapSlippage,
  })

  const ocSwap = quote?.kind === "oc" ? quote.swap : null
  const { isIceSwap: isQuoteIceSwap, isLoading: isIceSwapLoading } =
    useIsIceSwap(ocSwap)

  // Until the venue is known, assume ICE: it spends the larger amount
  const isIceVenue = !ocSwap || isIceSwapLoading || isQuoteIceSwap
  useEffect(() => {
    setIsIceSwap(isIceVenue)
  }, [isIceVenue])

  const [sellAsset, isSingleTrade] = form.watch(["sellAsset", "isSingleTrade"])
  const iceBuyAmountIn =
    ocSwap?.type === TradeType.Buy && isSingleTrade && isIceVenue && sellAsset
      ? scaleHuman(
          getTradeLimits(ocSwap, swapSlippage).amountIn,
          sellAsset.decimals,
        )
      : undefined

  const { healthFactor, isHealthFactorLoading } = useXcSwapHealthFactor({
    rpc,
    form,
    account,
    isCrossChain,
    iceBuyAmountIn,
  })

  const { balance: destBalance, isLoading: isDestBalanceLoading } =
    useXcDestBalance({ form })

  const destChain = form.watch("destChain")
  const { data: destSpotPrice, isLoading: isDestSpotPriceLoading } =
    useKrakenSpotPrice(destChain?.platform)

  const destChainAssetPairsWithBalance = useMemo<XcChainAssetPair[]>(() => {
    if (!destBalance || !destChain) return destChainAssetPairs

    return destChainAssetPairs.map((pair) =>
      pair.chain.key === destChain.key
        ? {
            ...pair,
            asset: {
              ...pair.asset,
              balance: destBalance,
              balanceUsd: destSpotPrice
                ? Big(destBalance).mul(destSpotPrice).toString()
                : undefined,
            },
          }
        : pair,
    )
  }, [destChainAssetPairs, destChain, destBalance, destSpotPrice])

  const { requiredWalletMode, isWalletCompatible } =
    useXcSwapRequiredWalletMode({ form, isCrossChain })

  const { onSubmit, isSubmitting } = useSubmitByQuote({
    form,
    quote: isQuoteRefreshing ? null : quote,
    maxSwapSellBalance,
    maxTwapSellBalance,
    xcSwapParams,
  })

  return (
    <XcSwapContext.Provider
      value={{
        sourceChainAssetPairs,
        originAssetMap,
        destChainAssetPairs: destChainAssetPairsWithBalance,
        isCrossChain,
        quote,
        xcSwapParams,
        isQuoteLoading,
        isTwapAvailable,
        isTwapLoading,
        isQuoteRefreshing,
        healthFactor,
        isHealthFactorLoading,
        isSelectionLoading,
        maxSwapSellBalance,
        maxTwapSellBalance,
        isMaxSwapSellBalanceLoading,
        isMaxTwapSellBalanceLoading,
        destBalance,
        isDestBalanceLoading,
        destSpotPrice,
        isDestSpotPriceLoading,
        onSubmit,
        isLoading: isOriginLoading || isSubmitting,
        quoteError,
        requiredWalletMode,
        isWalletCompatible,
      }}
    >
      <FormProvider {...form}>{children}</FormProvider>
    </XcSwapContext.Provider>
  )
}
