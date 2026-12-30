import { describe, expect, it } from "vitest"

import {
  hasOtherParts,
  toPnlSum,
  toTotalPnl,
} from "@/modules/strategies/looper/utils/totalPnl"

const totalOf = (
  realized: ReturnType<typeof toPnlSum>,
  rewards = toPnlSum(0),
) => toTotalPnl({ pnl: toPnlSum(5), realized, rewards })

describe("hasOtherParts", () => {
  it("is off when the PnL is all there is", () => {
    expect(hasOtherParts(totalOf(toPnlSum(0)))).toBe(false)
  })

  it("is on with a realized PnL or rewards, or when one couldn't be read", () => {
    expect(hasOtherParts(totalOf(toPnlSum(-0.13)))).toBe(true)
    expect(hasOtherParts(totalOf(toPnlSum(0), toPnlSum(2)))).toBe(true)
    expect(hasOtherParts(totalOf(toPnlSum(null)))).toBe(true)
  })

  it("waits for a part that is still loading", () => {
    expect(hasOtherParts(totalOf(toPnlSum(null, { isLoading: true })))).toBe(
      false,
    )
  })
})
