import { describe, expect, it } from "vitest"

import {
  getMinDelivery,
  getPayoutCount,
  getPayoutFrequencies,
  getYouReceive,
  resolvePayoutEvery,
} from "@/modules/trade/swap/sections/XcTwap/utils/payout"

describe("getPayoutFrequencies", () => {
  const shape = (tranches: number) =>
    getPayoutFrequencies(tranches).map((o) => [
      o.choice,
      o.everyNOrders,
      o.payouts,
    ])

  it("offers the same shares for any count, the last payout partial", () => {
    expect(shape(309)).toEqual([
      ["order", 1, 309],
      [10, 31, 10],
      [25, 78, 4],
      [50, 155, 2],
      ["end", "end", 1],
    ])
  })

  it("hides shares that round far off their label", () => {
    // 50% of 3 is 2 orders (67%); 10% and 25% collapse into every order
    expect(shape(3)).toEqual([
      ["order", 1, 3],
      ["end", "end", 1],
    ])
  })

  it("keeps shares that round exactly", () => {
    expect(shape(20)).toEqual([
      ["order", 1, 20],
      [10, 2, 10],
      [25, 5, 4],
      [50, 10, 2],
      ["end", "end", 1],
    ])
  })
})

describe("resolvePayoutEvery", () => {
  it("rounds a share up to whole orders", () => {
    expect(resolvePayoutEvery(10, 309)).toBe(31)
    expect(resolvePayoutEvery("order", 309)).toBe(1)
  })

  it("is the end when a share rounds far off its label", () => {
    expect(resolvePayoutEvery(50, 3)).toBe("end")
    expect(resolvePayoutEvery(25, 5)).toBe("end")
  })

  it("is the end when N reaches the order count", () => {
    expect(resolvePayoutEvery(50, 1)).toBe("end")
    expect(resolvePayoutEvery("order", 1)).toBe("end")
  })
})

describe("getMinDelivery", () => {
  it("never goes under the route minimum at the end", () => {
    expect(
      getMinDelivery({
        payoutEvery: "end",
        amountOut: 0n,
        tranches: 3,
        routeMin: 6_400n,
      }),
    ).toBe(6_400n)
  })

  it("is the whole amount at the end", () => {
    expect(
      getMinDelivery({
        payoutEvery: "end",
        amountOut: 1_000n,
        tranches: 10,
        routeMin: 300n,
      }),
    ).toBe(1_000n)
  })

  it("is N orders' worth of output", () => {
    expect(
      getMinDelivery({
        payoutEvery: 4,
        amountOut: 1_000n,
        tranches: 10,
        routeMin: 300n,
      }),
    ).toBe(400n)
  })

  it("never goes below the route minimum", () => {
    expect(
      getMinDelivery({
        payoutEvery: 2,
        amountOut: 1_000n,
        tranches: 10,
        routeMin: 300n,
      }),
    ).toBe(300n)
  })

  it("follows N when there is no route minimum (NEAR)", () => {
    expect(
      getMinDelivery({
        payoutEvery: 1,
        amountOut: 1_000n,
        tranches: 10,
        routeMin: 0n,
      }),
    ).toBe(100n)
  })
})

describe("getPayoutCount", () => {
  it("rounds up", () => {
    expect(getPayoutCount(1_000n, 300n)).toBe(4)
    expect(getPayoutCount(1_000n, 250n)).toBe(4)
  })

  it("is one payout at the end", () => {
    expect(getPayoutCount(1_000n, 1_000n)).toBe(1)
  })

  it("is 0 without a minimum delivery", () => {
    expect(getPayoutCount(1_000n, 0n)).toBe(0)
  })
})

describe("getYouReceive", () => {
  it("subtracts the payout fees", () => {
    expect(getYouReceive(1_000n, 4, 20n)).toBe(920n)
  })

  it("is the full amount with no payout fee (NEAR)", () => {
    expect(getYouReceive(1_000n, 10, 0n)).toBe(1_000n)
  })

  it("never goes below 0", () => {
    expect(getYouReceive(50n, 4, 20n)).toBe(0n)
  })
})
