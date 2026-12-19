import Big from "big.js"

/**
 * Human sell amount an ICE buy actually spends: the quoted amount plus the
 * slippage padding the intent signs (the SDK's getTradeLimits). Validate the
 * balance against this.
 */
export const getIceBuySellAmount = (
  sellAmount: string,
  slippagePct: number,
): string =>
  Big(sellAmount || "0")
    .times(Big(100).plus(slippagePct))
    .div(100)
    .toString()

/**
 * An ICE buy spends the slippage-padded amount in full; a Router buy spends
 * only what the trade takes
 */
export const getSellAmountToValidate = (
  sellAmount: string,
  slippagePct: number,
  isIceBuy: boolean,
): string =>
  isIceBuy ? getIceBuySellAmount(sellAmount, slippagePct) : sellAmount
