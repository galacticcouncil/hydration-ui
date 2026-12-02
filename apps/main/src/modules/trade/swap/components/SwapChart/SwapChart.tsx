import { Box, Paper } from "@galacticcouncil/ui/components"
import { HYDRATION_CHAIN_KEY } from "@galacticcouncil/utils"
import { useSearch } from "@tanstack/react-router"
import React from "react"

import {
  KRAKEN_SYMBOLS,
  krakenPairForPlatform,
  KrakenPlatform,
} from "@/api/external/kraken"
import { ChartState } from "@/components/ChartState"
import { TradeChart } from "@/modules/trade/swap/components/TradeChart/TradeChart"
import { XcSwapChart } from "@/modules/trade/swap/components/XcSwapChart/XcSwapChart"
import { useXcDestinationAsset } from "@/modules/trade/swap/sections/XcSwap/hooks/useXcDestinationAsset"
import { useAssets } from "@/providers/assetsProvider"

type SwapChartProps = {
  readonly height: number
}

const CrossChainChartShell: React.FC<{
  readonly height: number
  readonly isLoading?: boolean
  readonly isEmpty?: boolean
}> = ({ height, isLoading, isEmpty = false }) => (
  <Paper p="xl">
    <Box sx={{ height }}>
      <ChartState sx={{ height }} isLoading={isLoading} isEmpty={isEmpty} />
    </Box>
  </Paper>
)

export const SwapChart: React.FC<SwapChartProps> = ({ height }) => {
  const { getAsset } = useAssets()
  const { assetIn, assetOut, destPlatform } = useSearch({
    from: "/trade/_history",
  })

  const sellAsset = getAsset(assetIn)
  const destAsset = useXcDestinationAsset(assetOut)

  const isCrossChain = destPlatform !== HYDRATION_CHAIN_KEY
  const hasKrakenChart = !!krakenPairForPlatform(destPlatform)
  // An assetOut that isn't a destination (e.g. a pasted URL) charts the platform's coin
  const destSymbol =
    destAsset?.symbol ?? KRAKEN_SYMBOLS[destPlatform as KrakenPlatform]

  if (isCrossChain && hasKrakenChart) {
    if (!sellAsset) {
      return <CrossChainChartShell height={height} isLoading />
    }

    if (!destSymbol) {
      return <CrossChainChartShell height={height} isEmpty />
    }

    return (
      <XcSwapChart
        height={height}
        sellAssetId={assetIn}
        sellSymbol={sellAsset.symbol}
        destPlatform={destPlatform}
        destSymbol={destSymbol}
      />
    )
  }

  return <TradeChart height={height} />
}
