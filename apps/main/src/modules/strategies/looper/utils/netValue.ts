import { sumBy } from "remeda"
import { formatUnits } from "viem"

type ValuedPosition = {
  // collateral base units
  nav: bigint
  decimals: number
  priceUsd: number | undefined
}

/** Null when a price is missing: a partial sum would pass for the full value. */
export const getLooperNetValueUsd = (positions: ValuedPosition[]) =>
  positions.every(({ priceUsd }) => !!priceUsd)
    ? sumBy(
        positions,
        ({ nav, decimals, priceUsd = 0 }) =>
          Number(formatUnits(nav, decimals)) * priceUsd,
      )
    : null
