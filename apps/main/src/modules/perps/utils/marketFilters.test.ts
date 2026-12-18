import { describe, expect, it } from "vitest"

import { PerpsMarket } from "@/modules/perps/PerpsPage.data"
import {
  dayChangePct,
  filterMarkets,
  TRENDING_LIMIT,
  TRENDING_MIN_VOLUME,
} from "@/modules/perps/utils/marketFilters"

const market = (
  symbol: string,
  dayNtlVlm: number,
  { prevDayPx = 100, markPx = 100 } = {},
): PerpsMarket => ({
  type: symbol.includes("/") ? "spot" : "perp",
  symbol,
  wire: symbol,
  maxLeverage: 10,
  isIsolatedOnly: false,
  isStrictIsolated: false,
  szDecimals: 2,
  markPx: String(markPx),
  midPx: String(markPx),
  funding: "0",
  openInterest: "0",
  dayNtlVlm: String(dayNtlVlm),
  prevDayPx: String(prevDayPx),
})

const BTC = market("BTC", 5_000_000_000)
const ETH = market("ETH", 2_000_000_000)
const HYPE = market("HYPE", 300_000_000)
const PURR = market("PURR/USDC", 2_000_000)
const HYPE_SPOT = market("HYPE/USDC", 50_000_000)

const MARKETS = [PURR, ETH, HYPE_SPOT, BTC, HYPE]

const symbols = (markets: PerpsMarket[]) => markets.map(({ symbol }) => symbol)

const filter = (
  overrides: Partial<Parameters<typeof filterMarkets>[1]> = {},
  markets: PerpsMarket[] = MARKETS,
) =>
  symbols(
    filterMarkets(markets, {
      chip: "all",
      search: "",
      favourites: [],
      ...overrides,
    }),
  )

describe("dayChangePct", () => {
  it("is the mark's change from the previous day, in %", () => {
    expect(dayChangePct(market("X", 0, { prevDayPx: 80, markPx: 100 }))).toBe(
      25,
    )
    expect(dayChangePct(market("X", 0, { prevDayPx: 100, markPx: 90 }))).toBe(
      -10,
    )
  })

  it("is 0 without a previous day price", () => {
    expect(dayChangePct(market("X", 0, { prevDayPx: 0 }))).toBe(0)
  })
})

describe("filterMarkets", () => {
  describe("chips", () => {
    it("all: every market, by volume descending", () => {
      expect(filter()).toEqual(["BTC", "ETH", "HYPE", "HYPE/USDC", "PURR/USDC"])
    })

    it("perps: perp markets only", () => {
      expect(filter({ chip: "perps" })).toEqual(["BTC", "ETH", "HYPE"])
    })

    it("spot: spot markets only", () => {
      expect(filter({ chip: "spot" })).toEqual(["HYPE/USDC", "PURR/USDC"])
    })

    it("favourites: the starred symbols, telling spot from perp", () => {
      expect(
        filter({ chip: "favourites", favourites: ["PURR/USDC", "HYPE"] }),
      ).toEqual(["HYPE", "PURR/USDC"])
    })

    it("favourites: empty without any", () => {
      expect(filter({ chip: "favourites" })).toEqual([])
    })
  })

  describe("search", () => {
    it("matches a case-insensitive substring of the coin", () => {
      expect(filter({ search: "hY" })).toEqual(["HYPE", "HYPE/USDC"])
      expect(filter({ search: "ur" })).toEqual(["PURR/USDC"])
    })

    it("ignores the quote of a spot pair", () => {
      expect(filter({ search: "usdc" })).toEqual([])
    })

    it("applies within the active chip", () => {
      expect(filter({ chip: "perps", search: "hype" })).toEqual(["HYPE"])
      expect(
        filter({ chip: "favourites", search: "e", favourites: ["BTC", "ETH"] }),
      ).toEqual(["ETH"])
    })

    it("trims whitespace, and an empty search matches everything", () => {
      expect(filter({ search: "  btc " })).toEqual(["BTC"])
      expect(filter({ search: "   " })).toHaveLength(MARKETS.length)
    })
  })

  describe("trending", () => {
    const movers = [
      market("UP", 2_000_000, { prevDayPx: 100, markPx: 120 }), // +20%
      market("DOWN", 3_000_000, { prevDayPx: 100, markPx: 70 }), // -30%
      market("FLAT", 9_000_000, { prevDayPx: 100, markPx: 101 }), // +1%
      // Bigger moves, but below or just at the volume threshold.
      market("THIN", TRENDING_MIN_VOLUME - 1, { prevDayPx: 1, markPx: 5 }),
      market("EDGE", TRENDING_MIN_VOLUME, { prevDayPx: 100, markPx: 150 }),
    ]

    it("needs at least $1M of 24h volume", () => {
      const result = filter({ chip: "trending" }, movers)
      expect(result).not.toContain("THIN")
      expect(result).toContain("EDGE")
    })

    it("keeps the top movers by absolute change, then sorts by volume", () => {
      expect(filter({ chip: "trending" }, movers)).toEqual([
        "FLAT",
        "DOWN",
        "UP",
        "EDGE",
      ])
    })

    it(`keeps at most ${TRENDING_LIMIT}, dropping the smallest moves`, () => {
      // MOVE1 moves 1%, ..., MOVE12 moves 12%; volume grows with the move.
      const many = Array.from({ length: TRENDING_LIMIT + 2 }, (_, i) =>
        market(`MOVE${i + 1}`, TRENDING_MIN_VOLUME * (i + 1), {
          prevDayPx: 100,
          markPx: i % 2 ? 100 - (i + 1) : 100 + (i + 1),
        }),
      )

      const result = filter({ chip: "trending" }, many)
      expect(result).toHaveLength(TRENDING_LIMIT)
      expect(result).not.toContain("MOVE1")
      expect(result).not.toContain("MOVE2")
      expect(result[0]).toBe("MOVE12")
    })

    it("searches within the trending set", () => {
      expect(filter({ chip: "trending", search: "o" }, movers)).toEqual([
        "DOWN",
      ])
    })
  })

  it("does not mutate its input", () => {
    const input = [...MARKETS]
    filter({ chip: "trending" }, input)
    filter({ chip: "all" }, input)
    expect(input).toEqual(MARKETS)
  })
})
