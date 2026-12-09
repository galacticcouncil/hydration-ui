import { describe, expect, it, vi } from "vitest"

import {
  findLoopGroup,
  getLoopSlug,
  isCustomLoop,
  LOOP_GROUPS,
} from "@/modules/strategies/multiply/config/pairs"
import { getLoopsToRestore } from "@/modules/strategies/multiply/utils/loops"

// pairs.ts reads the factory address from the env at import
vi.mock("@/config/env", () => ({ ENV: {} }))

describe("loop groups", () => {
  it("puts every pair in at most one group", () => {
    const seen = new Set<string>()
    for (const g of LOOP_GROUPS)
      for (const c of g.collaterals)
        for (const d of g.debts) {
          expect(seen.has(`${c}-${d}`)).toBe(false)
          seen.add(`${c}-${d}`)
        }
  })

  it("finds the group of a pair, in either direction", () => {
    // ETH / Wormhole USDT
    expect(findLoopGroup("34", "23")?.slug).toBe("crypto-bull")
    expect(findLoopGroup("23", "34")?.slug).toBe("crypto-bear")
    // Asset Hub USDT is no group's debt
    expect(findLoopGroup("34", "10")).toBeUndefined()
  })

  it("keeps preset slugs, groups its other pairs, and leaves the rest custom", () => {
    expect(getLoopSlug("15", "5")).toBe("vdot-dot")
    expect(getLoopSlug("34", "23")).toBe("crypto-bull-34-23")
    expect(getLoopSlug("34", "10")).toBe("custom-34-10")
  })

  it("never restores a group pair as a custom loop", () => {
    const pair = (c: string, d: string) => ({
      slug: getLoopSlug(c, d),
      collateralAssetId: c,
      debtAssetId: d,
    })
    expect(
      getLoopsToRestore([pair("34", "23"), pair("34", "10")], [], isCustomLoop),
    ).toEqual([{ collateralAssetId: "34", debtAssetId: "10" }])
  })
})
