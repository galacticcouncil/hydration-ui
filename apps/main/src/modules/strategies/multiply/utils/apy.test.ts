import { describe, expect, it } from "vitest"

import { latestFileSchema } from "@/api/rewardsDistributor.utils"
import { type ReserveApy } from "@/modules/money-market/apy/effectiveApy"
import {
  getPositionSupplyApy,
  withLoopProgramIncentive,
} from "@/modules/strategies/multiply/utils/apy"

const HUSDC = "0x000000000000000000000000000000010000006e"
const USDC = "0x0000000000000000000000000000000100000016"
const HOLLAR = "0x0000000000000000000000000000000100000222"

// 1 PRIME a day at $1, shared over $365 of HUSDC: 100% a year
const LATEST = latestFileSchema.parse({
  format: "hydration-rewards-latest/1",
  asOf: { hour: 1794902400, block: 4385, blockTime: 1794902556 },
  reward: {
    symbol: "PRIME",
    address: "0x000000000000000000000000000000010000002b",
    decimals: 6,
  },
  program: { name: "test", sha256: "0x00", maxHollarDebtUsd: "5.00" },
  assets: { HUSDC: { budgetPerDay: "1000000", eligibleUsd: "365" } },
  accounts: {},
  latestTree: null,
})

const BASE: ReserveApy = {
  supply: {
    status: "known",
    total: "0.02",
    parts: [{ kind: "base", rate: "0.02" }],
  },
}

const loop = { collateral: HUSDC, debt: USDC, hollar: HOLLAR, latest: LATEST }

describe("withLoopProgramIncentive", () => {
  it("adds the collateral's PRIME rate to the supply of a loop that qualifies", () => {
    expect(
      withLoopProgramIncentive(BASE, { ...loop, rewardPriceUsd: "1" }),
    ).toEqual({
      supply: {
        status: "known",
        total: "1.02",
        parts: [
          { kind: "base", rate: "0.02" },
          { kind: "incentive", assetId: "43", rate: "1" },
        ],
      },
    })
  })

  it("leaves the supply alone for a loop that borrows HOLLAR", () => {
    expect(
      withLoopProgramIncentive(BASE, {
        ...loop,
        debt: HOLLAR,
        rewardPriceUsd: "1",
      }),
    ).toBe(BASE)
  })
})

describe("getPositionSupplyApy", () => {
  const rates = { supplyApy: 1.02, supplyApyWithoutProgram: 0.02 }

  it("is the supply rate without the program for a position the program excludes", () => {
    expect(
      getPositionSupplyApy(rates, {
        kind: "notEarning",
        reason: "hollar_debt",
      }),
    ).toBe(0.02)
  })

  it.each([
    ["earning", { kind: "earning" } as const],
    ["waiting for its first snapshot", { kind: "pendingSnapshot" } as const],
    ["of unknown status", undefined],
  ])("is the loop's supply rate for a position %s", (_, status) => {
    expect(getPositionSupplyApy(rates, status)).toBe(1.02)
  })
})
