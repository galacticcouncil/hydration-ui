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
} from "@/modules/strategies/looper/utils/pnl"
import {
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

/** USD for the PnL, the debt asset for a yield loop's result against holding it. */
export type CostUnit = "usd" | "debt"

/**
 * Collateral base units times the price at ORACLE_DECIMALS, in the cost unit.
 * `withdrawn` sums what withdrawals and a close paid, `realized` what of it was
 * above the cost they removed, `depositedCost` what every deposit cost. Each is null
 * when a price it needs is missing.
 */
export type CostStep = {
  block: bigint
  cost: bigint | null
  realized: bigint | null
  withdrawn: bigint | null
  depositedCost: bigint | null
  // collateral base units; every deposit, and what came back in the collateral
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

/** An amount of zero is worth nothing, whatever its price. */
const toWorth = (amount: bigint, price: bigint | null) =>
  amount === 0n ? 0n : price && amount * price

const add = (...values: (bigint | null)[]) =>
  values.reduce(
    (sum, value) => (sum === null || value === null ? null : sum + value),
    0n,
  )

type StepDecimals = { collateral: number; debt: number }

/**
 * Each deposit counts at its own block's price. A withdrawal scales the cost as
 * the contract scales `principal`, by (equity - payout) / equity. The nav right
 * after it is equity - payout, so the payout is nav x principal removed / principal
 * left, after the unwind's exit cost. A close leaves no nav to tell its payout, so
 * it realizes nothing unless the change comes with it.
 */
export const toCostSteps = (
  changes: Pick<
    PrincipalStep,
    "block" | "nav" | "principal" | "price" | "debtPrice" | "payout"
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
      const worth = toWorth(principal - held, price)
      cost = add(cost, worth)
      depositedCost = add(depositedCost, worth)
      deposited += principal - held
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

/** Without the payout of every close, what was realized isn't known. */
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

/** Everything deposited, whatever came back since; `usd` at each deposit's price. */
export const toDeposited = (step: CostStep, decimals: number) => ({
  amount: Number(formatUnits(step.deposited, decimals)),
  usd: fromStep(step.depositedCost, decimals),
})

/** What a deposit added or a withdrawal paid, at its own block's price. */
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
  // set on the point where the cost basis changed
  change?: CostChange
}

/** The deposit that opened the position is where the chart starts, not a change. */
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
  // what a close paid can be unread
  if (!raw) return undefined

  const amount = Number(formatUnits(raw, decimals))
  return {
    time: time * 1000,
    kind: added ? "deposit" : "withdrawal",
    amount,
    usd: amount * priceUsd,
  }
}

type Params = {
  points: PnlHistoryPoint[]
  // the principal's changes, which fall between the hourly points
  changes?: PnlHistoryPoint[]
  costs: CostStep[]
  decimals: number
  live: { nav: bigint; principal: bigint; priceUsd: number }
  // ms
  now: number
}

/**
 * Net value at the oracle minus cost basis at every point, as no quote exists for a
 * past exit. A point without a price is left out: it would show a total loss. So is
 * one whose cost isn't known.
 */
export const toPnlChartSeries = ({
  points,
  changes = [],
  costs,
  decimals,
  live,
  now,
}: Params): PnlChartPoint[] => {
  const toPoint = (
    time: number,
    { nav, principal }: Pick<PnlHistoryPoint, "nav" | "principal">,
    priceUsd: number,
    cost: CostStep | undefined,
    isLive = false,
  ): PnlChartPoint[] => {
    const navAmount = Number(formatUnits(nav, decimals))
    const navUsd = navAmount * priceUsd
    const principalUsd = toCost(cost, decimals)
    if (principalUsd === null) return []
    return [
      {
        time,
        ...getUsdPnl(navUsd, principalUsd),
        nav: navAmount,
        navUsd,
        principal: Number(formatUnits(principal, decimals)),
        principalUsd,
        isLive,
      },
    ]
  }

  const past = pipe(
    [...points, ...changes],
    uniqueBy(({ block }) => block),
    sortBy(({ block }) => block),
  )
    .filter(({ price }) => price > 0n)
    .flatMap((point) => {
      const priceUsd = Number(formatUnits(point.price, ORACLE_DECIMALS))
      const change = toCostChange(costs, point, decimals, priceUsd)
      return toPoint(
        point.time * 1000,
        point,
        priceUsd,
        costs.findLast(({ block }) => block <= point.block),
      ).map((shown) => (change ? { ...shown, change } : shown))
    })
  if (!(live.priceUsd > 0)) return past

  return [...past, ...toPoint(now, live, live.priceUsd, costs.at(-1), true)]
}

type PnlFigure = { amount: number; usd: number }

/** What stands above the chart; a figure that can't be told is null. */
export type PnlFigures = {
  isPast: boolean
  pnl: LooperPnl | null
  netValue: PnlFigure | null
  costBasis: PnlFigure | null
}

type PnlFiguresInput = {
  row: Pick<LooperPositionRow, "pnl" | "nav" | "navUsd">
  // collateral still in the position, and what it cost
  principal: number
  costUsd: number | null
  focused?: PnlChartPoint
}

/** Net value − cost basis is a past point's PnL; today's is also less the exit cost. */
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

export const selectPnlRange = (series: PnlChartPoint[], range: PnlRange) => {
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

/**
 * Changes whose markers would overlap share the last one's. The others' points are
 * left out, so that no hover under the marker tells only a part. So are the points a
 * marker hides: one from just before the change would bend the line off its centre.
 */
export const mergeCloseChanges = (points: PnlChartPoint[]) => {
  const reach =
    ((points.at(-1)?.time ?? 0) - (points[0]?.time ?? 0)) * MARKER_SHARE
  const merged: (PnlChartPoint & { changes: CostChange[] })[] = []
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
      // the chart's ends stay where they are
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
