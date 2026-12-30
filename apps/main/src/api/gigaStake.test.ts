import { describe, expect, it, vi } from "vitest"

import { canAllocateRewardPool } from "@/api/gigaStake"

vi.mock("@galacticcouncil/web3-connect", () => ({}))
vi.mock("@/api/democracy", () => ({}))
vi.mock("@/providers/rpcProvider", () => ({}))

describe("canAllocateRewardPool", () => {
  it.each([
    ["Approved", true],
    ["Rejected", true],
    ["Ongoing", false],
    ["Cancelled", false],
    ["TimedOut", false],
    ["Killed", false],
  ] as const)("%s -> %s", (status, expected) => {
    expect(canAllocateRewardPool(status)).toBe(expected)
  })
})
