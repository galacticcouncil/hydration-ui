import { describe, expect, it } from "vitest"

import { getFillBlock } from "@/modules/strategies/looper/utils/fills"

const MAX_LIMIT = 5
const fills = { rampLossBps: 20, unwindLossBps: 10 }

describe("getFillBlock", () => {
  it("blames a price gap when a small probe also goes over the trade limit", () => {
    expect(
      getFillBlock(
        { rampLossBps: 82, unwindLossBps: 30 },
        { rampLossBps: 82, unwindLossBps: 10 },
        100,
        MAX_LIMIT,
      ),
    ).toEqual({ cause: "priceGap", neededLimit: 1.1 })
  })

  it("blames the size when a small probe fills", () => {
    expect(
      getFillBlock(
        { rampLossBps: 195.4, unwindLossBps: 30 },
        fills,
        100,
        MAX_LIMIT,
      ),
    ).toEqual({ cause: "size", neededLimit: 2.3 })
  })

  it("counts the closing swap when it loses more", () => {
    expect(
      getFillBlock(
        { rampLossBps: 30, unwindLossBps: 250 },
        fills,
        200,
        MAX_LIMIT,
      )?.neededLimit,
    ).toBe(2.8)
  })

  it("doesn't block a deposit that fills", () => {
    // 1% minus the 25 bps fill margin
    expect(
      getFillBlock(
        { rampLossBps: 60, unwindLossBps: 75 },
        fills,
        100,
        MAX_LIMIT,
      ),
    ).toBeNull()
  })

  it("stops blocking at the limit it asks for", () => {
    for (let loss = 76; loss <= 475; loss += 0.7) {
      const full = { rampLossBps: loss, unwindLossBps: 10 }
      const needed = getFillBlock(full, fills, 100, MAX_LIMIT)?.neededLimit
      expect(needed).toBeTypeOf("number")
      expect(
        getFillBlock(full, fills, Math.round(needed! * 100), MAX_LIMIT),
      ).toBeNull()
    }
  })

  it("asks for no limit above the highest one", () => {
    const at = (rampLossBps: number) =>
      getFillBlock({ rampLossBps, unwindLossBps: 10 }, fills, 200, MAX_LIMIT)
        ?.neededLimit

    expect(at(475)).toBe(5)
    expect(at(476)).toBeNull()
  })

  it("has no limit to ask for without a route", () => {
    const noRoute = { rampLossBps: Infinity, unwindLossBps: 10 }

    expect(getFillBlock(noRoute, noRoute, 200, MAX_LIMIT)).toEqual({
      cause: "size",
      neededLimit: null,
    })
  })
})
