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

/** A swap estimate's bigints in human units, as decimal strings. */
export const getXcSwapTradeAmounts = (
  trade: XcSwapTradeAmountsInput,
  { sellDecimals, destDecimals, wethDecimals }: XcSwapTradeDecimals,
) => {
  const amountIn = toDecimal(trade.amountIn, sellDecimals)
  const amountOut = toDecimal(trade.amountOut, destDecimals)

  return {
    amountOut,
    minAmountOut: toDecimal(
      getYouReceive(trade.minAmountOut, 1, trade.fees.payout),
      destDecimals,
    ),
    /** Relay ceiling plus rail and Wormhole cost, WETH */
    relayFee: toDecimal(
      trade.fees.maxRelayFee + trade.fees.orderCost,
      wethDecimals,
    ),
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
