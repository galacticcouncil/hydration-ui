import { describe, expect, it } from "vitest"

import { earnedSinceWithdrawal, type HodlarFlow } from "./earnings"

const unit = 10n ** 18n
const flow = (
  block: number,
  shares: bigint,
  value: bigint,
  request = false,
): HodlarFlow => ({ block: BigInt(block), index: 0, shares, value, request })

describe("HODLAR earnings since the last withdrawal", () => {
  it("counts every deposit when the holder never withdrew", () => {
    const flows = [
      flow(10, 100n * unit, 100n * unit),
      flow(20, 50n * unit, 55n * unit),
    ]
    expect(
      earnedSinceWithdrawal(flows, 150n * unit, 12n * unit, 10n * unit),
    ).toEqual({ earned: 25n * unit, sinceWithdrawal: false })
  })

  it("restarts at the last request and values the remainder at its price", () => {
    const flows = [
      flow(10, 100n * unit, 100n * unit),
      flow(30, 40n * unit, 44n * unit, true),
      flow(20, 20n * unit, 21n * unit, true),
      flow(40, 10n * unit, (115n * unit) / 10n),
    ]
    expect(
      earnedSinceWithdrawal(flows, 50n * unit, 12n * unit, 10n * unit),
    ).toEqual({ earned: (45n * unit) / 10n, sinceWithdrawal: true })
  })

  it("orders flows in one block by log index", () => {
    const request = { ...flow(30, 40n * unit, 44n * unit, true), index: 2 }
    const deposit = { ...flow(30, 10n * unit, 11n * unit), index: 1 }
    expect(
      earnedSinceWithdrawal(
        [request, deposit],
        70n * unit,
        12n * unit,
        10n * unit,
      ),
    ).toEqual({ earned: 7n * unit, sinceWithdrawal: true })
  })

  it("treats transfers as flows at the price of their block", () => {
    const flows = [
      flow(10, 100n * unit, 100n * unit),
      flow(20, 30n * unit, 33n * unit),
      flow(30, -20n * unit, -23n * unit),
    ]
    expect(
      earnedSinceWithdrawal(flows, 110n * unit, 12n * unit, 10n * unit),
    ).toEqual({ earned: 22n * unit, sinceWithdrawal: false })
  })

  it("earns nothing after a full exit", () => {
    const flows = [
      flow(10, 5n * unit, 5n * unit),
      flow(20, 5n * unit, 6n * unit, true),
    ]
    expect(earnedSinceWithdrawal(flows, 0n, 12n * unit, 10n * unit)).toEqual({
      earned: 0n,
      sinceWithdrawal: true,
    })
  })

  it("refuses history that does not explain the balance", () => {
    expect(earnedSinceWithdrawal([], 1n, unit, unit)).toBeNull()
    expect(earnedSinceWithdrawal([flow(10, 5n, 5n)], 4n, unit, unit)).toBeNull()
  })

  it("floors rounding dust at zero", () => {
    expect(earnedSinceWithdrawal([flow(10, 3n, 4n)], 3n, 10n, 9n)).toEqual({
      earned: 0n,
      sinceWithdrawal: false,
    })
  })
})
