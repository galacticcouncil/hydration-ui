import { XcIntentsTrade } from "@galacticcouncil/xc-intents"
import Big from "big.js"

import { getYouReceive } from "@/modules/trade/swap/sections/XcTwap/utils/payout"
import { toDecimal } from "@/utils/formatting"

type XcSwapTradeAmountsInput = Pick<
  XcIntentsTrade,
  "amountIn" | "amountOut" | "minAmountOut" | "fees"
>

type XcSwapTradeDecimals = {
  readonly sellDecimals: number
  readonly destDecimals: number
  readonly wethDecimals: number
}

/** Relay at the moment's gas; above the ceiling (gas spike) at most the ceiling is taken. */
export const getRelayFee = ({
  relayFee,
  maxRelayFee,
}: Pick<XcIntentsTrade["fees"], "relayFee" | "maxRelayFee">) =>
  relayFee < maxRelayFee ? relayFee : maxRelayFee

/** A swap estimate's bigints in human units, as decimal strings. */
export const getXcSwapTradeAmounts = (
  trade: XcSwapTradeAmountsInput,
  { sellDecimals, destDecimals, wethDecimals }: XcSwapTradeDecimals,
) => {
  const amountIn = toDecimal(trade.amountIn, sellDecimals)
  // The SDK's outputs are before the payout fee
  const amountOut = toDecimal(
    getYouReceive(trade.amountOut, 1, trade.fees.payout),
    destDecimals,
  )

  return {
    amountOut,
    minAmountOut: toDecimal(
      getYouReceive(trade.minAmountOut, 1, trade.fees.payout),
      destDecimals,
    ),
    /** Relay at the moment's gas, WETH: moves every block, capped at the ceiling */
    relayFee: toDecimal(getRelayFee(trade.fees), wethDecimals),
    /** Relay ceiling, WETH: the most relay taken */
    maxRelayFee: toDecimal(trade.fees.maxRelayFee, wethDecimals),
    /** Rail delivery plus Wormhole fee, WETH */
    deliveryFee: toDecimal(trade.fees.orderCost, wethDecimals),
    /** Destination units */
    payoutFee: toDecimal(trade.fees.payout, destDecimals),
    /** Destination per sold unit; null when nothing is sold */
    price: trade.amountIn > 0n ? Big(amountOut).div(amountIn).toString() : null,
  }
}

/** An estimate kept as placeholder data may be for an earlier amount. */
export const isXcTradeForAmount = (
  trade: Pick<XcIntentsTrade, "amountIn">,
  amountIn: bigint | null,
) => amountIn !== null && trade.amountIn === amountIn
