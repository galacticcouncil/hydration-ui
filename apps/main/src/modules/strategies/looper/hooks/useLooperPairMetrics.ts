import { isHiddenReserve } from "@galacticcouncil/money-market/core"
import {
  useHollarFacilitator,
  useMarketReserves,
  useMoneyMarket,
  useReserveSummaries,
} from "@galacticcouncil/money-market/react"
import { type ReserveSummary } from "@galacticcouncil/money-market/types"
import { useQuery } from "@tanstack/react-query"
import Big from "big.js"
import { useCallback, useMemo } from "react"
import { type Hex } from "viem"

import { findRewardPriceUsd, useRewardsProgram } from "@/api/rewardsDistributor"
import { useResolveReserveApy } from "@/modules/money-market/apy/ReserveApyProvider"
import { DEFAULT_MARKET } from "@/modules/money-market/hooks"
import {
  isHollar,
  reserveAssetId,
} from "@/modules/money-market/reserves/reserves"
import { LOOPER_QUERY_KEY_PREFIX } from "@/modules/strategies/looper/config/constants"
import {
  buildLoop,
  findLoopGroup,
  getLoopAssetIds,
  isLoopEnabled,
  LOOPER_PAIRS,
  type LooperPair,
} from "@/modules/strategies/looper/config/pairs"
import { usePairRiskLevels } from "@/modules/strategies/looper/hooks/usePairRiskLevels"
import { withLoopProgramIncentive } from "@/modules/strategies/looper/utils/apy"
import { getLooperUnavailableReason } from "@/modules/strategies/looper/utils/availability"
import {
  getDeployHealthFactor,
  getMaxLeverage,
  getSliderMaxLeverage,
  projectLooperPosition,
} from "@/modules/strategies/looper/utils/projection"
import { useAssets } from "@/providers/assetsProvider"
import { useRpcProvider } from "@/providers/rpcProvider"

const WAD = 1e18

const knownRate = (rate: { status: string; total?: string } | undefined) =>
  rate?.status === "known" && rate.total !== undefined
    ? Number(rate.total)
    : null

export type LooperPairMetrics = NonNullable<LooperPairRow["data"]>
export type LooperPairRow = ReturnType<
  ReturnType<typeof usePairMetricsResolver>
>

export const isCorrelated = (
  collateral: ReserveSummary,
  debt: ReserveSummary,
) =>
  collateral.eModeCategoryId !== 0 &&
  collateral.eModeCategoryId === debt.eModeCategoryId

type PairMetricsOptions = {
  withRisk?: boolean
}

const usePairMetricsResolver = ({
  withRisk = true,
}: PairMetricsOptions = {}) => {
  const { data: reserves, isPending } = useReserveSummaries()
  const resolveApy = useResolveReserveApy({ withoutProgram: true })
  const { market } = useMoneyMarket()
  // the program runs on the main market's reserves only
  const { latest } = useRewardsProgram()
  const programLatest = market.market === DEFAULT_MARKET ? latest : null
  const rewardPriceUsd =
    programLatest && reserves
      ? findRewardPriceUsd(reserves, programLatest.reward.address)
      : undefined
  const facilitator = useHollarFacilitator()
  const riskOf = usePairRiskLevels(
    withRisk && reserves
      ? getLoopAssetIds(
          reserves.map((r) => reserveAssetId(r.underlyingAsset, market)),
        )
      : [],
  )

  const facilitatorData = facilitator.data
  const reserveByAddress = useMemo(
    () => new Map(reserves?.map((r) => [r.underlyingAsset.toLowerCase(), r])),
    [reserves],
  )

  return useCallback(
    (pair: LooperPair) => {
      const findReserve = (address: string) =>
        reserveByAddress.get(address.toLowerCase())

      const collateralReserve = findReserve(pair.collateral)
      const debtReserve = findReserve(pair.debt)
      const baseApy = collateralReserve
        ? resolveApy(collateralReserve)
        : undefined
      const supplyRate =
        baseApy && collateralReserve && debtReserve
          ? withLoopProgramIncentive(baseApy, {
              collateral: collateralReserve.underlyingAsset,
              debt: debtReserve.underlyingAsset,
              hollar: market.addresses.HOLLAR_TOKEN,
              latest: programLatest,
              rewardPriceUsd,
            }).supply
          : undefined
      const borrowRate = debtReserve
        ? resolveApy(debtReserve).borrow
        : undefined

      const hollarRoom =
        debtReserve && isHollar(debtReserve.underlyingAsset, market)
          ? facilitatorData
            ? Big.max(
                Big(facilitatorData.maxCapacity).minus(facilitatorData.level),
                0,
              ).toString()
            : null
          : undefined

      const data =
        collateralReserve && debtReserve
          ? getPairMetrics({
              pair,
              collateralReserve,
              debtReserve,
              supplyApy: knownRate(supplyRate),
              supplyApyWithoutProgram: knownRate(baseApy?.supply),
              borrowApy: knownRate(borrowRate),
              hollarRoom,
              // the factory checks the aToken id and that the aToken has supply
              hasAToken:
                pair.aCollateralAssetId > 0 &&
                Number(collateralReserve.totalLiquidity) > 0,
            })
          : null

      const risk =
        data && collateralReserve && debtReserve
          ? riskOf(pair.collateralAssetId, pair.debtAssetId, {
              correlated: isCorrelated(collateralReserve, debtReserve),
              hf: data.maxLeverageHf,
            })
          : null
      const isLowRisk = !!findLoopGroup(
        pair.collateralAssetId,
        pair.debtAssetId,
      )?.lowRisk

      return {
        pair,
        data,
        risk: risk && isLowRisk ? { ...risk, level: "low" as const } : risk,
        collateralReserve,
        debtReserve,
        supplyRate,
        isLoading:
          isPending ||
          supplyRate?.status === "loading" ||
          borrowRate?.status === "loading",
      }
    },
    [
      reserveByAddress,
      isPending,
      resolveApy,
      market,
      facilitatorData,
      riskOf,
      programLatest,
      rewardPriceUsd,
    ],
  )
}

export const useLooperPairsMetrics = (
  pairs: LooperPair[] = LOOPER_PAIRS.filter((p) =>
    isLoopEnabled(p.collateralAssetId, p.debtAssetId),
  ),
  options?: PairMetricsOptions,
) => {
  const resolve = usePairMetricsResolver(options)
  return pairs.map(resolve)
}

/**
 * aToken asset ids straight from the chain's ERC20 mapping. The asset
 * registry only knows the aTokens the router trades (no aGSOL, aHEURC, ...).
 */
const useChainATokenIds = (aTokens: string[]) => {
  const { papiClient, isReady } = useRpcProvider()
  const key = aTokens.map((a) => a.toLowerCase()).sort()

  return useQuery({
    queryKey: [LOOPER_QUERY_KEY_PREFIX, "aTokenIds", key],
    enabled: isReady && key.length > 0,
    staleTime: Infinity,
    queryFn: async () => {
      // not in the app's runtime descriptors
      const mapping = papiClient.getUnsafeApi().apis.Erc20MappingApi
      if (!mapping) return new Map<string, number>()
      const ids: unknown[] = await Promise.all(
        key.map((address) =>
          mapping.address_to_asset!(address).catch(() => undefined),
        ),
      )
      return new Map(
        key.flatMap((address, i) => {
          const id = ids[i]
          return id === undefined || id === null
            ? []
            : [[address, Number(id)] as const]
        }),
      )
    },
  }).data
}

export const useLoopBuilder = () => {
  const { data: reserves } = useReserveSummaries()
  const { data: raw } = useMarketReserves()
  const { market } = useMoneyMarket()
  const { getRelatedAToken } = useAssets()

  const chainATokenIds = useChainATokenIds(
    (raw?.reserves ?? []).map((r) => r.aTokenAddress),
  )

  return useMemo(() => {
    const byId = new Map(
      (reserves ?? [])
        .filter((r) => !isHiddenReserve(r.underlyingAsset))
        .map((r) => [reserveAssetId(r.underlyingAsset, market), r]),
    )
    const rawByAsset = new Map(
      (raw?.reserves ?? []).map((r) => [r.underlyingAsset.toLowerCase(), r]),
    )

    const build = (collateralAssetId: string, debtAssetId: string) => {
      const collateral = byId.get(collateralAssetId)
      const debt = byId.get(debtAssetId)
      const rawCollateral =
        collateral && rawByAsset.get(collateral.underlyingAsset.toLowerCase())
      const rawDebt = debt && rawByAsset.get(debt.underlyingAsset.toLowerCase())
      if (!collateral || !debt || !rawCollateral || !rawDebt) return null

      return buildLoop({
        collateralAssetId,
        debtAssetId,
        collateral: collateral.underlyingAsset as Hex,
        aCollateral: rawCollateral.aTokenAddress as Hex,
        debt: debt.underlyingAsset as Hex,
        variableDebt: rawDebt.variableDebtTokenAddress as Hex,
        aCollateralAssetId: Number(
          getRelatedAToken(collateralAssetId)?.id ??
            chainATokenIds?.get(rawCollateral.aTokenAddress.toLowerCase()) ??
            0,
        ),
        eMode: isCorrelated(collateral, debt) ? collateral.eModeCategoryId : 0,
      })
    }

    return { build, assetIds: [...byId.keys()], isReady: !!reserves && !!raw }
  }, [reserves, raw, market, getRelatedAToken, chainATokenIds])
}

export const useLoopCandidates = () => {
  const { build, assetIds, isReady } = useLoopBuilder()
  const resolve = usePairMetricsResolver()

  return useMemo(() => {
    if (!isReady) return null

    return assetIds.flatMap((collateralAssetId) =>
      assetIds.flatMap((debtAssetId) => {
        if (
          collateralAssetId === debtAssetId ||
          !isLoopEnabled(collateralAssetId, debtAssetId)
        )
          return []
        const pair = build(collateralAssetId, debtAssetId)
        return pair ? [resolve(pair)] : []
      }),
    )
  }, [isReady, assetIds, build, resolve])
}

const getPairMetrics = ({
  pair,
  collateralReserve,
  debtReserve,
  supplyApy,
  supplyApyWithoutProgram,
  borrowApy,
  hollarRoom,
  hasAToken,
}: {
  pair: LooperPair
  collateralReserve: ReserveSummary
  debtReserve: ReserveSummary
  supplyApy: number | null
  supplyApyWithoutProgram: number | null
  borrowApy: number | null
  // Hollar is minted, so its room is the facilitator bucket, not the reserve's
  // liquidity
  hollarRoom: string | null | undefined
  hasAToken: boolean
}) => {
  // the position contract enters pair.eMode, so the category's figures apply
  const inEMode =
    pair.eMode !== 0 && collateralReserve.eModeCategoryId === pair.eMode
  const lt = Number(
    inEMode
      ? collateralReserve.eModeLiquidationThreshold
      : collateralReserve.liquidationThreshold,
  )
  const ltv = Number(
    inEMode ? collateralReserve.eModeLtv : collateralReserve.ltv,
  )
  const minHf = Number(pair.minHf) / WAD
  const maxLeverage = getSliderMaxLeverage(getMaxLeverage({ lt, ltv, minHf }))

  const unavailableReason = getLooperUnavailableReason(
    collateralReserve,
    debtReserve,
    {
      sameAsset: pair.collateralAssetId === pair.debtAssetId,
      maxLeverage,
      hasAToken,
      hollarRoom,
    },
  )

  const maxNetApy =
    supplyApy !== null && borrowApy !== null && maxLeverage > 1
      ? projectLooperPosition({
          amount: 1,
          collateralPriceUsd: Number(collateralReserve.priceInUsd),
          debtPriceUsd: Number(debtReserve.priceInUsd),
          leverage: maxLeverage,
          lt,
          minHf,
          supplyApy,
          borrowApy,
        }).netApy
      : null

  return {
    lt,
    ltv,
    minHf,
    maxLeverage,
    maxLeverageHf: getDeployHealthFactor(lt, minHf, maxLeverage),
    supplyApy,
    supplyApyWithoutProgram,
    borrowApy,
    maxNetApy,
    availableLiquidity:
      hollarRoom !== undefined ? hollarRoom : debtReserve.availableLiquidity,
    unavailableReason,
  }
}
