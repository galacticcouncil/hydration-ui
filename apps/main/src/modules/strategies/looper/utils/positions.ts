import { sortBy, sumBy } from "remeda"
import { formatUnits, type Hex } from "viem"

import { type PositionRewardsStatus } from "@/api/rewardsDistributor.utils"
import { type AssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { Ladder } from "@/modules/strategies/looper/config/abi"
import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import {
  type LooperPair,
  USD_PEGGED,
} from "@/modules/strategies/looper/config/pairs"
import {
  type ClosedLooperPosition,
  type LooperPosition,
} from "@/modules/strategies/looper/hooks/useLooperPositions"
import { type PrincipalStep } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import { getPositionSupplyApy } from "@/modules/strategies/looper/utils/apy"
import {
  getLoopKind,
  isStablecoin,
  LOOP_KINDS,
  type LoopKind,
} from "@/modules/strategies/looper/utils/loops"
import {
  flattenDustPnl,
  getUsdPnl,
  pnlPercent,
} from "@/modules/strategies/looper/utils/pnl"
import {
  type CostUnit,
  hasUnreadClose,
  ORACLE_DECIMALS,
  toCost,
  toCostSteps,
  toDeposited,
  toRealized,
  toWithdrawn,
} from "@/modules/strategies/looper/utils/pnlHistory"
import { getNetApy } from "@/modules/strategies/looper/utils/projection"
import {
  getEarnedPrime,
  type PrimeProgram,
} from "@/modules/strategies/looper/utils/rewards"
import { getLooperPositionStatus } from "@/modules/strategies/looper/utils/status"
import {
  sumTotals,
  toPnlSum,
  type TotalPnl,
  toTotalPnl,
  toUnknownTotal,
} from "@/modules/strategies/looper/utils/totalPnl"
import {
  getShownLeverage,
  getTradeSide,
} from "@/modules/strategies/looper/utils/trade"

type MarketReserve = { priceInUsd: string; eModeCategoryId: number }

export type LooperPairMarket = {
  pair: LooperPair
  data: {
    supplyApy: number | null
    supplyApyWithoutProgram: number | null
    borrowApy: number | null
  } | null
  collateralReserve?: MarketReserve
  debtReserve?: MarketReserve
}

type PrincipalHistory = { data?: PrincipalStep[]; isPending: boolean }

type LooperPositionsInput = {
  positions: LooperPosition[]
  markets: LooperPairMarket[]
  display: (assetId: string) => AssetDisplay
  // each position's creation and every change of its principal since
  principalHistories: ReadonlyMap<Hex, PrincipalHistory>
  // collateral; what closing now would pay, missing while its quote loads or fails
  closeValues: ReadonlyMap<Hex, number>
  closedPositions: ClosedLooperPosition[]
  // each closed position's principal changes, with what its close paid
  closes: ReadonlyMap<Hex, PrincipalHistory>
  rewards: ReadonlyMap<Hex, { prime?: { status?: PositionRewardsStatus } }>
  // null where no rewards programme is set up
  program: PrimeProgram | null
  // when a position is in neither list, as it hasn't been read
  unread: { isLoading: boolean } | null
  // ms
  now: number
}

const getDebtSide = ({ pair, debtReserve }: LooperPairMarket) => ({
  assetId: pair.debtAssetId,
  eMode: debtReserve?.eModeCategoryId ?? 0,
})

const getMarketKind = (market: LooperPairMarket) =>
  getLoopKind(
    {
      assetId: market.pair.collateralAssetId,
      eMode: market.collateralReserve?.eModeCategoryId ?? 0,
    },
    getDebtSide(market),
    USD_PEGGED,
  )

// Aave reports uint256.max when there is no debt
const toHealthFactor = (wad: bigint) =>
  wad >= 2n ** 255n ? Infinity : Number(formatUnits(wad, WAD_DECIMALS))

const toPriceUsd = (reserve: MarketReserve | undefined) =>
  Number(reserve?.priceInUsd ?? 0)

type SizeInput = {
  /** in the collateral */
  nav: number
  /** the contract's loop leverage */
  leverage: number
  collateral: Pick<AssetDisplay, "symbol">
  debt: Pick<AssetDisplay, "symbol">
  collateralPriceUsd: number
  debtPriceUsd: number
}

/** What the position owes, in the debt asset. */
const getDebtAmount = ({
  nav,
  leverage,
  collateralPriceUsd,
  debtPriceUsd,
}: SizeInput) =>
  collateralPriceUsd > 0 && debtPriceUsd > 0
    ? ((nav * leverage - nav) * collateralPriceUsd) / debtPriceUsd
    : null

/**
 * A short is sized perps-style, as the shorted asset it owes (margin × shown
 * leverage); any other loop as the collateral it holds.
 */
export const getShownSize = (pair: LooperPair, input: SizeInput) => {
  const { nav, leverage, collateral, debt, collateralPriceUsd, debtPriceUsd } =
    input
  if (getTradeSide(pair) === "short") {
    const amount = getDebtAmount(input)
    return {
      amount,
      usd: amount === null ? null : amount * debtPriceUsd,
      symbol: debt.symbol,
    }
  }
  const size = nav * leverage
  return {
    amount: size,
    usd: collateralPriceUsd > 0 ? size * collateralPriceUsd : null,
    symbol: collateral.symbol,
  }
}

export type LooperPnl = { usd: number; percent: number; isApprox: boolean }

/** A result in an asset, with its USD value next to it. */
export type AssetPnl = {
  amount: number
  symbol: string
  usd: number
  isApprox: boolean
}

/** The total with its percentage over everything deposited. */
const toPositionTotal = (
  parts: TotalPnl["parts"],
  depositedUsd: number | null | undefined,
) => {
  const total = toTotalPnl(parts)
  return { ...total, percent: pnlPercent(total.usd ?? 0, depositedUsd ?? 0) }
}

const getPositionRow = (
  position: LooperPosition,
  market: LooperPairMarket,
  {
    display,
    principalHistories,
    closeValues,
    rewards,
    program,
    now,
  }: LooperPositionsInput,
) => {
  const { pair } = position
  const collateral = display(pair.collateralAssetId)
  const debt = display(pair.debtAssetId)
  const collateralPriceUsd = toPriceUsd(market.collateralReserve)
  const debtPriceUsd = toPriceUsd(market.debtReserve)
  const side = getTradeSide(pair)
  const kind = getMarketKind(market)

  const toCollateral = (value: bigint) =>
    Number(formatUnits(value, collateral.decimals))
  const toUsd = (value: number, priceUsd: number) =>
    priceUsd > 0 ? value * priceUsd : null

  const leverage = Number(formatUnits(position.leverage, WAD_DECIMALS))
  const nav = toCollateral(position.nav)
  const navUsd = toUsd(nav, collateralPriceUsd)
  const size = nav * leverage
  const sizeInput = {
    nav,
    leverage,
    collateral,
    debt,
    collateralPriceUsd,
    debtPriceUsd,
  }

  const history = principalHistories.get(position.address)
  const getCostStep = (unit: CostUnit) =>
    history?.data &&
    toCostSteps(history.data, unit, {
      collateral: collateral.decimals,
      debt: debt.decimals,
    }).at(-1)
  const costStep = getCostStep("usd")
  // without a quote, PnL stays at the oracle, before the exit cost
  const closeValue = closeValues.get(position.address) ?? null
  const isApprox = closeValue === null
  const getPnl = (): LooperPnl | null => {
    const valueUsd = toUsd(closeValue ?? nav, collateralPriceUsd)
    if (!costStep || valueUsd === null) return null
    const costUsd = toCost(costStep, collateral.decimals)
    if (costUsd === null) return null
    return { ...getUsdPnl(valueUsd, costUsd), isApprox }
  }

  const pnl = getPnl()

  // what looping earned beyond keeping the debt asset; against a stablecoin it
  // would repeat the PnL
  const getVsHolding = (): AssetPnl | null => {
    if (kind !== "yield" || isStablecoin(getDebtSide(market), USD_PEGGED))
      return null
    const debtCostStep = getCostStep("debt")
    if (!debtCostStep || !(collateralPriceUsd > 0 && debtPriceUsd > 0))
      return null
    const cost = toCost(debtCostStep, collateral.decimals)
    if (cost === null) return null
    const value = ((closeValue ?? nav) * collateralPriceUsd) / debtPriceUsd
    const amount = value - cost
    return {
      amount,
      symbol: debt.symbol,
      usd: amount * debtPriceUsd,
      isApprox,
    }
  }

  const getRealized = () => {
    if (!costStep || hasUnreadClose(history?.data ?? [])) return null
    const pnl = toRealized(costStep, collateral.decimals)
    const withdrawn = toWithdrawn(costStep, collateral.decimals)
    if (pnl === null || withdrawn === null) return null
    return { pnl, withdrawn, cost: withdrawn - pnl }
  }
  const realized = getRealized()
  const deposited = costStep ? toDeposited(costStep, collateral.decimals) : null
  const isLoading = !!history?.isPending
  const earned = getEarnedPrime(position.address, program)

  const supplyApy = market.data
    ? getPositionSupplyApy(
        market.data,
        rewards.get(position.address)?.prime?.status,
      )
    : null
  const borrowApy = market.data?.borrowApy ?? null

  const status = getLooperPositionStatus(position, now)
  const isSettled = status === "active" || status === "paused"

  return {
    position,
    pair,
    side,
    kind,
    collateral,
    debt,
    collateralPriceUsd,
    debtPriceUsd,
    status,
    leverage,
    shownLeverage: getShownLeverage(pair, leverage),
    nav,
    navUsd,
    size,
    closeValue,
    debtAmount: getDebtAmount(sizeInput),
    shownSize: getShownSize(pair, sizeInput),
    pnl: pnl && flattenDustPnl(pnl),
    isPnlLoading: isLoading,
    vsHolding: getVsHolding(),
    // USD: what withdrawals and an earlier close paid, the cost they removed and
    // the difference
    realized,
    deposited,
    rewards: earned.rewards,
    total: toPositionTotal(
      {
        pnl: toPnlSum(pnl && pnl.usd, { isApprox, isLoading }),
        realized: toPnlSum(realized && realized.pnl, { isLoading }),
        rewards: toPnlSum(earned.rewards && earned.rewards.usd, {
          isLoading: earned.isLoading,
        }),
      },
      deposited?.usd,
    ),
    supplyApy,
    borrowApy,
    netApy:
      supplyApy !== null && borrowApy !== null
        ? getNetApy(leverage, supplyApy, borrowApy)
        : null,
    healthFactor: toHealthFactor(position.healthFactor),
    canDeposit: isSettled && position.ladder === Ladder.None,
    // a paused rung still in flight must be resumed first
    canExit: isSettled && position.pendingKind === 0,
  }
}

export type LooperPositionRow = ReturnType<typeof getPositionRow>

const getClosedPositionRow = (
  position: ClosedLooperPosition,
  {
    display,
    closes,
    program,
  }: Pick<LooperPositionsInput, "display" | "closes" | "program">,
) => {
  const { pair, address } = position
  const collateral = display(pair.collateralAssetId)
  const debt = display(pair.debtAssetId)
  const close = closes.get(address)
  const steps = close?.data ?? []
  const lastStep = steps.at(-1)

  const getResult = () => {
    const costStep = toCostSteps(steps, "usd", {
      collateral: collateral.decimals,
      debt: debt.decimals,
    }).at(-1)
    if (!costStep) return null
    const payouts = steps.map(({ payout, debtPrice }) => {
      const amount = Number(formatUnits(payout?.debt ?? 0n, debt.decimals))
      return {
        amount,
        usd: amount * Number(formatUnits(debtPrice, ORACLE_DECIMALS)),
      }
    })
    const paidUsd = toWithdrawn(costStep, collateral.decimals)
    const deposited = toDeposited(costStep, collateral.decimals)
    if (paidUsd === null || deposited.usd === null) return null
    const debtUsd = sumBy(payouts, ({ usd }) => usd)
    return {
      deposited: { ...deposited, usd: deposited.usd },
      paid: {
        collateral: {
          amount: Number(formatUnits(costStep.returned, collateral.decimals)),
          usd: paidUsd - debtUsd,
        },
        debt: { amount: sumBy(payouts, ({ amount }) => amount), usd: debtUsd },
        usd: paidUsd,
      },
      pnl: flattenDustPnl(getUsdPnl(paidUsd, deposited.usd)),
    }
  }

  const result = getResult()
  const isLoading = !!close?.isPending
  const earned = getEarnedPrime(address, program)

  return {
    position,
    side: getTradeSide(pair),
    collateral,
    debt,
    // ms
    closedAt: lastStep ? lastStep.time * 1000 : null,
    // before rewards; null while it loads and when it couldn't be read
    result,
    isLoading,
    rewards: earned.rewards,
    total: toPositionTotal(
      {
        pnl: toPnlSum(0),
        realized: toPnlSum(result && result.pnl.usd, { isLoading }),
        rewards: toPnlSum(earned.rewards && earned.rewards.usd, {
          isLoading: earned.isLoading,
        }),
      },
      result?.deposited.usd,
    ),
  }
}

export type ClosedLooperPositionRow = ReturnType<typeof getClosedPositionRow>

export type LooperPositionSection = {
  kind: LoopKind
  rows: LooperPositionRow[]
  netValueUsd: number
}

export const getLooperPositionSections = (input: LooperPositionsInput) => {
  const rows = input.markets.flatMap((market) =>
    input.positions
      .filter(({ pair }) => pair.slug === market.pair.slug)
      .reverse()
      .map((position) => getPositionRow(position, market, input)),
  )

  const sections = LOOP_KINDS.map((kind): LooperPositionSection => {
    const kindRows = rows.filter((row) => row.kind === kind)
    return {
      kind,
      rows: kindRows,
      netValueUsd: sumBy(kindRows, ({ navUsd }) => navUsd ?? 0),
    }
  }).filter((section) => section.rows.length > 0)

  // newest first; those without a date yet, last opened first, at the end
  const closed = sortBy(
    input.closedPositions.map((position) =>
      getClosedPositionRow(position, input),
    ),
    [({ closedAt }) => closedAt ?? 0, "desc"],
    [({ position }) => position.id, "desc"],
  )

  return {
    sections,
    closed,
    summary: {
      netValueUsd: sumBy(sections, ({ netValueUsd }) => netValueUsd),
      exposureUsd: sumBy(
        rows,
        ({ navUsd, shownLeverage }) => (navUsd ?? 0) * shownLeverage,
      ),
      lowestHealthFactor: rows.length
        ? Math.min(...rows.map(({ healthFactor }) => healthFactor))
        : null,
      totalPnl: sumTotals([
        ...[...rows, ...closed].map(({ total }) => total),
        // which of the parts it belongs to isn't known either
        ...(input.unread ? [toUnknownTotal(input.unread)] : []),
      ]),
    },
  }
}

export type LooperPositionsSummaryFigures = ReturnType<
  typeof getLooperPositionSections
>["summary"]
