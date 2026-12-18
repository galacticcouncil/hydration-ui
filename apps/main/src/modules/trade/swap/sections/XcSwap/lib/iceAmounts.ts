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
