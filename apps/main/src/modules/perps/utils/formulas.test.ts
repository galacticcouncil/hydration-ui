import { describe, expect, it } from "vitest"

import {
  estPnl,
  freeSpotBalance,
  heldSpotBalance,
  isolatedLiquidationPrice,
  keepPositionsBuffer,
  liquidationPriceAfterOrder,
  marginRequired,
  maxSizeForSide,
  pctFromEntry,
  priceFromPct,
  removableMargin,
  sideOf,
} from "@/modules/perps/utils/formulas"

describe("maxSizeForSide", () => {
  const base = {
    maxTradeSzs: ["2.5", "1.5"] as const,
    availableToTrade: ["1000", "500"] as const,
    leverage: 10,
    price: 100,
  }

  it("reads maxTradeSzs for the side", () => {
    expect(
      maxSizeForSide({ ...base, isLong: true, fromAvailable: false }),
    ).toBe(2.5)
    expect(
      maxSizeForSide({ ...base, isLong: false, fromAvailable: false }),
    ).toBe(1.5)
  })

  it("sizes from availableToTrade × leverage / price", () => {
    expect(maxSizeForSide({ ...base, isLong: true, fromAvailable: true })).toBe(
      100,
    )
    expect(
      maxSizeForSide({ ...base, isLong: false, fromAvailable: true }),
    ).toBe(50)
  })

  it("returns 0 without a price", () => {
    expect(
      maxSizeForSide({ ...base, isLong: true, fromAvailable: true, price: 0 }),
    ).toBe(0)
  })
})

describe("isolatedLiquidationPrice", () => {
  // 1 BTC at 100k with 10k margin (10×), maxLeverage 40 → l = 0.0125
  it("long", () => {
    expect(isolatedLiquidationPrice(100_000, 10_000, 1, 1, 40)).toBeCloseTo(
      90_000 / 0.9875,
    )
  })

  it("short", () => {
    expect(isolatedLiquidationPrice(100_000, 10_000, 1, -1, 40)).toBeCloseTo(
      110_000 / 1.0125,
    )
  })

  it("returns null for no size or a non-positive price", () => {
    expect(isolatedLiquidationPrice(100, 10, 0, 1, 40)).toBeNull()
    expect(isolatedLiquidationPrice(100, 200, 1, 1, 40)).toBeNull()
  })
})

describe("liquidationPriceAfterOrder", () => {
  // Long 1 BTC at a 60k mark, maxLeverage 40 → l = 0.0125, maintenance 750
  const position = {
    szi: "1",
    positionValue: "60000",
    marginUsed: "6000",
    liquidationPx: "54683.5",
    maxLeverage: 40,
  }
  const order = {
    position,
    side: 1 as const,
    size: 0.1,
    price: 60_000,
    leverage: 10,
    maxLeverage: 40,
    cross: { accountValue: 10_000, maintenanceMargin: 750 },
  }

  it("prices a cross order together with the open position", () => {
    expect(liquidationPriceAfterOrder(order)).toBeCloseTo(
      (60_000 - 10_000 / 1.1) / 0.9875,
    )
  })

  it("gives the same price for one order as for two", () => {
    expect(liquidationPriceAfterOrder({ ...order, size: 1 })).toBeCloseTo(
      liquidationPriceAfterOrder({
        ...order,
        position: undefined,
        size: 2,
        cross: { accountValue: 10_000, maintenanceMargin: 0 },
      })!,
    )
  })

  it("moves away as a cross position is reduced, and flips with it", () => {
    expect(
      liquidationPriceAfterOrder({ ...order, side: -1, size: 0.5 }),
    ).toBeCloseTo((60_000 - 20_000) / 0.9875)
    expect(
      liquidationPriceAfterOrder({ ...order, side: -1, size: 1.5 }),
    ).toBeCloseTo((60_000 + 20_000) / 1.0125)
  })

  it("is null when the order closes the position", () => {
    expect(
      liquidationPriceAfterOrder({
        ...order,
        position: { ...position, szi: "0.3", positionValue: "18000" },
        side: -1,
        size: 0.3,
      }),
    ).toBeNull()
  })

  it("adds the order's margin to an isolated position", () => {
    expect(
      liquidationPriceAfterOrder({ ...order, size: 1, cross: null }),
    ).toBeCloseTo((60_000 - 12_000 / 2) / 0.9875)
  })

  it("keeps an isolated position's price when reducing it", () => {
    expect(
      liquidationPriceAfterOrder({
        ...order,
        side: -1,
        size: 0.5,
        cross: null,
      }),
    ).toBe(54_683.5)
  })

  it("margins only the flipped part of an isolated position", () => {
    expect(
      liquidationPriceAfterOrder({
        ...order,
        side: -1,
        size: 1.5,
        cross: null,
      }),
    ).toBeCloseTo((60_000 + 6_000) / 1.0125)
  })
})

describe("marginRequired", () => {
  it("is notional / leverage", () => {
    expect(marginRequired(2, 50, 5)).toBe(20)
  })

  it("is 0 without leverage", () => {
    expect(marginRequired(2, 50, 0)).toBe(0)
  })
})

describe("removableMargin", () => {
  it("keeps the larger of initial margin and 10% of value", () => {
    // value 1000 @ 5× → initial 200 > 100
    expect(removableMargin(500, 1000, 5)).toBe(300)
    // value 1000 @ 20× → initial 50 < 100
    expect(removableMargin(500, 1000, 20)).toBe(400)
  })

  it("floors at 0", () => {
    expect(removableMargin(150, 1000, 5)).toBe(0)
  })
})

describe("pctFromEntry / priceFromPct", () => {
  it("is the signed price change", () => {
    expect(pctFromEntry(110, 100)).toBeCloseTo(0.1)
    expect(pctFromEntry(90, 100)).toBeCloseTo(-0.1)
  })

  it("round-trips", () => {
    expect(priceFromPct(pctFromEntry(123, 100), 100)).toBeCloseTo(123)
    expect(priceFromPct(-0.25, 200)).toBe(150)
  })

  it("is 0 without an entry", () => {
    expect(pctFromEntry(100, 0)).toBe(0)
  })
})

describe("freeSpotBalance", () => {
  it("leaves out what is on hold", () => {
    expect(freeSpotBalance({ total: "13370.8", hold: "19.3" })).toBe("13351.5")
  })

  it("doesn't count portfolio margin borrowing room", () => {
    expect(
      freeSpotBalance({ total: "6845.5", hold: "-18409.8", spotHold: "0.0" }),
    ).toBe("6845.5")
    expect(
      freeSpotBalance({ total: "16454", hold: "-7501", spotHold: "1364" }),
    ).toBe("15090")
  })

  it("is 0 when the balance is borrowed", () => {
    expect(
      freeSpotBalance({ total: "-8886", hold: "-14166", spotHold: "-8886" }),
    ).toBe("0")
  })
})

describe("heldSpotBalance", () => {
  it("is never negative", () => {
    expect(heldSpotBalance({ hold: "19.3" })).toBe("19.3")
    expect(heldSpotBalance({ hold: "-7501", spotHold: "1364" })).toBe("1364")
    expect(heldSpotBalance({ hold: "-14166", spotHold: "-8886" })).toBe("0")
  })
})

describe("keepPositionsBuffer", () => {
  it("keeps nothing back without cross positions", () => {
    expect(keepPositionsBuffer("1509.79", "0")).toBe("1509.79")
    expect(keepPositionsBuffer("1509.79", "-50")).toBe("1509.79")
  })

  it("keeps back 1% of positions worth less than the balance", () => {
    expect(keepPositionsBuffer("13351", "193")).toBe("13349.07")
  })

  it("keeps back 1% of the balance under larger positions", () => {
    expect(keepPositionsBuffer("457", "9106")).toBe("452.43")
  })
})

describe("estPnl", () => {
  it("long gains when the price rises", () => {
    expect(estPnl(110, 100, 2, sideOf(true))).toBe(20)
  })

  it("short gains when the price falls", () => {
    expect(estPnl(90, 100, 2, sideOf(false))).toBe(20)
    expect(estPnl(110, 100, 2, -1)).toBe(-20)
  })
})
