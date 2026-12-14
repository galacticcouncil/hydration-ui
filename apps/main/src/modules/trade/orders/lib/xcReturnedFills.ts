import type { IntentEvent } from "@galacticcouncil/indexer/neckwork"
import Big from "big.js"
import { millisecondsInMinute } from "date-fns/constants"

import type { XcScanOrder } from "@/api/xcIntents"
import type { IntentDcaOrderData } from "@/modules/trade/orders/lib/orderData"
import { getXcOrderExtrinsic } from "@/modules/trade/orders/lib/xcTwap"

export type XcFill = {
  readonly kind: IntentEvent["kind"]
  readonly block: number
  readonly eventIndex: number
  /** Unix ms */
  readonly timestamp: number
  /** Sold asset, raw */
  readonly amountIn: bigint
  /** WETH, raw */
  readonly amountOut: bigint
}

/** A forward runs within about a minute of its fill; the rest is slack for scan to index it. */
const FORWARD_GRACE_MS = 10 * millisecondsInMinute

/** The events that sold something; the last order of a TWAP is `dca_completed`. */
export const toXcFills = (
  events: ReadonlyArray<
    Pick<
      IntentEvent,
      | "kind"
      | "blockHeight"
      | "eventIndex"
      | "timestamp"
      | "amountIn"
      | "amountOut"
    >
  >,
): XcFill[] =>
  events.flatMap((event) =>
    event.kind !== "submitted" && event.amountIn && event.amountOut
      ? [
          {
            kind: event.kind,
            block: event.blockHeight,
            eventIndex: event.eventIndex,
            timestamp: event.timestamp,
            amountIn: BigInt(event.amountIn),
            amountOut: BigInt(event.amountOut),
          },
        ]
      : [],
  )

/** Orders filled on Hydration so far, from the order's own totals. */
export const getXcFillCount = ({
  fromAmountExecuted,
  singleTradeSize,
}: Pick<IntentDcaOrderData, "fromAmountExecuted" | "singleTradeSize">) =>
  fromAmountExecuted && singleTradeSize && Big(singleTradeSize).gt(0)
    ? Big(fromAmountExecuted).div(singleTradeSize).round().toNumber()
    : 0

/**
 * Fills whose forward to the dispatcher failed, oldest first: the order was
 * sold, but its WETH stayed in the owner's wallet. Nothing reports this, so a
 * fill that no scan order follows is one.
 */
export const getXcReturnedFills = (
  fills: ReadonlyArray<XcFill>,
  orders: ReadonlyArray<Pick<XcScanOrder, "published">>,
  now: number,
): XcFill[] => {
  const orderBlocks: number[] = []
  for (const order of orders) {
    const extrinsic = getXcOrderExtrinsic(order)
    // An order that can't be matched would make its fill look returned
    if (!extrinsic) return []
    orderBlocks.push(extrinsic.block)
  }

  const unmatched = fills.toSorted((a, b) => a.block - b.block)

  // A forward can run many blocks late, so each takes the closest fill before it
  for (const orderBlock of orderBlocks.toSorted((a, b) => a - b)) {
    const index = unmatched.findLastIndex(({ block }) => block < orderBlock)
    if (index >= 0) unmatched.splice(index, 1)
  }

  return unmatched.filter(({ timestamp }) => now - timestamp > FORWARD_GRACE_MS)
}
