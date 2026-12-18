import {
  millisecondsInDay,
  millisecondsInHour,
  millisecondsInWeek,
} from "date-fns/constants"
import { formatUnits } from "viem"

import { type PnlHistoryPoint } from "@/modules/strategies/multiply/hooks/usePositionPnlHistory"
import { getDirectionalPnl } from "@/modules/strategies/multiply/utils/pnl"

/** The ranges the PnL chart offers, shortest first. */
export const PNL_RANGE_MS = {
  day: millisecondsInDay,
  week: millisecondsInWeek,
  month: 30 * millisecondsInDay,
} as const
export type PnlRange = keyof typeof PNL_RANGE_MS

// the Aave oracle's USD prices
const ORACLE_DECIMALS = 8

/** The USD cost basis from `block` on, until the next step. */
export type CostStep = { block: bigint; costUsd: bigint }

/**
 * The cost basis after each change of `principal`, ascending. A deposit adds
 * its amount at that block's price; a withdrawal scales the cost as the
 * contract scales `principal`. In collateral base units times oracle price.
 */
export const toCostSteps = (
  changes: Pick<PnlHistoryPoint, "block" | "principal" | "price">[],
): CostStep[] => {
  let held = 0n
  let costUsd = 0n
  return changes.map(({ block, principal, price }) => {
    costUsd =
      principal >= held
        ? costUsd + (principal - held) * price
        : (costUsd * principal) / held
    held = principal
    return { block, costUsd }
  })
}

/** A step's cost in USD, for a collateral of `decimals`. */
export const toCostUsd = (
  step: CostStep | undefined,
  decimals: number,
): number =>
  Number(formatUnits(step?.costUsd ?? 0n, decimals + ORACLE_DECIMALS))

export type PnlChartPoint = {
  // ms
  time: number
  usd: number
  percent: number
  // net value and cost basis, in the collateral and in USD
  nav: number
  navUsd: number
  principal: number
  principalUsd: number
}

type Params = {
  // the position's creation and past hours, ascending
  points: PnlHistoryPoint[]
  // null counts the cost basis at each point's own price: a short's stablecoin
  // collateral is worth the same as when it was deposited
  costs: CostStep[] | null
  decimals: number
  // the card's current figures
  live: { nav: bigint; principal: bigint; priceUsd: number }
  // ms
  now: number
}

/**
 * A position's hourly PnL, net value and cost basis, ending on the card's live
 * figures at `now` so chart, header and card agree. Net value is at each
 * point's own price, cost basis at the prices its deposits were made at when
 * `costs` has them.
 */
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
  ): PnlChartPoint => {
    const navAmount = Number(formatUnits(nav, decimals))
    const navUsd = navAmount * priceUsd
    const principalAmount = Number(formatUnits(principal, decimals))
    const principalUsd = costs
      ? toCostUsd(cost, decimals)
      : principalAmount * priceUsd
    return {
      time,
      ...getDirectionalPnl(navUsd, principalUsd),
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

  return [...past, toPoint(now, live, live.priceUsd, costs?.at(-1))]
}

/**
 * The stretch of a series a range shows. A month has one point a day, at
 * midnight UTC, between its first point and the live one.
 */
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
// room between the line and a baseline that is not zero, as a share of the range
const BASELINE_PADDING = 0.15

/**
 * How to paint a PnL line green above zero and red below it. The area fades
 * into `baseline`: zero, or the near edge of a range that stays clear of zero,
 * so zooming in does not flatten the line. Splits are the share of each mark's
 * own height above its baseline, which is how SVG places gradient stops.
 */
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
    // 1 is all gain, 0 all loss. Paint those two solid: a flat line has no
    // height for a gradient to span, and SVG would not draw it
    lineSplit: min >= 0 ? 1 : max <= 0 ? 0 : max / (max - min),
    areaSplit: above / (above + below || 1),
    // the smaller side is fainter, in step with its distance from the baseline
    aboveOpacity: (FILL_OPACITY * above) / furthest,
    belowOpacity: (FILL_OPACITY * below) / furthest,
  }
}
