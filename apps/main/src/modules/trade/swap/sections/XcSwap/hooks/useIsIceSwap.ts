import { getTradeLimits, Trade } from "@galacticcouncil/sdk-next/sor"
import { queryOptions, useQuery } from "@tanstack/react-query"

import { useAssets } from "@/providers/assetsProvider"
import { TProviderContext, useRpcProvider } from "@/providers/rpcProvider"
import { useTradeSettings } from "@/states/tradeSettings"

type AssetLookup = Pick<
  ReturnType<typeof useAssets>,
  "getAsset" | "getErc20AToken"
>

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

/**
 * Whether a single swap is placed as an ICE intent; otherwise it goes to the
 * Router. Submit, the fee estimate, Max and the balance check all follow it.
 */
export const isIceSwap = (
  swap: Trade,
  slippagePct: number,
  isRouteOpen: boolean,
  { getAsset, getErc20AToken }: AssetLookup,
): boolean => {
  const firstSwap = swap.swaps[0]
  const lastSwap = swap.swaps[swap.swaps.length - 1]
  if (!firstSwap || !lastSwap || !isRouteOpen) return false

  const assetIn = String(firstSwap.assetIn)
  const assetOut = String(lastSwap.assetOut)

  // An aToken and its underlying are always 1:1, so the Router swaps them
  const isATokenPair =
    getErc20AToken(assetIn)?.underlyingAssetId === assetOut ||
    getErc20AToken(assetOut)?.underlyingAssetId === assetIn
  if (isATokenPair) return false

  // The chain refuses an intent whose amounts are under either asset's ED
  const { amountIn, amountOut } = getTradeLimits(swap, slippagePct)
  const edIn = BigInt(getAsset(assetIn)?.existentialDeposit ?? "0")
  const edOut = BigInt(getAsset(assetOut)?.existentialDeposit ?? "0")

  return amountIn >= edIn && amountOut >= edOut
}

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
