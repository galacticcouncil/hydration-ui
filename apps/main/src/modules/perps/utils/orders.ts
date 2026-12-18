import type { OrderStatus } from "@galacticcouncil/hyperliquid/order"
import type { HistoricalOrdersResponse } from "@galacticcouncil/hyperliquid/queries"

type OrderProcessingStatus = HistoricalOrdersResponse[number]["status"]

export type OrderStatusKind =
  | "open"
  | "filled"
  | "canceled"
  | "triggered"
  | "rejected"

/**
 * Hyperliquid has some thirty statuses, almost all of them a reason a cancel
 * or rejection happened. The table only says which of the five it was.
 */
export const getOrderStatusKind = (
  status: OrderProcessingStatus,
): OrderStatusKind => {
  if (
    status === "open" ||
    status === "filled" ||
    status === "canceled" ||
    status === "triggered"
  ) {
    return status
  }

  return status.endsWith("Rejected") || status === "rejected"
    ? "rejected"
    : "canceled"
}

export type OrderTrigger = {
  isAbove: boolean
  price: number
}

/**
 * `triggerCondition` reads "Price above 80000", "Price below 72000" or "N/A".
 * The price comes from `triggerPx`, which the condition rounds.
 */
export const getOrderTrigger = (order: {
  isTrigger: boolean
  triggerCondition: string
  triggerPx: string
}): OrderTrigger | null => {
  if (!order.isTrigger) return null

  const condition = order.triggerCondition.toLowerCase()
  const isAbove = condition.includes("above")

  if (!isAbove && !condition.includes("below")) return null

  return { isAbove, price: Number(order.triggerPx) }
}

/** Trigger orders without a limit fill at market, so they have no price of their own. */
export const isMarketOrderType = (orderType: string) =>
  orderType === "Market" || orderType.endsWith(" Market")

/** One rejected order in a batch: `order` throws when any status is one. */
export const isErrorStatus = (
  status: OrderStatus | undefined,
): status is Extract<OrderStatus, { error: string }> =>
  typeof status === "object" && "error" in status
