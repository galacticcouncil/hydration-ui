import { describe, expect, it } from "vitest"

import {
  findLoopGroup,
  getLooperMode,
  getLoopSlug,
  isCustomLoop,
  isSimpleLoop,
  LOOP_GROUPS,
} from "@/modules/strategies/multiply/config/pairs"
import { getLoopsToRestore } from "@/modules/strategies/multiply/utils/loops"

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

describe("looper mode", () => {
  it("is simple on mainnet and advanced on a fork", () => {
    expect(getLooperMode(false)).toBe("simple")
    expect(getLooperMode(true)).toBe("advanced")
  })

  it("offers only the four simple loops in simple mode", () => {
    const simple = LOOP_GROUPS.filter((g) =>
      isSimpleLoop(g.collaterals[0]!, g.debts[0]!),
    ).map((g) => g.slug)
    expect(simple).toEqual(["vdot-dot", "prime-hollar", "husdt-wh", "husdc-wh"])
    // both Wormhole stables are valid debts for hUSDT and hUSDC
    for (const slug of ["husdt-wh", "husdc-wh"]) {
      const g = LOOP_GROUPS.find((x) => x.slug === slug)!
      for (const d of g.debts)
        expect(isSimpleLoop(g.collaterals[0]!, d)).toBe(true)
    }
  })
})
