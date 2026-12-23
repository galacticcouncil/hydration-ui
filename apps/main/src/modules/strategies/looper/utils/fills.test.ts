import { describe, expect, it } from "vitest"

import { getFillBlock } from "@/modules/strategies/looper/utils/fills"

// trade limit 1% minus the 25 bps fill margin
const MARGIN_BPS = 75

describe("getFillBlock", () => {
  it("blames a price gap when a small probe also goes over the trade limit", () => {
    expect(
      getFillBlock(
        { rampLossBps: 400, unwindLossBps: 30 },
        { rampLossBps: 180, unwindLossBps: 10 },
        MARGIN_BPS,
      ),
    ).toEqual({ cause: "priceGap", gapPercent: 1.8 })
  })

  it("blames the size when a small probe fills", () => {
    expect(
      getFillBlock(
        { rampLossBps: 400, unwindLossBps: 30 },
        { rampLossBps: 20, unwindLossBps: 10 },
        MARGIN_BPS,
      ),
    ).toEqual({ cause: "size" })
  })

  it("doesn't block a deposit that fills", () => {
    expect(
      getFillBlock(
        { rampLossBps: 60, unwindLossBps: 75 },
        { rampLossBps: 20, unwindLossBps: 10 },
        MARGIN_BPS,
      ),
    ).toBeNull()
  })

  it("keeps the size message when the small probe finds no route", () => {
    expect(
      getFillBlock(
        { rampLossBps: Infinity, unwindLossBps: 30 },
        { rampLossBps: Infinity, unwindLossBps: 10 },
        MARGIN_BPS,
      ),
    ).toEqual({ cause: "size" })
  })
})
