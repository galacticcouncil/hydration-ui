import { mapValues, sumBy } from "remeda"

import {
  type EntryState,
  toHolding,
  toUsd,
} from "@/modules/strategies/looper/utils/entryPrice"
import { type LoopKind } from "@/modules/strategies/looper/utils/loops"
import { toShownPnl } from "@/modules/strategies/looper/utils/pnl"
import {
  type CostUnit,
  ORACLE_DECIMALS,
} from "@/modules/strategies/looper/utils/pnlHistory"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

export type PrincipalChange = {
  // collateral base units, before and after the change
  held: bigint
  principal: bigint
  // USD prices at the change
  price: bigint
  debtPrice: bigint
  before: EntryState | null
  after: EntryState
  // what was sent to its unwind when that stalled, in collateral base units
  topUps?: ({ topUp: bigint } & Prices)[]
  // the debt was repaid from outside, which leaves the principal as it was
  repaidBy?: "liquidation" | "repayment"
}

export const PNL_PARTS = [
  "collateralPrice",
  "debtPrice",
  "supplyInterest",
  "borrowInterest",
  "entry",
  "withdrawal",
  "liquidation",
  "repayment",
  "exit",
] as const
export type PnlPart = (typeof PNL_PARTS)[number]
export type PnlParts = Record<PnlPart, number>

const NO_PARTS: PnlParts = {
  collateralPrice: 0,
  debtPrice: 0,
  supplyInterest: 0,
  borrowInterest: 0,
  entry: 0,
  withdrawal: 0,
  liquidation: 0,
  repayment: 0,
  exit: 0,
}

const NO_COST: Record<CostUnit, number> = { usd: 0, debt: 0 }

type Prices = Pick<EntryState, "price" | "debtPrice">

const toUnitPrices = ({ price, debtPrice }: Prices, unit: CostUnit) => {
  const collateral = toUsd(price)
  const debt = toUsd(debtPrice)
  return unit === "usd"
    ? { price: collateral, debtPrice: debt }
    : { price: collateral / debt, debtPrice: 1 }
}

const toValued = (state: EntryState, unit: CostUnit) => {
  const prices = toUnitPrices(state, unit)
  return {
    ...toHolding(state),
    ...prices,
    equity: Number(state.nav) * prices.price,
  }
}
type Valued = ReturnType<typeof toValued>

/** Between swaps and liquidations only prices and interest move a position. */
const addHold = (parts: PnlParts, from: Valued, to: Valued): PnlParts => ({
  ...parts,
  collateralPrice: parts.collateralPrice + from.size * (to.price - from.price),
  debtPrice: parts.debtPrice - from.debt * (to.debtPrice - from.debtPrice),
  supplyInterest: parts.supplyInterest + (to.size - from.size) * to.price,
  borrowInterest: parts.borrowInterest - (to.debt - from.debt) * to.debtPrice,
})

/**
 * A yield loop is split in its debt asset, where a price move common to both assets
 * cancels out. What that move did to the deposit is the debt asset's price part.
 */
export const getPnlParts = (
  changes: PrincipalChange[],
  // closeValue in collateral base units, null without a quote
  live: EntryState & { closeValue: number | null },
  kind: LoopKind,
): PnlParts => {
  const unit: CostUnit = kind === "yield" ? "debt" : "usd"
  const now = toValued(live, unit)
  let parts = NO_PARTS
  let cost = NO_COST
  let last: Valued | null = null

  for (const change of changes) {
    const { held, principal } = change
    const before = change.before && toValued(change.before, unit)
    const after = toValued(change.after, unit)
    if (last && before) parts = addHold(parts, last, before)
    const equity = before?.equity ?? 0

    if (change.repaidBy && before) {
      // the price move that set off a liquidation is often in its block
      const moved = {
        ...before,
        ...toUnitPrices(change.after, unit),
      }
      const movedEquity =
        moved.size * moved.price - moved.debt * moved.debtPrice
      parts = addHold(parts, before, moved)
      parts = {
        ...parts,
        [change.repaidBy]: parts[change.repaidBy] + after.equity - movedEquity,
      }
    } else if (principal > held) {
      const amount = Number(principal - held)
      const deposit = amount * toUnitPrices(change, unit).price
      cost = {
        usd: cost.usd + amount * toUsd(change.price),
        debt: cost.debt + amount * toUnitPrices(change, "debt").price,
      }
      parts = {
        ...parts,
        entry: parts.entry + after.equity - equity - deposit,
      }
    } else if (principal > 0n) {
      const kept = Number(principal) / Number(held)
      const sent = (unit: CostUnit) =>
        sumBy(
          change.topUps ?? [],
          ({ topUp, ...prices }) =>
            Number(topUp) * toUnitPrices(prices, unit).price,
        )
      cost = { usd: cost.usd + sent("usd"), debt: cost.debt + sent("debt") }
      const unwound = {
        ...parts,
        withdrawal:
          parts.withdrawal + after.equity / kept - equity - sent(unit),
      }
      parts = mapValues(unwound, (value) => value * kept)
      cost = mapValues(cost, (value) => value * kept)
    } else {
      parts = NO_PARTS
      cost = NO_COST
    }
    last = after
  }

  if (last) parts = addHold(parts, last, now)
  if (live.closeValue !== null)
    parts = { ...parts, exit: live.closeValue * now.price - now.equity }
  if (unit === "usd") return parts

  const debtPriceUsd = toUsd(live.debtPrice)
  return {
    ...mapValues(parts, (value) => value * debtPriceUsd),
    debtPrice: cost.debt * debtPriceUsd - cost.usd,
  }
}

const toOraclePrice = (priceUsd: number) =>
  BigInt(Math.round(priceUsd * 10 ** ORACLE_DECIMALS))

const hasPrices = ({ price, debtPrice }: Prices) => price > 0n && debtPrice > 0n

export const getPnlBreakdown = (
  row: Pick<
    LooperPositionRow,
    | "position"
    | "kind"
    | "closeValue"
    | "collateral"
    | "collateralPriceUsd"
    | "debtPriceUsd"
  >,
  changes: PrincipalChange[],
): { part: PnlPart; usd: number }[] => {
  const { position, closeValue } = row
  const scale = 10 ** row.collateral.decimals
  const live = {
    nav: position.nav,
    leverage: position.leverage,
    price: toOraclePrice(row.collateralPriceUsd),
    debtPrice: toOraclePrice(row.debtPriceUsd),
    closeValue: closeValue === null ? null : closeValue * scale,
  }
  const priced = changes.flatMap(({ before, after, ...change }) => [
    change,
    before ?? after,
    after,
  ])
  if (![live, ...priced].every(hasPrices)) return []
  const parts = getPnlParts(changes, live, row.kind)

  return PNL_PARTS.map((part) => ({ part, usd: parts[part] / scale })).filter(
    ({ usd }) => toShownPnl(usd).value !== 0,
  )
}
