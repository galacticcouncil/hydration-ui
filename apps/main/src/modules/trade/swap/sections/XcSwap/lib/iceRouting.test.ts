import { pool } from "@galacticcouncil/sdk-next"
import { describe, expect, it } from "vitest"

import { isIceRoutable } from "@/modules/trade/swap/sections/XcSwap/lib/iceRouting"

type Routing = Parameters<typeof isIceRoutable>[1]

const hop = (
  type: pool.PoolType,
  assetIn: number,
  assetOut: number,
  extra: Partial<pool.Hop> = {},
): pool.Hop => ({ pool: type, poolAddress: "", assetIn, assetOut, ...extra })

const entry = (
  type: string,
  value: unknown,
  state: "Included" | "Excluded" = "Included",
) => ({ keyArgs: [{ type, value }], value: { type: state } })

const routing = (...entries: ReturnType<typeof entry>[]) =>
  entries as unknown as Routing

describe("isIceRoutable", () => {
  it("omnipool and stableswap are in by default", () => {
    expect(
      isIceRoutable(
        [
          hop(pool.PoolType.Omni, 0, 5),
          hop(pool.PoolType.Stable, 5, 10, { poolId: 100 }),
        ],
        routing(),
      ),
    ).toBe(true)
  })

  it("excluded stableswap or omnipool asset is out", () => {
    expect(
      isIceRoutable(
        [hop(pool.PoolType.Stable, 5, 10, { poolId: 100 })],
        routing(entry("StableswapPool", 100, "Excluded")),
      ),
    ).toBe(false)
    expect(
      isIceRoutable(
        [hop(pool.PoolType.Omni, 0, 5)],
        routing(entry("OmnipoolAsset", 5, "Excluded")),
      ),
    ).toBe(false)
  })

  it("xyk is out unless its pair is included, single or batched, either order", () => {
    const wud = [
      hop(pool.PoolType.Omni, 10, 5),
      hop(pool.PoolType.XYK, 5, 1000085),
    ]
    expect(isIceRoutable(wud, routing())).toBe(false)
    expect(isIceRoutable(wud, routing(entry("XykPool", [1000085, 5])))).toBe(
      true,
    )
    expect(isIceRoutable(wud, routing(entry("XykPools", [[5, 1000085]])))).toBe(
      true,
    )
  })

  it("exclusion wins over a batch inclusion", () => {
    expect(
      isIceRoutable(
        [hop(pool.PoolType.XYK, 5, 1000085)],
        routing(
          entry("XykPools", [[5, 1000085]]),
          entry("XykPool", [5, 1000085], "Excluded"),
        ),
      ),
    ).toBe(false)
  })

  it("lbp and hsm are never routable", () => {
    expect(isIceRoutable([hop(pool.PoolType.LBP, 1, 2)], routing())).toBe(false)
    expect(isIceRoutable([hop(pool.PoolType.HSM, 1, 2)], routing())).toBe(false)
  })
})
