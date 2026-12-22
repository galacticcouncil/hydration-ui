import { mapValues } from "remeda"

import {
  type EntryState,
  toHolding,
  toUsd,
} from "@/modules/strategies/looper/utils/entryPrice"
import { toShownPnlAmount } from "@/modules/strategies/looper/utils/pnl"
import {
  type CostUnit,
  ORACLE_DECIMALS,
} from "@/modules/strategies/looper/utils/pnlHistory"
import {
  type LooperPositionRow,
  type PnlAmount,
} from "@/modules/strategies/looper/utils/positions"

/** A deposit or a withdrawal, with the position settled on either side of its swaps. */
export type PrincipalChange = {
  // collateral base units, before and after the change
  held: bigint
  principal: bigint
  // USD prices at the change
  price: bigint
  debtPrice: bigint
  // null on the first deposit
  before: EntryState | null
  after: EntryState
}

/** What moved the PnL, in the order it is listed. */
export const PNL_PARTS = [
  "collateralPrice",
  "debtPrice",
  "supplyInterest",
  "borrowInterest",
  "entry",
  "withdrawal",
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
  exit: 0,
}

type Prices = Pick<EntryState, "price" | "debtPrice">

const toUnitPrices = ({ price, debtPrice }: Prices, unit: CostUnit) => {
  const collateral = toUsd(price)
  const debt = toUsd(debtPrice)
  if (unit === "usd") return { price: collateral, debtPrice: debt }
  if (unit === "debt") return { price: collateral / debt, debtPrice: 1 }
  return { price: 1, debtPrice: debt / collateral }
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

/** Between swaps only prices and interest move a position. */
const addHold = (parts: PnlParts, from: Valued, to: Valued): PnlParts => ({
  ...parts,
  collateralPrice: parts.collateralPrice + from.size * (to.price - from.price),
  debtPrice: parts.debtPrice - from.debt * (to.debtPrice - from.debtPrice),
  supplyInterest: parts.supplyInterest + (to.size - from.size) * to.price,
  borrowInterest: parts.borrowInterest - (to.debt - from.debt) * to.debtPrice,
})

/**
 * Splits PnL by cause, in the cost unit; the parts add up to it. Swaps take the
 * rest of what happened between two settled states, price moves included. A
 * withdrawal takes its share of every part along, as it does of the cost.
 */
export const getPnlParts = (
  changes: PrincipalChange[],
  // closeValue in collateral base units, null without a quote
  live: EntryState & { closeValue: number | null },
  unit: CostUnit,
): PnlParts => {
  const now = toValued(live, unit)
  let parts = NO_PARTS
  let last: Valued | null = null

  for (const change of changes) {
    const { held, principal } = change
    const before = change.before && toValued(change.before, unit)
    const after = toValued(change.after, unit)
    if (last && before) parts = addHold(parts, last, before)
    const equity = before?.equity ?? 0

    if (principal > held) {
      const deposit =
        Number(principal - held) * toUnitPrices(change, unit).price
      parts = { ...parts, entry: parts.entry + after.equity - equity - deposit }
    } else if (principal > 0n) {
      const kept = Number(principal) / Number(held)
      const unwound = {
        ...parts,
        withdrawal: parts.withdrawal + after.equity / kept - equity,
      }
      parts = mapValues(unwound, (value) => value * kept)
    } else {
      parts = NO_PARTS
    }
    last = after
  }

  if (last) parts = addHold(parts, last, now)
  return live.closeValue === null
    ? parts
    : { ...parts, exit: live.closeValue * now.price - now.equity }
}

const toOraclePrice = (priceUsd: number) =>
  BigInt(Math.round(priceUsd * 10 ** ORACLE_DECIMALS))

/** The parts of a row's PnL in the PnL's own unit, without those that show as zero. */
export const getPnlBreakdown = (
  row: Pick<
    LooperPositionRow,
    | "position"
    | "costUnit"
    | "closeValue"
    | "collateral"
    | "debt"
    | "collateralPriceUsd"
    | "debtPriceUsd"
  >,
  changes: PrincipalChange[],
): { part: PnlPart; amount: PnlAmount }[] => {
  const { position, costUnit, closeValue, debt } = row
  const scale = 10 ** row.collateral.decimals
  const parts = getPnlParts(
    changes,
    {
      nav: position.nav,
      leverage: position.leverage,
      price: toOraclePrice(row.collateralPriceUsd),
      debtPrice: toOraclePrice(row.debtPriceUsd),
      closeValue: closeValue === null ? null : closeValue * scale,
    },
    costUnit,
  )
  const toAmount = (value: number): PnlAmount => {
    if (costUnit === "usd") return { unit: "usd", usd: value }
    if (costUnit === "collateral")
      return { unit: "usd", usd: value * row.collateralPriceUsd }
    return {
      unit: "asset",
      amount: value,
      symbol: debt.symbol,
      usd: value * row.debtPriceUsd,
    }
  }

  return PNL_PARTS.map((part) => ({
    part,
    amount: toAmount(parts[part] / scale),
  })).filter(({ amount }) => toShownPnlAmount(amount).value !== 0)
}
