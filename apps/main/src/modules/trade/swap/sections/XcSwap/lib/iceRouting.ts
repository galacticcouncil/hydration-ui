import { pool } from "@galacticcouncil/sdk-next"

import { Papi } from "@/providers/rpcProvider"

type RoutingEntry = Awaited<
  ReturnType<Papi["query"]["ICE"]["SolverRouting"]["getEntries"]>
>[number]

const pairKey = (type: string, ids: ReadonlyArray<number>) =>
  `${type}:${[...ids].sort((a, b) => a - b).join("-")}`

const targetKeys = ({ type, value }: RoutingEntry["keyArgs"][0]): string[] => {
  switch (type) {
    case "OmnipoolAsset":
    case "StableswapPool":
      return [`${type}:${value}`]
    case "XykPool":
    case "AaveWrap":
      return [pairKey(type, value)]
    case "XykPools":
      return value.map((pair) => pairKey("XykPool", pair))
    case "AaveWraps":
      return value.map((pair) => pairKey("AaveWrap", pair))
    case "UniswapV3Pool":
      return [`${type}:${value.toLowerCase()}`]
    case "UniswapV3Pools":
      return value.map((address) => `UniswapV3Pool:${address.toLowerCase()}`)
  }
}

/**
 * Whether the ICE solver can see every hop of a router quote, per
 * `ICE.SolverRouting`: Omnipool and stableswap are in unless Excluded, every
 * other venue (XYK, Aave, V3) only when Included, LBP and HSM never.
 * Exclusion wins. Sufficient, not necessary: a false result can mean ICE has
 * another path, which only costs an unneeded router fallback.
 */
export const isIceRoutable = (
  swaps: ReadonlyArray<pool.Hop>,
  routing: ReadonlyArray<RoutingEntry>,
): boolean => {
  const included = new Set<string>()
  const excluded = new Set<string>()
  for (const { keyArgs, value } of routing) {
    const set = value.type === "Excluded" ? excluded : included
    targetKeys(keyArgs[0]).forEach((key) => set.add(key))
  }

  const isIn = (key: string) => included.has(key) && !excluded.has(key)

  return swaps.every(
    ({ pool: type, poolId, poolAddress, assetIn, assetOut }) => {
      switch (type) {
        case pool.PoolType.Omni:
          return (
            !excluded.has(`OmnipoolAsset:${assetIn}`) &&
            !excluded.has(`OmnipoolAsset:${assetOut}`)
          )
        case pool.PoolType.Stable:
          return !excluded.has(`StableswapPool:${poolId}`)
        case pool.PoolType.XYK:
          return isIn(pairKey("XykPool", [assetIn, assetOut]))
        case pool.PoolType.Aave:
          return isIn(pairKey("AaveWrap", [assetIn, assetOut]))
        case pool.PoolType.V3:
          return isIn(`UniswapV3Pool:${poolAddress.toLowerCase()}`)
        default:
          return false
      }
    },
  )
}
