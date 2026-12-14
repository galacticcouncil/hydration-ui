import { describe, expect, it } from "vitest"

import {
  getPayoutOptions,
  getSelectedPayout,
  getYouReceive,
} from "@/modules/trade/swap/sections/XcTwap/utils/payout"

// The hard floor is about 25% under the expected output
const estimate = (tranches: number, routeMin = 300n) => ({
  amountOut: BigInt(tranches) * 1_000n,
  minAmountOut: BigInt(tranches) * 750n,
  tranches,
  destination: { routeMin },
})

describe("getPayoutOptions", () => {
  const shape = (tranches: number) =>
    getPayoutOptions(estimate(tranches)).map((o) => [
      o.choice,
      o.everyNOrders,
      o.payouts,
    ])

  it("expects a batch before its share of the orders", () => {
    expect(shape(100)).toEqual([
      ["order", 1, 100],
      [10, 8, 13],
      [25, 18, 6],
      [50, 36, 3],
      [100, 72, 2],
    ])
  })

  it("pays once, at the end, for a few orders", () => {
    expect(shape(3)).toEqual([
      ["order", 1, 3],
      [50, 2, 2],
      [100, 3, 1],
    ])
  })

  it.each([2, 3, 4, 7, 10, 53, 309])(
    "reaches every batch of %i orders within its share, even at the floor",
    (tranches) => {
      for (const { choice, minDelivery } of getPayoutOptions(
        estimate(tranches),
      )) {
        if (choice === "order") continue
        const maxOrders = BigInt(Math.ceil((tranches * choice) / 100))
        expect(minDelivery).toBeLessThanOrEqual(maxOrders * 750n)
      }
    },
  )

  it("leaves every order to the route minimum", () => {
    expect(getPayoutOptions(estimate(10))[0]?.minDelivery).toBeUndefined()
  })

  it("skips batches the route minimum already covers", () => {
    expect(getPayoutOptions(estimate(4, 1_500n)).map((o) => o.choice)).toEqual([
      "order",
      100,
    ])
  })

  it("offers only every order without an amount", () => {
    expect(
      getPayoutOptions({ ...estimate(10), amountOut: 0n, minAmountOut: 0n }),
    ).toHaveLength(1)
  })
})

describe("getSelectedPayout", () => {
  it("is the chosen option", () => {
    expect(getSelectedPayout(estimate(100), 25).minDelivery).toBe(17_812n)
  })

  it("is every order by default", () => {
    expect(getSelectedPayout(estimate(100), "order").choice).toBe("order")
  })

  it("is the next smaller batch when the choice isn't offered", () => {
    // 50% of 9 orders leads to as many payouts as 25%
    expect(getPayoutOptions(estimate(9)).map((o) => o.choice)).toEqual([
      "order",
      25,
      100,
    ])
    expect(getSelectedPayout(estimate(9), 50).choice).toBe(25)
    expect(getSelectedPayout(estimate(3), 10).choice).toBe("order")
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
