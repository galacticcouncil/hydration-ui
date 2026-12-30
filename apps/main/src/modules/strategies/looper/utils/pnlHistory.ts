import {
  millisecondsInDay,
  millisecondsInHour,
  millisecondsInWeek,
} from "date-fns/constants"
import { pipe, sortBy, uniqueBy } from "remeda"
import { formatUnits } from "viem"

import {
  type PnlHistoryPoint,
  type PrincipalStep,
} from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import {
  flattenDustPnl,
  getUsdPnl,
  pnlPercent,
} from "@/modules/strategies/looper/utils/pnl"
import {
  type AssetPnl,
  type LooperPnl,
  type LooperPositionRow,
} from "@/modules/strategies/looper/utils/positions"

export const PNL_RANGE_MS = {
  day: millisecondsInDay,
  week: millisecondsInWeek,
  month: 30 * millisecondsInDay,
} as const
export type PnlRange = keyof typeof PNL_RANGE_MS

// the Aave oracle's USD prices
export const ORACLE_DECIMALS = 8

export type CostUnit = "usd" | "debt"

/** Collateral base units times the price at ORACLE_DECIMALS, in the cost unit. */
export type CostStep = {
  block: bigint
  cost: bigint | null
  realized: bigint | null
  withdrawn: bigint | null
  depositedCost: bigint | null
  // collateral base units
  deposited: bigint
  returned: bigint
}

const ORACLE_ONE = 10n ** BigInt(ORACLE_DECIMALS)

// the oracle answers 0 for a price it doesn't have
const toStepPrice = (
  { price, debtPrice }: Pick<PnlHistoryPoint, "price" | "debtPrice">,
  unit: CostUnit,
) => {
  if (price === 0n) return null
  if (unit === "usd") return price
  return debtPrice === 0n ? null : (price * ORACLE_ONE) / debtPrice
}

const toStepDebtPrice = (
  { debtPrice }: Pick<PnlHistoryPoint, "debtPrice">,
  unit: CostUnit,
) => {
  if (unit === "debt") return ORACLE_ONE
  return debtPrice === 0n ? null : debtPrice
}

const toWorth = (amount: bigint, price: bigint | null) =>
  amount === 0n ? 0n : price && amount * price

const add = (...values: (bigint | null)[]) =>
  values.reduce(
    (sum, value) => (sum === null || value === null ? null : sum + value),
    0n,
  )

type StepDecimals = { collateral: number; debt: number }

/**
 * A withdrawal scales `principal` by (equity - payout) / equity and leaves a nav of
 * equity - payout, which tells the payout. A close leaves no nav to tell it.
 */
export const toCostSteps = (
  changes: Pick<
    PrincipalStep,
    "block" | "nav" | "principal" | "price" | "debtPrice" | "payout" | "topUp"
  >[],
  unit: CostUnit = "usd",
  // only a payout in the debt asset needs them
  decimals: StepDecimals = { collateral: 0, debt: 0 },
): CostStep[] => {
  let held = 0n
  let cost: bigint | null = 0n
  let realized: bigint | null = 0n
  let withdrawn: bigint | null = 0n
  let depositedCost: bigint | null = 0n
  let deposited = 0n
  let returned = 0n
  return changes.map((change) => {
    const { block, nav, principal } = change
    const price = toStepPrice(change, unit)
    if (principal >= held) {
      const added = principal - held + (change.topUp ?? 0n)
      const worth = toWorth(added, price)
      cost = add(cost, worth)
      depositedCost = add(depositedCost, worth)
      deposited += added
    } else {
      const kept: bigint | null =
        principal === 0n ? 0n : cost && (cost * principal) / held
      const payout =
        principal > 0n
          ? { collateral: (nav * (held - principal)) / principal, debt: 0n }
          : change.payout
      if (payout) {
        const debtWorth = toWorth(
          payout.debt * 10n ** BigInt(decimals.collateral),
          toStepDebtPrice(change, unit),
        )
        const worth = add(
          toWorth(payout.collateral, price),
          debtWorth && debtWorth / 10n ** BigInt(decimals.debt),
        )
        withdrawn = add(withdrawn, worth)
        returned += payout.collateral
        realized = add(realized, worth, kept, cost && -cost)
      }
      cost = kept
    }
    held = principal
    return {
      block,
      cost,
      realized,
      withdrawn,
      depositedCost,
      deposited,
      returned,
    }
  })
}

export const hasUnreadClose = (
  steps: Pick<PrincipalStep, "principal" | "payout">[],
) => steps.some(({ principal, payout }) => principal === 0n && !payout)

const fromStep = (value: bigint | null, decimals: number) =>
  value === null ? null : Number(formatUnits(value, decimals + ORACLE_DECIMALS))

/** In the cost unit's own units. */
export const toCost = (
  step: CostStep | undefined,
  decimals: number,
): number | null => fromStep(step ? step.cost : 0n, decimals)

/** In the cost unit's own units. */
export const toRealized = (
  step: CostStep | undefined,
  decimals: number,
): number | null => fromStep(step ? step.realized : 0n, decimals)

/** In the cost unit's own units. */
export const toWithdrawn = (
  step: CostStep | undefined,
  decimals: number,
): number | null => fromStep(step ? step.withdrawn : 0n, decimals)

/** `usd` is at each deposit's price. */
export const toDeposited = (step: CostStep, decimals: number) => ({
  amount: Number(formatUnits(step.deposited, decimals)),
  usd: fromStep(step.depositedCost, decimals),
})

/** `usd` is at the price of the change's own block. */
export type CostChange = {
  // ms
  time: number
  kind: "deposit" | "withdrawal"
  amount: number
  usd: number
}

export type PnlChartPoint = {
  // ms
  time: number
  usd: number
  percent: number
  nav: number
  navUsd: number
  principal: number
  principalUsd: number
  isLive: boolean
  change?: CostChange
}

const toCostChange = (
  costs: CostStep[],
  { block, time }: Pick<PnlHistoryPoint, "block" | "time">,
  decimals: number,
  priceUsd: number,
): CostChange | undefined => {
  const index = costs.findIndex((step) => step.block === block)
  const step = costs[index]
  const previous = costs[index - 1]
  if (!step || !previous?.deposited) return undefined

  const added = step.deposited - previous.deposited
  const raw = added || step.returned - previous.returned
  if (!raw) return undefined

  const amount = Number(formatUnits(raw, decimals))
  return {
    time: time * 1000,
    kind: added ? "deposit" : "withdrawal",
    amount,
    usd: amount * priceUsd,
  }
}

type SeriesInput = {
  points: PnlHistoryPoint[]
  changes?: PnlHistoryPoint[]
  // in the series' own unit
  costs: CostStep[]
  decimals: number
  // ms
  now: number
}

type LiveState = { nav: bigint; principal: bigint; priceUsd: number }

type SeriesValues = {
  // in the collateral
  nav: number
  principal: number
  // in the cost unit
  value: number
  cost: number
}

/**
 * No quote exists for a past exit, so every point is at the oracle, before the exit
 * cost. One without a price is left out: it would show a total loss.
 */
const toSeries = <T extends object>(
  { points, changes = [], costs, decimals, now }: SeriesInput,
  unit: CostUnit,
  // `price` is in the cost unit
  live: { nav: bigint; principal: bigint; price: number },
  toFigures: (values: SeriesValues) => T,
) => {
  const toPoint = (
    time: number,
    { nav, principal }: Pick<PnlHistoryPoint, "nav" | "principal">,
    price: number,
    step: CostStep | undefined,
    isLive: boolean,
    change?: CostChange,
  ) => {
    const cost = toCost(step, decimals)
    if (cost === null) return []
    const navAmount = Number(formatUnits(nav, decimals))
    return [
      {
        time,
        ...toFigures({
          nav: navAmount,
          principal: Number(formatUnits(principal, decimals)),
          value: navAmount * price,
          cost,
        }),
        isLive,
        ...(change && { change }),
      },
    ]
  }

  const past = pipe(
    [...points, ...changes],
    uniqueBy(({ block }) => block),
    sortBy(({ block }) => block),
  ).flatMap((point) => {
    const price = toStepPrice(point, unit)
    if (price === null) return []
    return toPoint(
      point.time * 1000,
      point,
      Number(formatUnits(price, ORACLE_DECIMALS)),
      costs.findLast(({ block }) => block <= point.block),
      false,
      toCostChange(
        costs,
        point,
        decimals,
        Number(formatUnits(point.price, ORACLE_DECIMALS)),
      ),
    )
  })
  if (!(live.price > 0)) return past

  return [...past, ...toPoint(now, live, live.price, costs.at(-1), true)]
}

/** `costs` are in USD. */
export const toPnlChartSeries = ({
  live,
  ...input
}: SeriesInput & { live: LiveState }): PnlChartPoint[] =>
  toSeries(
    input,
    "usd",
    { ...live, price: live.priceUsd },
    ({ nav, principal, value, cost }) => ({
      ...getUsdPnl(value, cost),
      nav,
      navUsd: value,
      principal,
      principalUsd: cost,
    }),
  )

/** `costs` are in USD. */
export const toClosedPnlChartSeries = (
  input: Omit<SeriesInput, "now" | "changes"> & { changes: PnlHistoryPoint[] },
): PnlChartPoint[] => {
  const { changes, costs, decimals } = input
  const series = toPnlChartSeries({
    ...input,
    now: 0,
    live: { nav: 0n, principal: 0n, priceUsd: 0 },
  })
  return series.flatMap((point) => {
    if (point.principal > 0) return [point]
    const index = changes.findIndex(
      ({ time, principal }) => principal === 0n && time * 1000 === point.time,
    )
    const change = changes[index]
    const before = changes[index - 1]
    if (!change || !before) return []

    const cost = toCost(costs[index - 1], decimals)
    const paid = toWithdrawn(costs[index], decimals)
    const paidBefore = toWithdrawn(costs[index - 1], decimals)
    if (cost === null || paid === null || paidBefore === null) return []
    const navUsd = paid - paidBefore
    return [
      {
        ...point,
        ...getUsdPnl(navUsd, cost),
        nav: navUsd / Number(formatUnits(change.price, ORACLE_DECIMALS)),
        navUsd,
        principal: Number(formatUnits(before.principal, decimals)),
        principalUsd: cost,
      },
    ]
  })
}

/** Amounts are in the debt asset, but for `nav` and `principal`. */
export type VsHoldingChartPoint = {
  // ms
  time: number
  amount: number
  percent: number
  // in the collateral
  nav: number
  principal: number
  netValue: number
  costBasis: number
  isLive: boolean
  change?: CostChange
}

/** `costs` are in the debt asset. */
export const toVsHoldingChartSeries = ({
  live,
  ...input
}: SeriesInput & {
  live: LiveState & { debtPriceUsd: number }
}): VsHoldingChartPoint[] =>
  toSeries(
    input,
    "debt",
    {
      ...live,
      price: live.debtPriceUsd > 0 ? live.priceUsd / live.debtPriceUsd : 0,
    },
    ({ nav, principal, value, cost }) => ({
      amount: value - cost,
      percent: pnlPercent(value - cost, cost),
      nav,
      principal,
      netValue: value,
      costBasis: cost,
    }),
  )

type PnlFigure = { amount: number; usd: number }

export type PnlFigures = {
  isPast: boolean
  pnl: LooperPnl | null
  netValue: PnlFigure | null
  costBasis: PnlFigure | null
}

type PnlFiguresInput = {
  row: Pick<LooperPositionRow, "pnl" | "nav" | "navUsd">
  // in the collateral
  principal: number
  costUsd: number | null
  focused?: PnlChartPoint
}

export const getPnlFigures = ({
  row,
  principal,
  costUsd,
  focused,
}: PnlFiguresInput): PnlFigures => {
  if (focused && !focused.isLive)
    return {
      isPast: true,
      pnl: flattenDustPnl({
        usd: focused.usd,
        percent: focused.percent,
        isApprox: false,
      }),
      netValue: { amount: focused.nav, usd: focused.navUsd },
      costBasis: { amount: focused.principal, usd: focused.principalUsd },
    }

  const { pnl, nav, navUsd } = row
  return {
    isPast: false,
    pnl,
    netValue: navUsd === null ? null : { amount: nav, usd: navUsd },
    costBasis: costUsd === null ? null : { amount: principal, usd: costUsd },
  }
}

// in the debt asset; `amount` is in the collateral
type VsHoldingFigure = { amount: number; value: number }

export type VsHoldingFigures = {
  isPast: boolean
  vsHolding: (AssetPnl & { percent: number }) | null
  netValue: VsHoldingFigure | null
  costBasis: VsHoldingFigure | null
  exit: number | null
}

type VsHoldingFiguresInput = {
  row: Pick<
    LooperPositionRow,
    "vsHolding" | "nav" | "closeValue" | "collateralPriceUsd" | "debtPriceUsd"
  > & { debt: Pick<LooperPositionRow["debt"], "symbol"> }
  // in the collateral
  principal: number
  // in the debt asset
  cost: number | null
  focused?: VsHoldingChartPoint
}

export const getVsHoldingFigures = ({
  row,
  principal,
  cost,
  focused,
}: VsHoldingFiguresInput): VsHoldingFigures => {
  const { nav, closeValue, collateralPriceUsd, debtPriceUsd, debt } = row
  if (focused && !focused.isLive)
    return {
      isPast: true,
      vsHolding: flattenDustPnl({
        amount: focused.amount,
        percent: focused.percent,
        symbol: debt.symbol,
        // today's price: it only tells dust apart
        usd: focused.amount * debtPriceUsd,
        isApprox: false,
      }),
      netValue: { amount: focused.nav, value: focused.netValue },
      costBasis: { amount: focused.principal, value: focused.costBasis },
      exit: null,
    }

  const price =
    collateralPriceUsd > 0 && debtPriceUsd > 0
      ? collateralPriceUsd / debtPriceUsd
      : null
  return {
    isPast: false,
    vsHolding:
      row.vsHolding && cost !== null
        ? flattenDustPnl({
            ...row.vsHolding,
            percent: pnlPercent(row.vsHolding.amount, cost),
          })
        : null,
    netValue: price === null ? null : { amount: nav, value: nav * price },
    costBasis: cost === null ? null : { amount: principal, value: cost },
    exit:
      price === null || closeValue === null ? null : (closeValue - nav) * price,
  }
}

type SeriesPoint = Pick<PnlChartPoint, "time" | "change">

export const selectPnlRange = <T extends SeriesPoint>(
  series: T[],
  range: PnlRange,
) => {
  const from = (series.at(-1)?.time ?? 0) - PNL_RANGE_MS[range]
  const shown = series.filter(({ time }) => time >= from)
  if (range !== "month") return shown
  return shown.filter(
    ({ time, change }, i) =>
      i === 0 ||
      i === shown.length - 1 ||
      !!change ||
      // a point can be minutes off its hour
      Math.round(time / millisecondsInHour) % 24 === 0,
  )
}

// of the time shown: about a marker's width on the chart
const MARKER_SHARE = 0.03

export const mergeCloseChanges = <T extends SeriesPoint>(points: T[]) => {
  const reach =
    ((points.at(-1)?.time ?? 0) - (points[0]?.time ?? 0)) * MARKER_SHARE
  const merged: (T & { changes: CostChange[] })[] = []
  let marker: (typeof merged)[number] | undefined
  // from the end, so that each marker is more than its width from the next
  for (const point of points.toReversed()) {
    const { change } = point
    if (change && marker && marker.time - point.time <= reach) {
      marker.changes.unshift(change)
      continue
    }
    const shown = { ...point, changes: change ? [change] : [] }
    if (change) marker = shown
    merged.unshift(shown)
  }
  const markers = merged.filter(({ changes }) => changes.length)
  return merged.filter(
    ({ time, changes }, i) =>
      changes.length ||
      i === 0 ||
      i === merged.length - 1 ||
      markers.every((marker) => Math.abs(marker.time - time) > reach / 2),
  )
}

const FILL_OPACITY = 0.4
const BASELINE_PADDING = 0.15

/** Splits are shares of each mark's own height, which SVG gradient stops use. */
export const getPnlChartPaint = (values: number[]) => {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const padding = (max - min) * BASELINE_PADDING
  const baseline =
    min > 0
      ? Math.max(0, min - padding)
      : max < 0
        ? Math.min(0, max + padding)
        : 0
  const above = Math.max(max - baseline, 0)
  const below = Math.max(baseline - min, 0)
  const furthest = Math.max(above, below) || 1

  return {
    baseline,
    // a flat line has no height for a gradient to span, and SVG would not draw it
    lineSplit: min >= 0 ? 1 : max <= 0 ? 0 : max / (max - min),
    areaSplit: above / (above + below || 1),
    aboveOpacity: (FILL_OPACITY * above) / furthest,
    belowOpacity: (FILL_OPACITY * below) / furthest,
  }
}
