/** Every perp on the main dex is USDC-margined. */
const PERPS_QUOTE = "USDC"

/** Splits a market symbol into its pair: `BTC` → BTC/USDC, `PURR/USDC` stays. */
export const getMarketPair = (symbol: string) => {
  const [base = symbol, quote = PERPS_QUOTE] = symbol.split("/")
  return { base, quote }
}
