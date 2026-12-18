import { describe, expect, it } from "vitest"

import {
  getOrderStatusKind,
  getOrderTrigger,
  isMarketOrderType,
} from "@/modules/perps/utils/orders"

describe("getOrderStatusKind", () => {
  it("keeps the five plain statuses", () => {
    expect(getOrderStatusKind("open")).toBe("open")
    expect(getOrderStatusKind("filled")).toBe("filled")
    expect(getOrderStatusKind("canceled")).toBe("canceled")
    expect(getOrderStatusKind("triggered")).toBe("triggered")
    expect(getOrderStatusKind("rejected")).toBe("rejected")
  })

  it("folds rejection reasons into rejected", () => {
    expect(getOrderStatusKind("badAloPxRejected")).toBe("rejected")
    expect(getOrderStatusKind("iocCancelRejected")).toBe("rejected")
    expect(getOrderStatusKind("perpMarginRejected")).toBe("rejected")
  })

  it("folds cancel reasons into canceled", () => {
    expect(getOrderStatusKind("marginCanceled")).toBe("canceled")
    expect(getOrderStatusKind("siblingFilledCanceled")).toBe("canceled")
    expect(getOrderStatusKind("scheduledCancel")).toBe("canceled")
    expect(getOrderStatusKind("internalCancel")).toBe("canceled")
  })
})

describe("getOrderTrigger", () => {
  const order = { isTrigger: true, triggerPx: "59574.0" }

  it("reads the direction from the condition and the price from triggerPx", () => {
    expect(
      getOrderTrigger({ ...order, triggerCondition: "Price below 59574" }),
    ).toEqual({ isAbove: false, price: 59574 })
    expect(
      getOrderTrigger({ ...order, triggerCondition: "Price above 59574" }),
    ).toEqual({ isAbove: true, price: 59574 })
  })

  it("is null for plain orders", () => {
    expect(
      getOrderTrigger({
        isTrigger: false,
        triggerPx: "0.0",
        triggerCondition: "N/A",
      }),
    ).toBeNull()
  })
})

describe("isMarketOrderType", () => {
  it("tells market triggers from limit ones", () => {
    expect(isMarketOrderType("Market")).toBe(true)
    expect(isMarketOrderType("Stop Market")).toBe(true)
    expect(isMarketOrderType("Take Profit Market")).toBe(true)
    expect(isMarketOrderType("Limit")).toBe(false)
    expect(isMarketOrderType("Stop Limit")).toBe(false)
  })
})
