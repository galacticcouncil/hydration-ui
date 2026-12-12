type TriggerOrder = {
  oid: number
  coin: string
  /** "B" buys, "A" sells. */
  side: "A" | "B"
  orderType: string
  isPositionTpsl: boolean
  reduceOnly: boolean
  triggerPx: string
  limitPx: string
}

/** A whole-position trigger resting on the book. */
export type PositionTrigger = {
  oid: number
  triggerPx: string
  /** Null for a market trigger: its `limitPx` is only the slippage bound. */
  limitPx: string | null
}

export type PositionTpsl = {
  tp: PositionTrigger | null
  sl: PositionTrigger | null
}

const toTrigger = (order: TriggerOrder | undefined): PositionTrigger | null =>
  order
    ? {
        oid: order.oid,
        triggerPx: order.triggerPx,
        limitPx: order.orderType.endsWith("Limit") ? order.limitPx : null,
      }
    : null

/**
 * The whole-position triggers resting on a position: reduce-only, on the side
 * that closes it. Hyperliquid holds at most one of each per position; the
 * children of a normal TP/SL order and partial TP/SLs don't count.
 */
export const getPositionTpsl = (
  orders: readonly TriggerOrder[],
  coin: string,
  isLong: boolean,
): PositionTpsl => {
  const closingSide = isLong ? "A" : "B"
  const triggers = orders.filter(
    (o) =>
      o.coin === coin &&
      o.isPositionTpsl &&
      o.reduceOnly &&
      o.side === closingSide,
  )

  return {
    tp: toTrigger(triggers.find((o) => o.orderType.startsWith("Take Profit"))),
    sl: toTrigger(triggers.find((o) => o.orderType.startsWith("Stop"))),
  }
}
