import { describe, expect, it } from "vitest"

import { bySearchMatch } from "./sort"

const asset = (symbol: string, name: string) => ({ symbol, name })

const rank = (assets: ReturnType<typeof asset>[], search: string) =>
  [...assets].sort(bySearchMatch(search)).map((a) => a.symbol)

describe("bySearchMatch", () => {
  it("puts the closest symbol first, whatever its case", () => {
    const assets = [
      asset("GIGADOT", "GIGADOT"),
      asset("vDOT", "Voucher DOT"),
      asset("DOT", "Polkadot"),
    ]
    expect(rank(assets, "dot")).toEqual(["DOT", "vDOT", "GIGADOT"])
  })

  it("puts a symbol match above a name match", () => {
    const assets = [asset("DOT", "Polkadot"), asset("POLKA", "Other")]
    expect(rank(assets, "polka")).toEqual(["POLKA", "DOT"])
  })

  it("ranks by name when no symbol matches", () => {
    const assets = [asset("WETH", "Wrapped Ether"), asset("XYZ", "Wrapped")]
    expect(rank(assets, "wrapped")).toEqual(["XYZ", "WETH"])
  })

  it("keeps the given order for equal matches", () => {
    const assets = [asset("vDOT", "b"), asset("GDOT", "a")]
    expect(rank(assets, "dot")).toEqual(["vDOT", "GDOT"])
  })
})
