import { Trade } from "@galacticcouncil/sdk-next/sor"
import { queryOptions, useQuery } from "@tanstack/react-query"

import {
  AssetLookup,
  isIceSwap,
} from "@/modules/trade/swap/sections/XcSwap/lib/isIceSwap"
import { useAssets } from "@/providers/assetsProvider"
import { TProviderContext, useRpcProvider } from "@/providers/rpcProvider"
import { useTradeSettings } from "@/states/tradeSettings"

/** Whether the ICE solver is on and open to every venue on the route */
export const iceRouteQuery = (rpc: TProviderContext, swaps: Trade["swaps"]) =>
  queryOptions({
    queryKey: [
      "trade",
      "iceRoute",
      swaps.map(
        ({ pool, poolId, poolAddress, assetIn, assetOut }) =>
          `${pool}:${poolId ?? poolAddress}:${assetIn}:${assetOut}`,
      ),
    ],
    enabled: rpc.isReady && swaps.length > 0,
    staleTime: 30_000,
    queryFn: async () => {
      const [solverMode, isRoutable] = await Promise.all([
        rpc.papi.query.ICE.CurrentSolverMode.getValue({ at: "best" }),
        rpc.sdk.api.ice.isRoutable(swaps),
      ])

      // With the solver disabled the chain refuses every new intent
      return solverMode.type !== "Disabled" && isRoutable
    },
  })

/** `isIceSwap` read at submit or estimate time; a failed read goes to the Router */
export const getIsIceSwap = async (
  rpc: TProviderContext,
  swap: Trade,
  slippagePct: number,
  assets: AssetLookup,
): Promise<boolean> => {
  const isRouteOpen = await rpc.queryClient
    .fetchQuery(iceRouteQuery(rpc, swap.swaps))
    .catch(() => false)

  return isIceSwap(swap, slippagePct, isRouteOpen, assets)
}

export const useIsIceSwap = (swap: Trade | null) => {
  const rpc = useRpcProvider()
  const { getAsset, getErc20AToken } = useAssets()
  const {
    swap: {
      single: { swapSlippage },
    },
  } = useTradeSettings()

  const { data: isRouteOpen, isLoading } = useQuery(
    iceRouteQuery(rpc, swap?.swaps ?? []),
  )

  return {
    isIceSwap:
      !!swap &&
      isIceSwap(swap, swapSlippage, isRouteOpen ?? false, {
        getAsset,
        getErc20AToken,
      }),
    isLoading,
  }
}
