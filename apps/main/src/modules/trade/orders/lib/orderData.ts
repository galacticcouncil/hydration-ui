import type { Terms } from "@galacticcouncil/xc-intents"
import type { Hex } from "viem"

import { DcaScheduleStatus, OrderKind } from "@/modules/trade/orders/lib/types"
import type { TAsset } from "@/providers/assetsProvider"

export { OrderKind }

export enum OrderStatus {
  Created = "Created",
  Completed = "Completed",
  Terminated = "Terminated",
  Cancelled = "Cancelled",
  Expired = "Expired",
  MigrationCancelled = "MigrationCancelled",
}

export const DCA_HISTORY_ORDER_STATUSES = [
  OrderStatus.Completed,
  OrderStatus.Terminated,
  OrderStatus.Cancelled,
] as const

export const isOrderStatus = (status: unknown): status is OrderStatus =>
  Object.values(OrderStatus).includes(status as OrderStatus)

export const toOrderStatusFromSchedule = (
  status: DcaScheduleStatus,
): OrderStatus =>
  ({
    [DcaScheduleStatus.Created]: OrderStatus.Created,
    [DcaScheduleStatus.Completed]: OrderStatus.Completed,
    [DcaScheduleStatus.Terminated]: OrderStatus.Terminated,
    [DcaScheduleStatus.Cancelled]: OrderStatus.Cancelled,
  })[status]

const INTENT_TERMINAL_STATUS_MAP: Record<string, OrderStatus> = {
  "Intent.IntentResolved": OrderStatus.Completed,
  "Intent.DcaCompleted": OrderStatus.Completed,
  "Intent.IntentCanceled": OrderStatus.Cancelled,
  "Intent.IntentExpired": OrderStatus.Expired,
}

export const toIntentOrderStatus = (eventName: string): OrderStatus | null =>
  INTENT_TERMINAL_STATUS_MAP[eventName] ?? null

export type OrderDataBase = {
  readonly from: TAsset
  readonly to: TAsset
  readonly fromAmountBudget: string | null
  readonly fromAmountExecuted: string | null
  readonly fromAmountRemaining: string | null
  readonly toAmountExecuted: string | null
  readonly timestamp: number | null
  readonly status: OrderStatus | null
}

export type IntentOrderDataBase = {
  readonly resolvedBlock: number | null
}

export type IntentLimitOrderData = OrderDataBase &
  IntentOrderDataBase & {
    readonly kind: OrderKind.Limit
    readonly intentId: bigint
    readonly toAmountBudget: string | null
    readonly deadline: number | null
    readonly isPartiallyFillable: boolean
  }

export type DcaOrderDataBase = OrderDataBase & {
  readonly kind: OrderKind.Dca | OrderKind.DcaRolling
  readonly singleTradeSize: string | null
  readonly blocksPeriod: string | null
  readonly isOpenBudget: boolean
  readonly limitPrice: string | null
}

export type DcaOrderData = DcaOrderDataBase & {
  readonly scheduleId: number
}

/** Display data for an xc TWAP's destination, which is not a Hydration asset. */
export type XcDestinationDisplay = {
  readonly symbol: string
  readonly decimals: number
  readonly logo: string
  readonly chainLogo: string
}

/** Enough to label a destination, even one this build doesn't know. */
export type XcDestinationLabel = Omit<XcDestinationDisplay, "decimals">

export type XcTradeKind = "swap" | "twap"

export type XcTwapOrderInfo = {
  /** A swap is a single scan order: no period, no cancel */
  readonly kind: XcTradeKind
  readonly authPath: Hex
  readonly terms: Terms
  /** Null when this build doesn't know the destination */
  readonly destination: XcDestinationDisplay | null
}

export type IntentDcaOrderData = DcaOrderDataBase &
  IntentOrderDataBase & {
    readonly intentId: bigint
    /** Set when the intent is an xc TWAP or xc swap */
    readonly xc?: XcTwapOrderInfo
  }

export type OrderData = IntentLimitOrderData | DcaOrderData | IntentDcaOrderData

export const isIntentOrder = (
  order: OrderData,
): order is IntentLimitOrderData | IntentDcaOrderData => "intentId" in order

export const isDcaScheduleOrder = (order: OrderData): order is DcaOrderData =>
  "scheduleId" in order

export const orderKey = (order: OrderData): string =>
  isDcaScheduleOrder(order)
    ? `schedule:${order.scheduleId}`
    : `intent:${order.intentId}`

export const getXcTwapInfo = (order: OrderData): XcTwapOrderInfo | null =>
  "xc" in order && order.xc ? order.xc : null

/**
 * What the order buys: the xc TWAP's destination asset, else its Hydration
 * asset. Never an xc TWAP's `to`, which is only the WETH it bridges through.
 */
export const getOrderDestination = (
  order: OrderData,
): TAsset | XcDestinationLabel => {
  const xc = getXcTwapInfo(order)
  if (!xc) return order.to

  return (
    xc.destination ?? {
      symbol: xc.terms.destinationAsset,
      logo: "",
      chainLogo: "",
    }
  )
}

export const isXcDestination = (
  asset: TAsset | XcDestinationLabel,
): asset is XcDestinationLabel => "chainLogo" in asset
