import { SELL_ONLY_ASSETS } from "@galacticcouncil/utils"
import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"

import { useXcIntentsClient, xcIntentsDestinationsQuery } from "@/api/xcIntents"
import {
  XcAsset,
  XcChainAssetPair,
} from "@/modules/trade/swap/sections/XcSwap/types"
import {
  DESTINATION_LOGOS,
  toHydrationXcAsset,
  useHydrationXcChain,
} from "@/modules/trade/swap/sections/XcTwap/hooks/useXcTwapAssetPairs"
import { toXcSwapDestinationPairs } from "@/modules/trade/swap/sections/XcTwap/utils/destinations"
import { useAssets } from "@/providers/assetsProvider"
import { NATIVE_EVM_ASSET_ID } from "@/utils/consts"

/**
 * Market's From and To pickers. Any tradable asset sells on Hydration; a
 * cross-chain swap takes all but WETH (`originAssetMap`), whose dispatch path
 * isn't supported.
 */
export const useXcSwapAssetPairs = () => {
  const client = useXcIntentsClient()
  const { tradable } = useAssets()
  const hydrationChain = useHydrationXcChain()
  const { data: destinations, isLoading: isDestLoading } = useQuery(
    xcIntentsDestinationsQuery(client),
  )

  const sourceChainAssetPairs = useMemo<XcChainAssetPair[]>(
    () =>
      tradable.map((asset) => ({
        chain: hydrationChain,
        asset: toHydrationXcAsset(asset),
      })),
    [hydrationChain, tradable],
  )

  const originAssetMap = useMemo<Map<string, XcAsset>>(
    () =>
      new Map(
        sourceChainAssetPairs
          .filter(({ asset }) => asset.key !== NATIVE_EVM_ASSET_ID)
          .map(({ asset }) => [asset.key, asset]),
      ),
    [sourceChainAssetPairs],
  )

  const destChainAssetPairs = useMemo<XcChainAssetPair[]>(
    () => [
      ...toXcSwapDestinationPairs(destinations ?? [], DESTINATION_LOGOS),
      ...sourceChainAssetPairs.filter(
        ({ asset }) => !SELL_ONLY_ASSETS.includes(asset.key),
      ),
    ],
    [destinations, sourceChainAssetPairs],
  )

  return {
    sourceChainAssetPairs,
    originAssetMap,
    destChainAssetPairs,
    isOriginLoading: false,
    isDestLoading,
  }
}
