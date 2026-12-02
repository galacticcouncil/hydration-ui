import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"

import { assetMetadataQuery } from "@/api/metadata"
import { DESTINATION_LOGOS } from "@/modules/trade/swap/sections/XcTwap/hooks/useXcTwapAssetPairs"
import {
  toXcDestinationPairs,
  XC_DESTINATIONS,
} from "@/modules/trade/swap/sections/XcTwap/utils/destinations"

export type XcDestinationAssetDisplay = {
  name: string
  symbol: string
  chainKey: string
  logo: string
}

/** Name, symbol and logo of a cross-chain destination, from the static list. */
export const useXcDestinationAsset = (
  assetKey: string | undefined,
): XcDestinationAssetDisplay | undefined => {
  // Logo URLs come from the metadata factory, filled once this query loads
  const { data: metadata } = useQuery(assetMetadataQuery())

  return useMemo(() => {
    const pair = toXcDestinationPairs(XC_DESTINATIONS, DESTINATION_LOGOS).find(
      ({ asset }) => asset.key === assetKey,
    )
    if (!pair) return undefined

    return {
      name: pair.chain.name,
      symbol: pair.asset.symbol,
      chainKey: pair.chain.key,
      logo: pair.asset.logo,
    }
    // metadata only signals that the logo URLs can be resolved
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetKey, metadata])
}
