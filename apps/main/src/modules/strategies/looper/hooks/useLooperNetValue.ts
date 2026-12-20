import { summarizeReserves } from "@galacticcouncil/money-market/core"
import { useMarketReserves } from "@galacticcouncil/money-market/react"
import { useEvmAddress } from "@galacticcouncil/web3-connect"
import { useMemo } from "react"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { useLooperPositions } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { getLooperNetValueUsd } from "@/modules/strategies/looper/utils/netValue"
import { useRpcProvider } from "@/providers/rpcProvider"

/** Net value of the open positions, for totals shown outside the looper pages. */
export const useLooperNetValue = () => {
  const { isReady, featureFlags } = useRpcProvider()
  const evmAddress = useEvmAddress()
  const positions = useLooperPositions()
  const reserves = useMarketReserves()
  const display = useResolveAssetDisplay()

  const priceByAddress = useMemo(() => {
    if (!reserves.data) return undefined

    const currentTimestamp = Math.floor(Date.now() / 1000)

    return new Map(
      summarizeReserves({ ...reserves.data, currentTimestamp }).map(
        ({ underlyingAsset, priceInUsd }) => [
          underlyingAsset.toLowerCase(),
          Number(priceInUsd),
        ],
      ),
    )
  }, [reserves.data])

  const isEnabled = !!evmAddress && (!isReady || featureFlags.looperEnabled)
  const hasPositions = positions.data.length > 0

  // null when a position or its price can't be read
  const getNetValueUsd = () => {
    if (!isEnabled) return 0
    if (!positions.isLoaded) return null

    return getLooperNetValueUsd(
      positions.data.map(({ nav, pair }) => ({
        nav,
        decimals: display(pair.collateralAssetId).decimals,
        priceUsd: priceByAddress?.get(pair.collateral.toLowerCase()),
      })),
    )
  }

  return {
    netValueUsd: getNetValueUsd(),
    hasPositions,
    isLoading:
      isEnabled &&
      (positions.isPending || (hasPositions && reserves.isPending)),
  }
}
