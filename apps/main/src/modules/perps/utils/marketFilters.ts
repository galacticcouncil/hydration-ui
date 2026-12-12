import { PerpsMarket } from "@/modules/perps/PerpsPage.data"
import { getMarketPair } from "@/modules/perps/utils/pair"

export type MarketChip = "favourites" | "all" | "perps" | "spot" | "trending"

export const TRENDING_MIN_VOLUME = 1_000_000
export const TRENDING_LIMIT = 10

type MarketFilter = {
  chip: MarketChip
  search: string
  /** Favourite market symbols. */
  favourites: readonly string[]
}

/** 24h change of the mark price, in %. 0 without a previous day price. */
export const dayChangePct = ({ markPx, prevDayPx }: PerpsMarket) => {
  const prev = Number(prevDayPx)
  return prev ? ((Number(markPx) - prev) / prev) * 100 : 0
}

const byVolumeDesc = (a: PerpsMarket, b: PerpsMarket) =>
  Number(b.dayNtlVlm) - Number(a.dayNtlVlm)

const inChip = (
  markets: readonly PerpsMarket[],
  chip: MarketChip,
  favourites: readonly string[],
): PerpsMarket[] => {
  switch (chip) {
    case "favourites":
      return markets.filter(({ symbol }) => favourites.includes(symbol))
    case "all":
      return [...markets]
    case "perps":
      return markets.filter(({ type }) => type === "perp")
    case "spot":
      return markets.filter(({ type }) => type === "spot")
    case "trending":
      return markets
        .filter(({ dayNtlVlm }) => Number(dayNtlVlm) >= TRENDING_MIN_VOLUME)
        .sort((a, b) => Math.abs(dayChangePct(b)) - Math.abs(dayChangePct(a)))
        .slice(0, TRENDING_LIMIT)
  }
}

/**
 * The selector's list: the chip's markets whose coin contains `search`
 * (case-insensitive), by 24h notional volume, descending.
 */
export const filterMarkets = (
  markets: readonly PerpsMarket[],
  { chip, search, favourites }: MarketFilter,
): PerpsMarket[] => {
  const query = search.trim().toLowerCase()

  return inChip(markets, chip, favourites)
    .filter(
      ({ symbol }) =>
        !query || getMarketPair(symbol).base.toLowerCase().includes(query),
    )
    .sort(byVolumeDesc)
}
