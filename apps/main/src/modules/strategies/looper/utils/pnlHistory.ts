import {
  millisecondsInDay,
  millisecondsInHour,
  millisecondsInWeek,
} from "date-fns/constants"
import { formatUnits } from "viem"

import { type PnlHistoryPoint } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import { getDirectionalPnl } from "@/modules/strategies/looper/utils/pnl"

export const PNL_RANGE_MS = {
  day: millisecondsInDay,
  week: millisecondsInWeek,
  month: 30 * millisecondsInDay,
} as const
export type PnlRange = keyof typeof PNL_RANGE_MS

// the Aave oracle's USD prices
export const ORACLE_DECIMALS = 8

/**
 * A directional long counts its cost in USD, a yield-bearing loop in its debt
 * asset, any other loop in its collateral as the contract does.
 */
export type CostUnit = "usd" | "debt" | "collateral"

/**
 * Collateral base units times the price at ORACLE_DECIMALS, in the cost unit.
 * `withdrawn` sums what partial withdrawals paid, `realized` what of it was above
 * the cost they removed.
 */
export type CostStep = {
  block: bigint
  cost: bigint
  realized: bigint
  withdrawn: bigint
}

const ORACLE_ONE = 10n ** BigInt(ORACLE_DECIMALS)

const toStepPrice = (
  { price, debtPrice }: Pick<PnlHistoryPoint, "price" | "debtPrice">,
  unit: CostUnit,
) => {
  if (unit === "usd") return price
  if (unit === "debt") return (price * ORACLE_ONE) / debtPrice
  return ORACLE_ONE
}

/**
 * Each deposit counts at its own block's price. A withdrawal scales the cost as
 * the contract scales `principal`, by (equity - payout) / equity. The nav right
 * after it is equity - payout, so the payout is nav x principal removed / principal
 * left, after the unwind's exit cost. A close leaves nothing to tell its payout,
 * so it realizes nothing.
 */
export const toCostSteps = (
  changes: Pick<
    PnlHistoryPoint,
    "block" | "nav" | "principal" | "price" | "debtPrice"
  >[],
  unit: CostUnit = "usd",
): CostStep[] => {
  let held = 0n
  let cost = 0n
  let realized = 0n
  let withdrawn = 0n
  return changes.map((change) => {
    const { block, nav, principal } = change
    if (principal >= held) {
      cost += (principal - held) * toStepPrice(change, unit)
    } else {
      const kept = (cost * principal) / held
      if (principal > 0n) {
        const payout =
          ((nav * (held - principal)) / principal) * toStepPrice(change, unit)
        withdrawn += payout
        realized += payout - (cost - kept)
      }
      cost = kept
    }
    held = principal
    return { block, cost, realized, withdrawn }
  })
}

const fromStep = (value: bigint, decimals: number) =>
  Number(formatUnits(value, decimals + ORACLE_DECIMALS))

/** In the cost unit's own units. */
export const toCost = (step: CostStep | undefined, decimals: number): number =>
  fromStep(step?.cost ?? 0n, decimals)

/** In the cost unit's own units. */
export const toRealized = (
  step: CostStep | undefined,
  decimals: number,
): number => fromStep(step?.realized ?? 0n, decimals)

/** In the cost unit's own units. */
export const toWithdrawn = (
  step: CostStep | undefined,
  decimals: number,
): number => fromStep(step?.withdrawn ?? 0n, decimals)

export type PnlChartPoint = {
  // ms
  time: number
  usd: number
  percent: number
  nav: number
  navUsd: number
  principal: number
  principalUsd: number
}

type Params = {
  points: PnlHistoryPoint[]
  costs: CostStep[] | null
  decimals: number
  live: {
    nav: bigint
    principal: bigint
    priceUsd: number
    // collateral; what closing now pays, which the live PnL counts instead of nav
    closeValue?: number | null
  }
  // ms
  now: number
}

export const toPnlChartSeries = ({
  points,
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
    closeValue?: number | null,
  ): PnlChartPoint => {
    const navAmount = Number(formatUnits(nav, decimals))
    const navUsd = navAmount * priceUsd
    const principalAmount = Number(formatUnits(principal, decimals))
    const principalUsd = costs
      ? toCost(cost, decimals)
      : principalAmount * priceUsd
    return {
      time,
      ...getDirectionalPnl((closeValue ?? navAmount) * priceUsd, principalUsd),
      nav: navAmount,
      navUsd,
      principal: principalAmount,
      principalUsd,
    }
  }

  const past = points.map((point) =>
    toPoint(
      point.time * 1000,
      point,
      Number(formatUnits(point.price, ORACLE_DECIMALS)),
      costs?.findLast(({ block }) => block <= point.block),
    ),
  )

  return [
    ...past,
    toPoint(now, live, live.priceUsd, costs?.at(-1), live.closeValue),
  ]
}

export const selectPnlRange = (series: PnlChartPoint[], range: PnlRange) => {
  const from = (series.at(-1)?.time ?? 0) - PNL_RANGE_MS[range]
  const shown = series.filter(({ time }) => time >= from)
  if (range !== "month") return shown
  return shown.filter(
    ({ time }, i) =>
      i === 0 ||
      i === shown.length - 1 ||
      // a point can be minutes off its hour
      Math.round(time / millisecondsInHour) % 24 === 0,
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
