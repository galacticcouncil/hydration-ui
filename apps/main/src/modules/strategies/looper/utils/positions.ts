import { sortBy, sumBy, values } from "remeda"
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
  type CostStep,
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
import {
  getLooperPositionStatus,
  type LooperPositionStatus,
} from "@/modules/strategies/looper/utils/status"
import {
  sumPnl,
  toPnlSum,
  type TotalPnl,
  toTotalPnl,
} from "@/modules/strategies/looper/utils/totalPnl"
import {
  getLiquidationAlert,
  getLiquidationPrice,
  getPriceChange,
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
  isLoading?: boolean
}

type PrincipalHistory = { data?: PrincipalStep[]; isPending: boolean }

type LooperPositionsInput = {
  positions: LooperPosition[]
  markets: LooperPairMarket[]
  display: (assetId: string) => AssetDisplay
  principalHistories: ReadonlyMap<Hex, PrincipalHistory>
  // in the collateral
  closeValues: ReadonlyMap<Hex, number>
  closedPositions: ClosedLooperPosition[]
  closes: ReadonlyMap<Hex, PrincipalHistory>
  rewards: ReadonlyMap<Hex, { prime?: { status?: PositionRewardsStatus } }>
  program: PrimeProgram | null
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

// Aave doesn't count what an unwind step received until the next one repays with it, so
// its health factor drops for a block. A paused unwind repays nothing until resumed.
const getHealthFactor = (
  { healthFactor, debt, debtAssetBalance }: LooperPosition,
  status: LooperPositionStatus,
) => {
  const hf = toHealthFactor(healthFactor)
  if (status !== "withdrawing" && status !== "closing") return hf
  if (debtAssetBalance >= debt) return Infinity
  return (hf * Number(debt)) / Number(debt - debtAssetBalance)
}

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

/** A short is sized perps-style, in the asset it owes; other loops in the collateral. */
export const getShownSize = (pair: LooperPair, input: SizeInput) => {
  const { nav, leverage, collateral, debt, collateralPriceUsd, debtPriceUsd } =
    input
  if (getTradeSide(pair) === "short") {
    const amount =
      collateralPriceUsd > 0 && debtPriceUsd > 0
        ? ((nav * leverage - nav) * collateralPriceUsd) / debtPriceUsd
        : null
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

export type AssetPnl = {
  amount: number
  symbol: string
  usd: number
  isApprox: boolean
}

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
  const status = getLooperPositionStatus(position, now)
  const healthFactor = getHealthFactor(position, status)
  const tradedPriceUsd = side === "short" ? debtPriceUsd : collateralPriceUsd
  const liquidationPrice =
    side && tradedPriceUsd > 0 && healthFactor > 0 && isFinite(healthFactor)
      ? getLiquidationPrice(side, tradedPriceUsd, healthFactor)
      : null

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

  // against a stablecoin it would repeat the PnL
  const isVsHoldingShown =
    kind === "yield" && !isStablecoin(getDebtSide(market), USD_PEGGED)
  const getVsHolding = (): AssetPnl | null => {
    if (!isVsHoldingShown) return null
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
    debtAmount: Number(formatUnits(position.debt, debt.decimals)),
    shownSize: getShownSize(pair, sizeInput),
    pnl: pnl && flattenDustPnl(pnl),
    isPnlLoading: isLoading,
    vsHolding: getVsHolding(),
    isVsHoldingLoading: isVsHoldingShown && isLoading,
    // USD
    realized,
    deposited,
    rewards: earned.rewards,
    claimed: toPnlSum(earned.claimedUsd, { isLoading: earned.isLoading }),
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
    isApyLoading: !!market.isLoading,
    healthFactor,
    tradedPriceUsd,
    // USD
    liquidationPrice,
    liquidationAlert:
      liquidationPrice === null
        ? null
        : getLiquidationAlert(
            getPriceChange(tradedPriceUsd, liquidationPrice),
            healthFactor,
          ),
    canDeposit: isSettled && position.ladder === Ladder.None,
    // a paused rung still in flight must be resumed first
    canExit: isSettled && position.pendingKind === 0,
  }
}

export type LooperPositionRow = ReturnType<typeof getPositionRow>

const getPaid = (
  steps: PrincipalStep[],
  costStep: CostStep,
  { collateral, debt }: Record<"collateral" | "debt", AssetDisplay>,
) => {
  const usd = toWithdrawn(costStep, collateral.decimals)
  if (usd === null) return null
  const payouts = steps.map(({ payout, debtPrice }) => {
    const amount = Number(formatUnits(payout?.debt ?? 0n, debt.decimals))
    return {
      amount,
      usd: amount * Number(formatUnits(debtPrice, ORACLE_DECIMALS)),
    }
  })
  const debtUsd = sumBy(payouts, (payout) => payout.usd)
  return {
    collateral: {
      amount: Number(formatUnits(costStep.returned, collateral.decimals)),
      usd: usd - debtUsd,
    },
    debt: { amount: sumBy(payouts, ({ amount }) => amount), usd: debtUsd },
    usd,
  }
}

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
    const paid = getPaid(steps, costStep, { collateral, debt })
    const deposited = toDeposited(costStep, collateral.decimals)
    if (paid === null || deposited.usd === null) return null
    return {
      deposited: { ...deposited, usd: deposited.usd },
      paid,
      pnl: flattenDustPnl(getUsdPnl(paid.usd, deposited.usd)),
    }
  }

  const result = getResult()
  const isLoading = !!close?.isPending
  const earned = getEarnedPrime(address, program)

  return {
    position,
    side: getTradeSide(pair),
    shownLeverage: getShownLeverage(
      pair,
      Number(formatUnits(position.targetLeverage, WAD_DECIMALS)),
    ),
    collateral,
    debt,
    steps,
    // ms
    closedAt: lastStep ? lastStep.time * 1000 : null,
    result,
    isLoading,
    rewards: earned.rewards,
    claimed: toPnlSum(earned.claimedUsd, { isLoading: earned.isLoading }),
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

/** An open position that has paid out: the result is of what was withdrawn alone. */
const getPartlyClosedRow = (
  openRow: LooperPositionRow,
  steps: PrincipalStep[],
) => {
  const lastExit = steps.findLast(
    ({ principal }, i) => principal < (steps[i - 1]?.principal ?? 0n),
  )
  if (!lastExit) return null

  const { position, side, shownLeverage, collateral, debt, realized } = openRow
  const costStep = toCostSteps(steps, "usd", {
    collateral: collateral.decimals,
    debt: debt.decimals,
  }).at(-1)
  const paid =
    realized && costStep && getPaid(steps, costStep, { collateral, debt })

  return {
    openRow,
    position,
    side,
    shownLeverage,
    collateral,
    debt,
    // ms
    closedAt: lastExit.time * 1000,
    result: paid ? { deposited: { usd: realized.cost }, paid } : null,
    isLoading: false,
    total: {
      ...openRow.total.parts.realized,
      percent: realized
        ? flattenDustPnl(getUsdPnl(realized.withdrawn, realized.cost)).percent
        : 0,
    },
  }
}

export type PartlyClosedLooperPositionRow = NonNullable<
  ReturnType<typeof getPartlyClosedRow>
>

export type LooperExitRow =
  | ClosedLooperPositionRow
  | PartlyClosedLooperPositionRow

const sortExits = <T extends LooperExitRow>(rows: T[]) =>
  sortBy(
    rows,
    [({ closedAt }) => closedAt ?? 0, "desc"],
    [({ position }) => position.id, "desc"],
  )

export const getPayouts = ({
  result,
  collateral,
  debt,
}: Pick<LooperExitRow, "result" | "collateral" | "debt">) =>
  result
    ? [
        {
          ...result.paid.collateral,
          symbol: collateral.symbol,
          logoId: collateral.logoId,
        },
        { ...result.paid.debt, symbol: debt.symbol, logoId: debt.logoId },
      ].filter(({ amount }) => amount > 0)
    : []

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

  const closed = sortExits(
    input.closedPositions.map((position) =>
      getClosedPositionRow(position, input),
    ),
  )
  const partlyClosed = rows.flatMap((row) => {
    const steps = input.principalHistories.get(row.position.address)?.data
    return getPartlyClosedRow(row, steps ?? []) ?? []
  })

  const unrealizedPnl = sumPnl([
    ...rows.map(({ total }) => total.parts.pnl),
    ...(input.unread ? [toPnlSum(null, input.unread)] : []),
  ])
  const realizedParts = {
    closed: sumPnl(closed.map(({ total }) => total.parts.realized)),
    withdrawals: sumPnl(rows.map(({ total }) => total.parts.realized)),
    rewards: sumPnl([...rows, ...closed].map(({ claimed }) => claimed)),
  }
  const realizedPnl = {
    ...sumPnl([
      ...values(realizedParts),
      ...(input.unread ? [toPnlSum(null, input.unread)] : []),
    ]),
    parts: realizedParts,
  }
  // of the deposits still in the positions, as each position's PnL is
  const costUsd = sumBy(
    rows,
    ({ closeValue, nav, collateralPriceUsd, pnl }) =>
      (closeValue ?? nav) * collateralPriceUsd - (pnl?.usd ?? 0),
  )

  return {
    sections,
    closed,
    exits: sortExits<LooperExitRow>([...closed, ...partlyClosed]),
    summary: {
      netValueUsd: sumBy(sections, ({ netValueUsd }) => netValueUsd),
      exposureUsd: sumBy(
        rows,
        ({ navUsd, shownLeverage }) => (navUsd ?? 0) * shownLeverage,
      ),
      lowestHealthFactor: rows.length
        ? Math.min(...rows.map(({ healthFactor }) => healthFactor))
        : null,
      unrealizedPnl,
      unrealizedPnlPercent:
        unrealizedPnl.usd === null
          ? null
          : pnlPercent(unrealizedPnl.usd, costUsd),
      realizedPnl,
    },
  }
}

export type LooperPositionsSummaryFigures = ReturnType<
  typeof getLooperPositionSections
>["summary"]
