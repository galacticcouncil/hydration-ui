import { neckwork } from "@galacticcouncil/utils"
import {
  authPathOf,
  decodeTerms,
  DEFAULT_DISPATCHER,
  DESTINATION_ASSETS,
  type Terms,
} from "@galacticcouncil/xc-intents"
import Big from "big.js"
import { isNullish } from "remeda"
import { type Address, bytesToHex, decodeAbiParameters, type Hex } from "viem"

import type { AccountIntentEntry } from "@/api/intents"
import type { XcScanOrder, XcScanPayout, XcScanTrade } from "@/api/xcIntents"
import {
  getXcTwapInfo,
  isDcaScheduleOrder,
  isIntentOrder,
  type OrderData,
  type XcTradeKind,
} from "@/modules/trade/orders/lib/orderData"
import { scaleHuman } from "@/utils/formatting"

export type XcTwapForward = {
  readonly kind: XcTradeKind
  readonly terms: Terms
  readonly authPath: Hex
  readonly depositAddress: Address
  readonly maxRelayFee: bigint
}

/** An ICE `Swap` forwarded to the dispatcher is one xc swap; a `Dca`, an xc TWAP. */
const XC_TRADE_KINDS: Record<string, XcTradeKind> = {
  Swap: "swap",
  Dca: "twap",
}

const FORWARD_PARAMS = [
  { type: "address" },
  { type: "uint256" },
  { type: "bytes" },
] as const

export const xcTwapOf = (
  intent: AccountIntentEntry["intent"],
): XcTwapForward | null => {
  const kind = XC_TRADE_KINDS[intent.data.type]
  const forward = intent.on_resolved
  if (!kind || forward?.type !== "Forward") return null
  if (forward.value.contract.toLowerCase() !== DEFAULT_DISPATCHER) return null

  try {
    const [depositAddress, maxRelayFee, packed] = decodeAbiParameters(
      FORWARD_PARAMS,
      bytesToHex(forward.value.data),
    )

    return {
      kind,
      terms: decodeTerms(packed),
      authPath: authPathOf(packed),
      depositAddress,
      maxRelayFee,
    }
  } catch {
    return null
  }
}

const XC_SCAN_URL = "https://scan.play.hydration.cloud"

export const getXcScanTradeLink = (authPath: string) =>
  `${XC_SCAN_URL}/v2/trade/${authPath}`

/** Where "Open in explorer" goes: scan for xc TWAPs, neckwork for the rest. */
export const getOrderExplorerLink = (order: OrderData): string | null => {
  const xc = getXcTwapInfo(order)
  if (xc) return getXcScanTradeLink(xc.authPath)
  if (isDcaScheduleOrder(order)) return neckwork.activityDca(order.scheduleId)
  if (isIntentOrder(order)) return neckwork.intent(order.intentId)
  return null
}

/**
 * Signed but not yet recorded on the destination chain. NEAR payouts settle
 * with the signed tx and never get a `dest_at`.
 */
export const isXcPayoutInTransit = (
  destinationAsset: string,
  payout: Pick<XcScanPayout, "state" | "dest_at">,
): boolean =>
  destinationAsset !== DESTINATION_ASSETS.NEAR &&
  payout.state === "delivered" &&
  !payout.dest_at

type XcTwapAmounts = {
  readonly trade: Pick<XcScanTrade, "destination_asset" | "received" | "held">
  readonly payouts: ReadonlyArray<
    Pick<XcScanPayout, "state" | "amount" | "dest_amount" | "dest_at">
  >
}

/**
 * Destination units bought but not received yet: `held`, plus payouts in
 * transit, which scan counts in neither `held` nor `received`.
 */
export const getXcTwapAwaiting = ({ trade, payouts }: XcTwapAmounts): bigint =>
  payouts
    .filter((payout) => isXcPayoutInTransit(trade.destination_asset, payout))
    .reduce(
      (sum, payout) => sum + BigInt(payout.dest_amount ?? payout.amount),
      BigInt(trade.held ?? 0),
    )

/** Destination units bought so far, received or awaiting; null when none. */
export const getXcTwapReceived = (
  detail: XcTwapAmounts,
  decimals: number,
): string | null => {
  const total = BigInt(detail.trade.received) + getXcTwapAwaiting(detail)
  return total > 0n ? scaleHuman(total, decimals) : null
}

/**
 * Sold per destination unit bought, fees included. Only swapped orders count as
 * sold, since the rest have bought nothing yet. Once the trade is completed, a
 * forwarded order was swapped together with a later one, so it counts too. Null when the two sides can't be
 * matched: an unknown amount, or a refund, which pays back ETH.
 */
export const getXcTwapAveragePrice = (
  detail: XcTwapAmounts & {
    readonly trade: Pick<XcScanTrade, "status">
    readonly orders: ReadonlyArray<Pick<XcScanOrder, "state" | "amount_in">>
  },
  fromDecimals: number,
  destinationDecimals: number,
): string | null => {
  const { trade, orders, payouts } = detail
  if (isNullish(trade.held)) return null
  if (payouts.some(({ state }) => state === "refunded")) return null

  const bought = getXcTwapReceived(detail, destinationDecimals)
  const swapped = orders.filter(
    ({ state }) =>
      state === "swapped" ||
      (state === "forwarded" && trade.status === "completed"),
  )
  if (!bought || swapped.some(({ amount_in }) => !amount_in)) return null

  const sold = swapped.reduce(
    (sum, { amount_in }) => sum + BigInt(amount_in ?? 0),
    0n,
  )

  return sold > 0n
    ? Big(scaleHuman(sold, fromDecimals)).div(bought).toString()
    : null
}

/** Hydration extrinsic that published the order, from scan's `<block>-<index>`. */
export const getXcOrderExtrinsic = (
  order: Pick<XcScanOrder, "published">,
): { readonly block: number; readonly index: number } | null => {
  const match = order.published?.extrinsic?.match(/^(\d+)-(\d+)$/)
  return match ? { block: Number(match[1]), index: Number(match[2]) } : null
}

export const getXcOrderTxLink = (
  order: Pick<XcScanOrder, "published">,
): string | null => {
  const extrinsic = getXcOrderExtrinsic(order)
  return extrinsic ? neckwork.extrinsic(extrinsic.block, extrinsic.index) : null
}

const DEST_TX_URLS: Record<string, string> = {
  [DESTINATION_ASSETS.ZEC]: "https://3xpl.com/zcash/transaction/",
  [DESTINATION_ASSETS.BTC]: "https://blockchair.com/bitcoin/transaction/",
}

/** The payout's ZEC / BTC tx once it exists, else its NEAR tx. */
export const getXcPayoutTxLink = (
  destinationAsset: string,
  payout: Pick<XcScanPayout, "state" | "dest_tx" | "signed">,
): string | null => {
  const destTxUrl = DEST_TX_URLS[destinationAsset]
  if (payout.state === "delivered" && destTxUrl && payout.dest_tx) {
    return `${destTxUrl}${payout.dest_tx}`
  }
  return payout.signed?.txHash
    ? `https://nearblocks.io/txns/${payout.signed.txHash}`
    : null
}

const ETH = { symbol: "ETH", decimals: 18 }

/** Net payout in destination units (gross until confirmed); refunds are wei, shown in ETH. */
export const getXcPayoutAmount = (
  payout: Pick<XcScanPayout, "state" | "amount" | "dest_amount">,
  destination: { readonly symbol: string; readonly decimals: number } | null,
): { value: string; symbol: string } | null => {
  if (payout.state === "refunded") {
    return {
      value: scaleHuman(payout.amount, ETH.decimals),
      symbol: ETH.symbol,
    }
  }
  if (!destination) return null

  return {
    value: scaleHuman(
      payout.dest_amount ?? payout.amount,
      destination.decimals,
    ),
    symbol: destination.symbol,
  }
}
