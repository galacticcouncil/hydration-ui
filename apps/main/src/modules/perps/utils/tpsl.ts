import { MIN_ORDER_NOTIONAL_USD } from "@galacticcouncil/hyperliquid/config"

import { PositionTpsl } from "@/modules/perps/utils/positionTpsl"
import { isTpslValid } from "@/modules/perps/utils/ticketCta"

export type TpslKind = "tp" | "sl"

export const TPSL_KINDS = ["tp", "sl"] as const satisfies TpslKind[]

export type TpslScope = "entire" | "partial"

/** The slider's reach from entry, in percent. */
const TPSL_MAX_PCT = 20

/** Sizes within this of the position count as all of it. */
const EPSILON = 1e-12

/**
 * Which way the price has to move from entry for the trigger: up for a long's
 * TP and a short's SL, down for the other two.
 */
export const tpslDirection = (kind: TpslKind, isLong: boolean): 1 | -1 =>
  (kind === "tp") === isLong ? 1 : -1

/**
 * The slider's end, in percent from entry: +20% for TP; for SL the distance to
 * the liquidation price, capped at 20%. Without a liquidation price on the far
 * side of entry (cross accounts often have none) it is the cap.
 */
export const getTpslSliderMax = (
  kind: TpslKind,
  isLong: boolean,
  entry: number,
  liquidationPx: number | null,
): number => {
  if (kind === "tp" || !liquidationPx || entry <= 0) return TPSL_MAX_PCT
  const distance =
    (tpslDirection(kind, isLong) * (liquidationPx - entry) * 100) / entry
  return distance > 0 ? Math.min(distance, TPSL_MAX_PCT) : TPSL_MAX_PCT
}

/** Signed % from entry → slider position, pinned to [0, max]. */
export const sliderFromPct = (
  kind: TpslKind,
  isLong: boolean,
  pct: number,
  max: number,
): number => Math.min(max, Math.max(0, tpslDirection(kind, isLong) * pct))

/** Slider position → signed % from entry. */
export const pctFromSlider = (
  kind: TpslKind,
  isLong: boolean,
  value: number,
): number => (value === 0 ? 0 : tpslDirection(kind, isLong) * value)

/**
 * Rounds a price the way Hyperliquid accepts it on a perp: at most 5
 * significant figures and `6 − szDecimals` decimals. Integers are always valid.
 */
export const roundPerpPrice = (price: number, szDecimals: number): string => {
  if (!Number.isFinite(price) || price <= 0) return ""
  if (Number.isInteger(price)) return String(price)
  const maxDecimals = Math.max(0, 6 - szDecimals)
  const significant = Number(price.toPrecision(5))
  const rounded = Number(significant.toFixed(maxDecimals))
  return rounded > 0 ? String(rounded) : ""
}

/** "6.88" style: 2 decimals, no trailing zeros, a "+" on gains. */
export const formatPctInput = (pct: number): string => {
  if (!Number.isFinite(pct)) return ""
  const rounded = Math.round(pct * 100) / 100
  if (rounded === 0) return "0"
  return `${rounded > 0 ? "+" : ""}${rounded}`
}

export type TpslCta =
  | "enterSize"
  | "exceedsPosition"
  | "minimum"
  | "enterTpsl"
  | "invalidTpsl"
  | "noChanges"
  | "review"

type TpslCtaInput = {
  scope: TpslScope
  /** Base units, floored to szDecimals. Only read for a partial TP/SL. */
  size: number
  positionSize: number
  mark: number
  isLong: boolean
  tp: number | null
  sl: number | null
  /** Whether confirming would place or cancel anything (`getTpslPlan`). */
  hasChanges: boolean
}

/**
 * The first step that applies wins (spec §10.3). Clearing every side of an
 * existing TP/SL is a valid edit: it only cancels.
 */
export const getTpslCta = ({
  scope,
  size,
  positionSize,
  mark,
  isLong,
  tp,
  sl,
  hasChanges,
}: TpslCtaInput): TpslCta => {
  if (scope === "partial") {
    if (size <= 0) return "enterSize"
    if (size > positionSize + EPSILON) return "exceedsPosition"
    if (size * mark < MIN_ORDER_NOTIONAL_USD) return "minimum"
  }
  if (!tp && !sl) return hasChanges ? "review" : "enterTpsl"
  if (!isTpslValid({ isLong, entry: mark, tp, sl })) return "invalidTpsl"
  if (!hasChanges) return "noChanges"
  return "review"
}

/** One side as the form will send it. */
export type TpslTrigger = {
  triggerPx: string
  /** Null: a market trigger. */
  limitPx: string | null
}

export type TpslPlan = {
  /** Sides to place, new or replacing an existing order. */
  place: Partial<Record<TpslKind, TpslTrigger>>
  /** Existing whole-position orders to cancel once their replacement is in. */
  cancel: { kind: TpslKind; oid: number }[]
}

const isSameTrigger = (
  a: TpslTrigger,
  b: { triggerPx: string; limitPx: string | null },
) =>
  Number(a.triggerPx) === Number(b.triggerPx) &&
  Number(a.limitPx ?? 0) === Number(b.limitPx ?? 0)

/**
 * What confirming sends (spec §10.4). Entire position: a new or changed side
 * is placed and its old order cancelled, a cleared side is cancelled, an
 * unchanged side is left alone. Partial: every filled side is a new
 * fixed-size order, and the whole-position orders aren't touched.
 */
export const getTpslPlan = (
  scope: TpslScope,
  existing: PositionTpsl,
  next: Record<TpslKind, TpslTrigger | null>,
): TpslPlan => {
  const plan: TpslPlan = { place: {}, cancel: [] }

  for (const kind of TPSL_KINDS) {
    const trigger = next[kind]
    const old = scope === "entire" ? existing[kind] : null

    if (trigger && old && isSameTrigger(trigger, old)) continue
    if (trigger) plan.place[kind] = trigger
    if (old) plan.cancel.push({ kind, oid: old.oid })
  }

  return plan
}

export const hasTpslChanges = ({ place, cancel }: TpslPlan) =>
  Object.keys(place).length > 0 || cancel.length > 0

/** Hyperliquid's answer to cancelling an order that is already gone. */
export const isOrderGoneError = (message: string) =>
  /never placed, already canceled, or filled/i.test(message)
