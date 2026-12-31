import { PRIME_ASSET_ID } from "@galacticcouncil/utils"
import { queryOptions, useQueries, useQuery } from "@tanstack/react-query"
import { formatUnits } from "viem"

import { useBorrowAssetsApy } from "@/api/borrow"
import {
  JUICER_VAULTS,
  type JuicerVaultConfig,
} from "@/modules/strategies/juicer/config/vaults"
import {
  useBaseRates,
  useVaultDisplayAsset,
} from "@/modules/strategies/juicer/hooks/useCollateralEquivalent"
import {
  depositCapacityQuery,
  subLoopQuery,
  vaultStatsQuery,
} from "@/modules/strategies/juicer/hooks/useVaultReads"
import {
  computeVaultApr,
  positionApr,
  primeSupplyApr,
} from "@/modules/strategies/juicer/utils/accounting"
import { depositBlocker } from "@/modules/strategies/juicer/utils/depositGates"
import { juicerQueryKeys } from "@/modules/strategies/juicer/utils/queryKeys"
import {
  readWeeklyPrimeApr,
  readYieldPositions,
} from "@/modules/strategies/juicer/utils/yieldPositions"
import {
  borrowDeployedFraction,
  targetLoopLeverage,
  toApy,
} from "@/modules/strategies/juicer/utils/yieldRate"
import { TAsset, useAssets } from "@/providers/assetsProvider"
import { type TProviderContext, useRpcProvider } from "@/providers/rpcProvider"
import { useAssetsPrice } from "@/states/displayAsset"

const VAULT_ASSET_IDS = JUICER_VAULTS.map((vault) => vault.assetId)

/**
 * The room left at or below this share of the cap counts as full: the capacity
 * bar already reads "<0.01% left", and the interest the vault accrues between
 * signing and inclusion swallows a deposit that small.
 */
export const FULL_SHARE_BPS = 1n

export const isNearlyFull = (remaining: number, cap: number) =>
  remaining <= (cap * Number(FULL_SHARE_BPS)) / 10_000

export const remainingCapacity = (tvl: number, cap: number) => {
  const remaining = Math.max(cap - tvl, 0)
  return { remaining, remainingPct: cap > 0 ? (remaining / cap) * 100 : 0 }
}

export type VaultDepositState = "open" | "paused" | "full" | "unavailable"

export const vaultDepositState = (
  stats:
    | Pick<
        JuicerVaultStats,
        | "launched"
        | "paused"
        | "depositsPaused"
        | "deficitStop"
        | "deleverPending"
        | "deploying"
        | "remaining"
        | "cap"
      >
    | undefined,
): VaultDepositState => {
  if (!stats?.launched) return "unavailable"
  if (depositBlocker(stats) !== null) return "paused"
  // an unreadable stop fails closed like the deposit form
  if (stats.deficitStop === null) return "unavailable"
  if (stats.remaining <= 0 || isNearlyFull(stats.remaining, stats.cap))
    return "full"
  return "open"
}

export type JuicerVaultStats = {
  tvl: number
  cap: number
  remaining: number
  remainingPct: number
  /** ledger wired and supply bootstrapped; deposit() reverts before */
  launched: boolean
  paused: boolean
  depositsPaused: boolean
  deficitStop: boolean | null
  deleverPending: boolean
  /** a borrowing round still deploying; null when unreadable */
  deploying: boolean | null
  exchangeRate: number
  maxLtv: number | null
  targetLtv: number | null
  mainCollUsd: number | null
  mainDebtUsd: number | null
  /** HOLLAR that covers exits' share of a strategy shortfall */
  protocolReserveHollar: number | null
  pendingDeployment: string | null
}

export type JuicerVaultMarket = {
  vault: JuicerVaultConfig
  /** the raw collateral asset as registered (2-Pool-GETH for the GETH vault) */
  asset: TAsset
  /** what the user sees: the base asset (ETH) when the collateral tracks one */
  displayAsset: TAsset
  /** collateral -> display-asset spot rate; null while loading — hold amounts back */
  baseRate: string | null
  stats: JuicerVaultStats | undefined
  targetApy: number | null
  runRateApy: number | null
  aprWithWeeklyPrime: number | null
  /** Main borrowing as a share of the vault's target. */
  deployedFraction: number | null
  /** allocation gate closed — nothing accrues regardless of the estimate */
  accrualPaused: boolean
  price: number
  tvlUsd: number
}

const yieldPositionsQuery = ({ isReady, evm }: TProviderContext) =>
  queryOptions({
    queryKey: juicerQueryKeys.yieldPositions(),
    enabled: isReady,
    queryFn: () => readYieldPositions(evm, JUICER_VAULTS),
    refetchInterval: 30_000,
    staleTime: 15_000,
    retry: false,
  })

const weeklyPrimeQuery = (
  { isReady, evm }: TProviderContext,
  enabled: boolean,
) =>
  queryOptions({
    queryKey: juicerQueryKeys.primeWeek(),
    enabled: isReady && enabled,
    queryFn: () => readWeeklyPrimeApr(evm),
    refetchInterval: 600_000,
    staleTime: 600_000,
    retry: false,
  })

export const useJuicerVaults = ({ withHistory = false } = {}) => {
  const rpc = useRpcProvider()
  const { getAssetWithFallback } = useAssets()
  const { getRate, isLoading: isRateLoading } = useBaseRates()
  const getDisplayAsset = useVaultDisplayAsset()
  const { getAssetPrice, isLoading: isPriceLoading } =
    useAssetsPrice(VAULT_ASSET_IDS)

  const statsQueries = useQueries({
    queries: JUICER_VAULTS.map((vault) =>
      vaultStatsQuery(rpc, vault, getAssetWithFallback(vault.assetId).decimals),
    ),
  })
  // the deposit form polls this every 10 s; sharing it keeps the table's
  // remaining capacity in step with the form (vault stats refresh every 30 s)
  const capacityQueries = useQueries({
    queries: JUICER_VAULTS.map((vault) => depositCapacityQuery(rpc, vault)),
  })
  const loop = useQuery(subLoopQuery(rpc))
  const subLoop = loop.isError ? undefined : loop.data
  const positions = useQuery(yieldPositionsQuery(rpc))
  const history = useQuery(weeklyPrimeQuery(rpc, withHistory))
  const { data: apyData, isLoading: isApyLoading } = useBorrowAssetsApy([
    PRIME_ASSET_ID,
  ])
  const primeSupplyApy = apyData?.find(
    (a) => a.assetId === PRIME_ASSET_ID,
  )?.totalSupplyApy

  const vaults = JUICER_VAULTS.map<JuicerVaultMarket>((vault, i) => {
    const statsQuery = statsQueries[i]
    const data = statsQuery?.data
    const room = capacityQueries[i]?.data?.maximum
    const price = Number(getAssetPrice(vault.assetId).price || 0)
    const stats = data && {
      tvl: data.totalAssets,
      cap: data.tvlCap,
      ...remainingCapacity(
        room === undefined
          ? data.totalAssets
          : data.tvlCap -
              Number(
                formatUnits(room, getAssetWithFallback(vault.assetId).decimals),
              ),
        data.tvlCap,
      ),
      launched: data.launched,
      paused: data.paused,
      depositsPaused: data.depositsPaused,
      deficitStop: data.deficitStop,
      deleverPending: data.deleverPending,
      deploying: data.deploying,
      exchangeRate: data.exchangeRate,
      maxLtv: data.maxLtv,
      targetLtv: data.targetLtv,
      mainCollUsd: data.mainCollUsd,
      mainDebtUsd: data.mainDebtUsd,
      protocolReserveHollar: data.protocolReserveHollar,
      pendingDeployment: data.pendingDeployment,
    }

    const terms = {
      borrowRate: statsQuery?.isError ? null : subLoop?.borrowRate,
      protocolFeeBps: data?.protocolFeeBps,
      mainDiscountBps: data?.mainDiscountBps,
      loopDiscountBps: subLoop?.loopDiscountBps,
    }
    const targetApy = toApy(
      computeVaultApr({
        ...terms,
        targetLtv: stats?.targetLtv,
        leverage: targetLoopLeverage(subLoop?.targetHf, subLoop?.primeLtBps),
        primeSupplyApy,
      }),
    )
    const accrualPaused = stats?.deficitStop === true
    const position =
      !positions.isError && stats?.launched && stats.deficitStop === false
        ? positions.data?.[vault.vaultAddress]
        : null
    const runRateApy = toApy(
      positionApr(position, terms, primeSupplyApr(primeSupplyApy)),
    )
    const aprWithWeeklyPrime = history.isError
      ? null
      : positionApr(position, terms, history.data)
    const deployed = borrowDeployedFraction({
      mainCollUsd: stats?.mainCollUsd,
      mainDebtUsd: stats?.mainDebtUsd,
      targetLtv: stats?.targetLtv,
    })
    return {
      vault,
      asset: getAssetWithFallback(vault.assetId),
      displayAsset: getDisplayAsset(vault),
      baseRate: getRate(vault),
      stats,
      targetApy,
      runRateApy,
      aprWithWeeklyPrime,
      deployedFraction: deployed,
      accrualPaused,
      price,
      tvlUsd: (stats?.tvl ?? 0) * price,
    }
  })

  const apys = vaults.flatMap(({ runRateApy }) =>
    runRateApy === null ? [] : [runRateApy],
  )

  return {
    vaults,
    subLoop,
    upToApy: apys.length ? Math.max(...apys) : null,
    totalTvlUsd: vaults.reduce((sum, { tvlUsd }) => sum + tvlUsd, 0),
    isLoading:
      statsQueries.some((q) => q.isLoading) ||
      loop.isLoading ||
      isApyLoading ||
      isPriceLoading ||
      isRateLoading,
  }
}
