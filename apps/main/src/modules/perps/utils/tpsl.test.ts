import { describe, expect, it } from "vitest"

import {
  formatPctInput,
  getTpslCta,
  getTpslPlan,
  getTpslSliderMax,
  hasTpslChanges,
  isOrderGoneError,
  pctFromSlider,
  roundPerpPrice,
  sliderFromPct,
  tpslDirection,
} from "@/modules/perps/utils/tpsl"

describe("tpslDirection", () => {
  it("is up for a long's TP and a short's SL", () => {
    expect(tpslDirection("tp", true)).toBe(1)
    expect(tpslDirection("sl", false)).toBe(1)
  })

  it("is down for a long's SL and a short's TP", () => {
    expect(tpslDirection("sl", true)).toBe(-1)
    expect(tpslDirection("tp", false)).toBe(-1)
  })
})

describe("getTpslSliderMax", () => {
  it("reaches 20% for TP whatever the liquidation price", () => {
    expect(getTpslSliderMax("tp", true, 100, 99)).toBe(20)
  })

  it("stops SL at the liquidation distance", () => {
    expect(getTpslSliderMax("sl", true, 100, 95)).toBeCloseTo(5)
    expect(getTpslSliderMax("sl", false, 100, 108)).toBeCloseTo(8)
  })

  it("caps SL at 20%", () => {
    expect(getTpslSliderMax("sl", true, 100, 50)).toBe(20)
  })

  it("uses the cap with no liquidation price, or one past entry", () => {
    expect(getTpslSliderMax("sl", true, 100, null)).toBe(20)
    expect(getTpslSliderMax("sl", true, 100, 101)).toBe(20)
  })
})

describe("slider ↔ % from entry", () => {
  it("flips signs for the side", () => {
    expect(pctFromSlider("tp", true, 5)).toBe(5)
    expect(pctFromSlider("sl", true, 5)).toBe(-5)
    expect(pctFromSlider("tp", false, 5)).toBe(-5)
    expect(pctFromSlider("sl", false, 5)).toBe(5)
  })

  it("pins values past the range at the ends", () => {
    expect(sliderFromPct("tp", true, 35, 20)).toBe(20)
    expect(sliderFromPct("tp", true, -3, 20)).toBe(0)
    expect(sliderFromPct("sl", false, 4, 12)).toBe(4)
    expect(sliderFromPct("sl", true, -15, 12)).toBe(12)
  })
})

describe("roundPerpPrice", () => {
  it("keeps 5 significant figures", () => {
    expect(roundPerpPrice(80123.456, 5)).toBe("80123")
    expect(roundPerpPrice(1.234567, 2)).toBe("1.2346")
  })

  it("keeps at most 6 − szDecimals decimals", () => {
    expect(roundPerpPrice(0.00348312, 0)).toBe("0.003483")
    expect(roundPerpPrice(0.1234567, 4)).toBe("0.12")
  })

  it("is empty for nothing to round", () => {
    expect(roundPerpPrice(0, 2)).toBe("")
    expect(roundPerpPrice(-5, 2)).toBe("")
  })
})

describe("formatPctInput", () => {
  it("signs gains and rounds to 2 decimals", () => {
    expect(formatPctInput(6.8812)).toBe("+6.88")
    expect(formatPctInput(-3.8)).toBe("-3.8")
    expect(formatPctInput(0.001)).toBe("0")
  })
})

describe("getTpslCta", () => {
  const entire = {
    scope: "entire" as const,
    size: 0,
    positionSize: 0.05,
    mark: 75000,
    isLong: true,
    tp: 80000,
    sl: null,
    hasChanges: true,
  }

  it("offers the review with one valid side", () => {
    expect(getTpslCta(entire)).toBe("review")
    expect(getTpslCta({ ...entire, tp: null, sl: 72000 })).toBe("review")
  })

  it("rejects sides on the wrong side of mark", () => {
    expect(getTpslCta({ ...entire, tp: 74000 })).toBe("invalidTpsl")
    expect(getTpslCta({ ...entire, sl: 76000 })).toBe("invalidTpsl")
    expect(getTpslCta({ ...entire, isLong: false })).toBe("invalidTpsl")
  })

  it("checks a partial size first", () => {
    const partial = { ...entire, scope: "partial" as const, tp: null }
    expect(getTpslCta(partial)).toBe("enterSize")
    expect(getTpslCta({ ...partial, size: 0.06 })).toBe("exceedsPosition")
    expect(getTpslCta({ ...partial, size: 0.0001 })).toBe("minimum")
    expect(getTpslCta({ ...partial, size: 0.01, hasChanges: false })).toBe(
      "enterTpsl",
    )
  })

  it("allows clearing an existing side, and nothing else empty", () => {
    expect(getTpslCta({ ...entire, tp: null })).toBe("review")
    expect(getTpslCta({ ...entire, tp: null, hasChanges: false })).toBe(
      "enterTpsl",
    )
  })

  it("has nothing to review when nothing changed", () => {
    expect(getTpslCta({ ...entire, hasChanges: false })).toBe("noChanges")
  })
})

describe("getTpslPlan", () => {
  const existing = {
    tp: { oid: 1, triggerPx: "80000", limitPx: null },
    sl: { oid: 2, triggerPx: "72000", limitPx: "71900" },
  }
  const none = { tp: null, sl: null }
  const tp = { triggerPx: "80000", limitPx: null }
  const sl = { triggerPx: "72000", limitPx: "71900" }

  it("leaves unchanged sides alone", () => {
    const plan = getTpslPlan("entire", existing, { tp, sl })
    expect(plan).toEqual({ place: {}, cancel: [] })
    expect(hasTpslChanges(plan)).toBe(false)
  })

  it("compares prices as numbers", () => {
    expect(
      getTpslPlan("entire", existing, {
        tp: { triggerPx: "80000.0", limitPx: null },
        sl,
      }),
    ).toEqual({ place: {}, cancel: [] })
  })

  it("places a changed side and cancels its old order", () => {
    const next = { triggerPx: "82000", limitPx: null }
    expect(getTpslPlan("entire", existing, { tp: next, sl })).toEqual({
      place: { tp: next },
      cancel: [{ kind: "tp", oid: 1 }],
    })
  })

  it("treats a new or dropped limit as a change", () => {
    const market = { triggerPx: "72000", limitPx: null }
    expect(getTpslPlan("entire", existing, { tp, sl: market })).toEqual({
      place: { sl: market },
      cancel: [{ kind: "sl", oid: 2 }],
    })
  })

  it("cancels a cleared side", () => {
    const plan = getTpslPlan("entire", existing, { tp: null, sl })
    expect(plan).toEqual({ place: {}, cancel: [{ kind: "tp", oid: 1 }] })
    expect(hasTpslChanges(plan)).toBe(true)
  })

  it("places new sides with nothing to cancel", () => {
    expect(getTpslPlan("entire", none, { tp, sl: null })).toEqual({
      place: { tp },
      cancel: [],
    })
  })

  it("never cancels the whole-position orders for a partial TP/SL", () => {
    expect(getTpslPlan("partial", existing, { tp, sl: null })).toEqual({
      place: { tp },
      cancel: [],
    })
  })
})

describe("isOrderGoneError", () => {
  it("matches Hyperliquid's message", () => {
    expect(
      isOrderGoneError(
        "cancel 0: Order was never placed, already canceled, or filled. asset=0",
      ),
    ).toBe(true)
    expect(isOrderGoneError("Insufficient margin")).toBe(false)
  })
})
