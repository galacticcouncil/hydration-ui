import { describe, expect, it } from "vitest"

import { Stall } from "@/modules/strategies/looper/config/abi"

import { getStallTopUp, isDebtStall } from "./stalledDebt"

// #9 on mainnet: PRIME/HOLLAR
const LARGE = {
  debtAmount: 38_060,
  healthFactor: 1.06,
  minIntentDebt: 193.86,
  minIntentAToken: 180,
  collateralPriceUsd: 1.0789,
  debtPriceUsd: 1,
  received: 0,
}

describe("getStallTopUp", () => {
  it("asks for one swap's worth, not for the whole debt", () => {
    expect(getStallTopUp(LARGE)).toBeCloseTo(180 * 1.0789 * 1.1)
  })

  it("takes the larger of the two smallest swaps", () => {
    const input = { ...LARGE, minIntentAToken: 100 }
    expect(getStallTopUp(input)).toBeCloseTo(193.86 * 1.1)
  })

  it("values the collateral's smallest swap in the debt asset", () => {
    const input = { ...LARGE, minIntentDebt: 0, debtPriceUsd: 2 }
    expect(getStallTopUp(input)).toBeCloseTo((180 * 1.0789 * 1.1) / 2)
  })

  it("first lifts a health factor the contract can't sell at", () => {
    const input = { ...LARGE, healthFactor: 1.005 }
    const headroom = 38_060 * (1 - 1.005 / 1.01)
    expect(getStallTopUp(input)).toBeCloseTo(
      headroom + getStallTopUp({ ...LARGE, healthFactor: 1.01 }),
    )
  })

  it("never asks for more than the debt and its interest", () => {
    expect(getStallTopUp({ ...LARGE, debtAmount: 5 })).toBeCloseTo(5.05)
  })

  it("falls back to the debt's smallest swap without a price", () => {
    const input = { ...LARGE, debtPriceUsd: 0 }
    expect(getStallTopUp(input)).toBeCloseTo(193.86 * 1.1)
  })
})

describe("getStallTopUp after a transfer", () => {
  const needed = getStallTopUp(LARGE)

  it("asks only for what is missing", () => {
    expect(getStallTopUp({ ...LARGE, received: 100 })).toBeCloseTo(needed - 100)
  })

  it("asks for nothing once the amount shown has arrived, rounded down", () => {
    const received = Math.floor(needed)
    expect(getStallTopUp({ ...LARGE, received })).toBe(0)
  })

  it("never takes less than the whole debt for all of it", () => {
    const input = { ...LARGE, debtAmount: 5 }
    expect(getStallTopUp({ ...input, received: 5 })).toBeGreaterThan(0)
    expect(getStallTopUp({ ...input, received: 5.05 })).toBe(0)
  })
})

describe("isDebtStall", () => {
  it("holds only for the stops a top-up of the debt asset resolves", () => {
    const stalls = Object.values(Stall).filter((s) => typeof s === "number")
    expect(stalls.filter(isDebtStall)).toEqual([
      Stall.InsufficientHeadroom,
      Stall.TailUnfunded,
    ])
  })
})
