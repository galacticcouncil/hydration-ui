import Big from "big.js"

/**
 * What of `amount` the money market has to fund: the wallet's collateral goes
 * first, the rest is withdrawn from the money-market supply. Human units.
 */
export const getMoneyMarketShortfall = (amount: string, wallet: string) => {
  const left = Big(amount || "0").minus(wallet || "0")
  return left.gt(0) ? left.toString() : "0"
}
