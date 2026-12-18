import { describe, expect, it } from "vitest"

import {
  availableCapacity,
  depositLimit,
  hodlarPrice,
  minimumShares,
  sharesFor,
  valueOf,
} from "./quote"

describe("HODLAR Direct quotes", () => {
  it("tracks the active ratio without intermediate price rounding", () => {
    const unit = 10n ** 18n
    expect(hodlarPrice(0n, 0n)).toBe(unit)
    expect(sharesFor(unit, 0n, 0n)).toBe(unit)
    expect(sharesFor(10n, 11n, 7n)).toBe(6n)
    expect(valueOf(6n, 11n, 7n)).toBe(9n)
    expect(valueOf(unit, 12n * unit, 10n * unit)).toBe((12n * unit) / 10n)
    expect(sharesFor(11n * unit, 11n * unit, 7n * unit)).toBe(7n * unit)
  })
  it("counts queued claims against the cap and floors remaining capacity at zero", () => {
    expect(availableCapacity(500n, 300n, 100n)).toBe(100n)
    expect(availableCapacity(500n, 500n, 1n)).toBe(0n)
  })
  it("rounds stable capacity down to six decimals and limits HOLLAR to debt", () => {
    const room = 1500000000000999999n
    expect(depositLimit(room, 6)).toBe(1500000n)
    expect(depositLimit(room, 18, 0n)).toBe(0n)
    expect(depositLimit(room, 18, 100n)).toBe(100n)
    expect(depositLimit(room, 18, 2n * room)).toBe(room)
  })
  it("never permits more than one basis point of issuance drift", () => {
    expect(minimumShares(10001n)).toBe(10000n)
    expect(minimumShares(1n)).toBe(1n)
  })
})
