import { useAccount } from "@galacticcouncil/web3-connect"
import { useQuery } from "@tanstack/react-query"
import { useCallback, useMemo } from "react"

import { useAccountIntents } from "@/api/intents"
import { assetMetadataQuery } from "@/api/metadata"
import { buildIntentOrderRows } from "@/modules/trade/orders/lib/buildOrderRows"
import {
  OrderData,
  XcDestinationDisplay,
} from "@/modules/trade/orders/lib/orderData"
import { DESTINATION_LOGOS } from "@/modules/trade/swap/sections/XcTwap/hooks/useXcTwapAssetPairs"
import {
  toXcDestinationPairs,
  XC_DESTINATIONS,
} from "@/modules/trade/swap/sections/XcTwap/utils/destinations"
import { useAssets } from "@/providers/assetsProvider"
import { numericallyDesc } from "@/utils/sort"

export const useXcDestinationLookup = () => {
  const { data: metadata } = useQuery(assetMetadataQuery())

  const byLedgerId = useMemo(
    () =>
      new Map<string, XcDestinationDisplay>(
        toXcDestinationPairs(XC_DESTINATIONS, DESTINATION_LOGOS).map(
          ({ chain, asset }) => [
            asset.key,
            {
              symbol: asset.symbol,
              decimals: asset.decimals,
              logo: asset.logo,
              chainLogo: chain.logo,
            },
          ],
        ),
      ),
    // Logo URLs are empty until the metadata loads
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [metadata],
  )

  return useCallback(
    (ledgerId: string) => byLedgerId.get(ledgerId) ?? null,
    [byLedgerId],
  )
}

export const useIntentOrdersData = () => {
  const { account } = useAccount()
  const { getAssetWithFallback } = useAssets()

  const {
    data: intents,
    isLoading,
    isError,
  } = useAccountIntents(account?.address ?? "")

  const getXcDestination = useXcDestinationLookup()

  const orders = useMemo<OrderData[]>(() => {
    if (!intents) return []

    return buildIntentOrderRows(
      intents,
      getAssetWithFallback,
      getXcDestination,
    ).sort((a, b) => numericallyDesc(a.timestamp ?? 0, b.timestamp ?? 0))
  }, [intents, getAssetWithFallback, getXcDestination])

  return { orders, isLoading, isError }
}
