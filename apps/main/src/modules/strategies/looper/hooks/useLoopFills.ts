import { PoolType } from "@galacticcouncil/sdk-next/pool"
import { useQueries, useQuery } from "@tanstack/react-query"
import { formatUnits } from "viem"

import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { LOOPER_QUERY_KEY_PREFIX } from "@/modules/strategies/looper/config/constants"
import { type LooperPair } from "@/modules/strategies/looper/config/pairs"
import { getFillBlock } from "@/modules/strategies/looper/utils/fills"
import {
  FILL_MARGIN_BPS,
  type FillProbe,
  getFillsUpTo,
  getSwapLossBps,
} from "@/modules/strategies/looper/utils/loops"
import { useAssets } from "@/providers/assetsProvider"
import { useRpcProvider } from "@/providers/rpcProvider"
import {
  MAX_LOOPER_SLIPPAGE,
  useLooperSlippageBps,
} from "@/states/looperSettings"

const PROBE_USD = [100]
// small enough that only a pool price off the oracle makes it lose much
const GAP_PROBE_USD = 100
const FILL_STALE_MS = 60_000
// the solver does not simulate these by default, so a route through them won't fill
const UNFILLABLE_POOLS: string[] = [PoolType.XYK, PoolType.LBP, PoolType.HSM]

type Leg = {
  assetIn: string
  assetOut: string
  inDecimals: number
  outDecimals: number
  inPriceUsd: number
  outPriceUsd: number
}

type FillPrices = { collateralPriceUsd: number; debtPriceUsd: number }

const useQuoteLoss = () => {
  const { sdk } = useRpcProvider()

  // Loss in bps, both sides valued at oracle prices.
  return async (leg: Leg, usd: number) => {
    const amountIn = (usd / leg.inPriceUsd).toFixed(leg.inDecimals)
    try {
      const trade = await sdk.api.router.getBestSell(
        Number(leg.assetIn),
        Number(leg.assetOut),
        amountIn,
      )
      if (trade.swaps.some((s) => UNFILLABLE_POOLS.includes(s.pool)))
        return Infinity
      const out = Number(formatUnits(trade.amountOut, leg.outDecimals))
      return getSwapLossBps(usd, out * leg.outPriceUsd)
    } catch {
      return Infinity
    }
  }
}

// Ramp sells debt for the collateral's aToken; unwind sells it back.
const useLegs = () => {
  const { getAssetWithFallback } = useAssets()
  return (pair: LooperPair, prices: FillPrices) => {
    const debt = getAssetWithFallback(pair.debtAssetId)
    const aCollateral = getAssetWithFallback(pair.aCollateralAssetId.toString())
    const debtSide = {
      id: pair.debtAssetId,
      decimals: debt.decimals,
      price: prices.debtPriceUsd,
    }
    // the aToken is 1:1 with the collateral, so it takes the collateral's price
    const aSide = {
      id: pair.aCollateralAssetId.toString(),
      decimals: aCollateral.decimals,
      price: prices.collateralPriceUsd,
    }
    const leg = (a: typeof debtSide, b: typeof debtSide): Leg => ({
      assetIn: a.id,
      assetOut: b.id,
      inDecimals: a.decimals,
      outDecimals: b.decimals,
      inPriceUsd: a.price,
      outPriceUsd: b.price,
    })
    return { ramp: leg(debtSide, aSide), unwind: leg(aSide, debtSide) }
  }
}

export const useLoopFillHints = (
  loops: { pair: LooperPair; prices: FillPrices }[],
) => {
  const { isReady } = useRpcProvider()
  const quoteLoss = useQuoteLoss()
  const legsOf = useLegs()
  const margin = useLooperSlippageBps() - FILL_MARGIN_BPS

  return useQueries({
    queries: loops.map(({ pair, prices }) => ({
      queryKey: [LOOPER_QUERY_KEY_PREFIX, "fillHint", pair.slug],
      enabled: isReady,
      staleTime: FILL_STALE_MS,
      queryFn: async () => {
        const { ramp, unwind } = legsOf(pair, prices)
        const probes: FillProbe[] = await Promise.all(
          PROBE_USD.map(async (usd) => ({
            usd,
            rampLossBps: await quoteLoss(ramp, usd),
            unwindLossBps: await quoteLoss(unwind, usd),
          })),
        )
        return probes
      },
    })),
    combine: (results) =>
      new Map(
        loops.map(({ pair }, i) => {
          const probes = results[i]?.data
          return [pair.slug, probes && getFillsUpTo(probes, margin)]
        }),
      ),
  })
}

export const useLoopFillCheck = (
  pair: LooperPair,
  volumeUsd: number,
  prices: FillPrices,
) => {
  const { isReady } = useRpcProvider()
  const quoteLoss = useQuoteLoss()
  const legsOf = useLegs()
  const limitBps = useLooperSlippageBps()
  // ceil, so a borrow under $0.50 is still checked
  const [usd, isSynced] = useDebouncedValue(Math.ceil(volumeUsd))

  const { data } = useQuery({
    queryKey: [LOOPER_QUERY_KEY_PREFIX, "fillCheck", pair.slug, usd],
    enabled: isReady && usd > 0,
    staleTime: FILL_STALE_MS,
    queryFn: async () => {
      const { ramp, unwind } = legsOf(pair, prices)
      const probeUsd = Math.min(usd, GAP_PROBE_USD)
      const [rampLossBps, unwindLossBps, probeRampLossBps, probeUnwindLossBps] =
        await Promise.all([
          quoteLoss(ramp, usd),
          quoteLoss(unwind, usd),
          quoteLoss(ramp, probeUsd),
          quoteLoss(unwind, probeUsd),
        ])
      return {
        full: { rampLossBps, unwindLossBps },
        probe: {
          rampLossBps: probeRampLossBps,
          unwindLossBps: probeUnwindLossBps,
        },
      }
    },
    select: ({ full, probe }) => ({
      ...full,
      block: getFillBlock(full, probe, limitBps, MAX_LOOPER_SLIPPAGE),
    }),
  })

  // undefined until the check has run for the current size
  return isSynced ? data?.block : undefined
}
