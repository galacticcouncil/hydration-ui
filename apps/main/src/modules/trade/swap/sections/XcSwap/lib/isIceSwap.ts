import { getTradeLimits, Trade } from "@galacticcouncil/sdk-next/sor"

import { useAssets } from "@/providers/assetsProvider"

export type AssetLookup = Pick<
  ReturnType<typeof useAssets>,
  "getAsset" | "getErc20AToken"
>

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
