import { queryOptions, useQuery } from "@tanstack/react-query"

import { TProviderContext, useRpcProvider } from "@/providers/rpcProvider"

/**
 * Whether ICE can fill the pair over any route. The solver picks its own, so a
 * closed best quote alone doesn't rule the pair out.
 */
const icePairQuery = (
  rpc: TProviderContext,
  assetIn: string,
  assetOut: string,
) =>
  queryOptions({
    queryKey: ["trade", "icePair", assetIn, assetOut],
    enabled: rpc.isReady && !!assetIn && !!assetOut && assetIn !== assetOut,
    staleTime: 30_000,
    queryFn: async () => {
      const { router, ice } = rpc.sdk.api
      const pair = [Number(assetIn), Number(assetOut)] as const

      const [solverMode, tradeable] = await Promise.all([
        rpc.papi.query.ICE.CurrentSolverMode.getValue({ at: "best" }),
        router.getTradeableAssets(),
      ])
      if (solverMode.type === "Disabled") return false
      // getRoutes throws for an asset that is in no pool
      if (!pair.every((id) => tradeable.includes(id))) return false

      const routes = await router.getRoutes(...pair)
      const open = await Promise.all(routes.map((r) => ice.isRoutable(r)))
      return open.some(Boolean)
    },
  })

/** For orders that only ICE can fill, so a closed pair has no fallback */
export const useIcePair = (assetIn = "", assetOut = "") => {
  const { data: isPairOpen, isLoading } = useQuery(
    icePairQuery(useRpcProvider(), assetIn, assetOut),
  )

  // A failed read doesn't block the order
  return { hasNoRoute: isPairOpen === false, isLoading }
}
