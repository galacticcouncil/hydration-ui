import { describe, expect, it, vi } from "vitest"

import { selectRewardClaims } from "./WalletRewardsSection.utils"

const each = ["GDOT", "BNC", "HDX"].map((symbol) => ({ symbol, tx: symbol }))

const select = (failing: string[]) => {
  const getEach = vi.fn(async () => each)
  const claims = selectRewardClaims({
    all: "all",
    getEach,
    passes: async (tx) => !failing.includes(tx),
  })
  return { claims, getEach }
}

describe("selectRewardClaims", () => {
  it("claims everything in one call when that passes", async () => {
    const { claims, getEach } = select([])
    expect(await claims).toEqual({ txs: ["all"], skipped: [] })
    expect(getEach).not.toHaveBeenCalled()
  })

  it("leaves out and names only the reward that fails", async () => {
    const { claims } = select(["all", "BNC"])
    expect(await claims).toEqual({ txs: ["GDOT", "HDX"], skipped: ["BNC"] })
  })

  it("claims nothing when every reward fails", async () => {
    const { claims } = select(["all", "GDOT", "BNC", "HDX"])
    expect(await claims).toEqual({ txs: [], skipped: ["GDOT", "BNC", "HDX"] })
  })
})
