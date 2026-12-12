import { describe, expect, it } from "vitest"

import { getGiftATokens } from "@/modules/strategies/multiply/utils/gifts"

const address = (n: number) =>
  `0x${n.toString(16).padStart(40, "a")}` as `0x${string}`

const reserve = (n: number) => ({
  underlyingAsset: address(n),
  aTokenAddress: address(n + 100),
})
const balance = (n: number, scaledATokenBalance: string) => ({
  underlyingAsset: address(n),
  scaledATokenBalance,
})

const reserves = [reserve(1), reserve(2), reserve(3)]
const aCollateral = address(101)

describe("getGiftATokens", () => {
  it("returns the aTokens held of other reserves", () => {
    expect(
      getGiftATokens(
        reserves,
        [balance(1, "500"), balance(2, "1"), balance(3, "0")],
        aCollateral,
      ),
    ).toEqual([address(102)])
  })

  it("is empty when only the own collateral is held", () => {
    expect(getGiftATokens(reserves, [balance(1, "500")], aCollateral)).toEqual(
      [],
    )
  })

  it("matches addresses whatever their casing", () => {
    const upper = (a: string) =>
      `0x${a.slice(2).toUpperCase()}` as `0x${string}`
    expect(
      getGiftATokens(
        reserves,
        [
          { ...balance(1, "5"), underlyingAsset: upper(address(1)) },
          { ...balance(2, "5"), underlyingAsset: upper(address(2)) },
        ],
        upper(aCollateral),
      ),
    ).toEqual([address(102)])
  })
})
