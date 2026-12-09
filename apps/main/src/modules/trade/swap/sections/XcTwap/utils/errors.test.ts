import { describe, expect, it } from "vitest"

import {
  getXcSwapError,
  getXcTwapErrorView,
  isStaleEstimateError,
  XC_TWAP_NO_ERRORS,
} from "@/modules/trade/swap/sections/XcTwap/utils/errors"

describe("getXcTwapErrorView", () => {
  it("shows nothing without errors", () => {
    expect(getXcTwapErrorView([])).toEqual(XC_TWAP_NO_ERRORS)
  })

  it("puts a router rejection on the recipient", () => {
    expect(getXcTwapErrorView(["RecipientRejected"])).toEqual({
      ...XC_TWAP_NO_ERRORS,
      recipient: "recipientRejected",
    })
  })

  it("blocks with the unpriced alert", () => {
    expect(getXcTwapErrorView(["Unpriced"]).alert).toBe("unpriced")
  })

  it("puts an existential-deposit error on the amount", () => {
    expect(getXcTwapErrorView(["BelowExistentialDeposit"]).sellAmount).toBe(
      "belowEd",
    )
  })

  it("prefers the minimum budget when the order is also too small", () => {
    expect(
      getXcTwapErrorView(["BelowExistentialDeposit", "OrderTooSmall"]),
    ).toEqual({ ...XC_TWAP_NO_ERRORS, sellAmount: "minBudget" })
  })

  it.each([
    "MinDeliveryBelowRouteMin",
    "InvalidPeriod",
    "InvalidTranches",
    "WethTwap",
    "InvalidRefundAddress",
  ] as const)("treats %s as a failed estimate", (error) => {
    expect(getXcTwapErrorView([error])).toEqual({
      ...XC_TWAP_NO_ERRORS,
      alert: "estimateFailed",
    })
  })

  it("blocks a short TWAP during a gas spike", () => {
    expect(getXcTwapErrorView(["GasSpike", "InvalidPeriod"]).alert).toBe(
      "gasSpike",
    )
  })

  it("prefers unpriced over a generic failure", () => {
    expect(getXcTwapErrorView(["InvalidPeriod", "Unpriced"]).alert).toBe(
      "unpriced",
    )
  })

  it("keeps field errors next to an alert", () => {
    expect(getXcTwapErrorView(["RecipientRejected", "Unpriced"])).toEqual({
      ...XC_TWAP_NO_ERRORS,
      recipient: "recipientRejected",
      alert: "unpriced",
    })
  })

  it("turns a thrown estimate into the failed alert only", () => {
    expect(getXcTwapErrorView(["RecipientRejected"], true)).toEqual({
      ...XC_TWAP_NO_ERRORS,
      alert: "estimateFailed",
    })
  })
})

describe("getXcSwapError", () => {
  it("is null without errors", () => {
    expect(getXcSwapError([])).toBeNull()
  })

  it.each([
    ["RecipientRejected", "recipientRejected"],
    ["InvalidRefundAddress", "invalidRefundAddress"],
    ["Unpriced", "unpriced"],
    ["GasSpike", "gasSpike"],
    ["BelowExistentialDeposit", "belowEd"],
    ["OrderTooSmall", "orderTooSmall"],
  ] as const)("maps %s to %s", (error, expected) => {
    expect(getXcSwapError([error])).toBe(expected)
  })

  it("treats a TWAP-only error as a failed estimate", () => {
    expect(getXcSwapError(["InvalidTranches"])).toBe("estimateFailed")
  })

  it("puts the refund address before what the user can fix in the form", () => {
    expect(
      getXcSwapError([
        "OrderTooSmall",
        "RecipientRejected",
        "InvalidRefundAddress",
      ]),
    ).toBe("invalidRefundAddress")
  })

  it("puts an unpriced destination before the recipient and amount", () => {
    expect(getXcSwapError(["OrderTooSmall", "Unpriced"])).toBe("unpriced")
  })

  it("puts the recipient before the amount", () => {
    expect(getXcSwapError(["OrderTooSmall", "RecipientRejected"])).toBe(
      "recipientRejected",
    )
  })
})

describe("isStaleEstimateError", () => {
  it("spots buildCall's stale relay ceiling", () => {
    expect(
      isStaleEstimateError(
        new Error("Relay fee rose past the order; estimate again"),
      ),
    ).toBe(true)
  })

  it("ignores other errors", () => {
    expect(isStaleEstimateError(new Error("Request timed out"))).toBe(false)
    expect(isStaleEstimateError("estimate again")).toBe(false)
  })
})
