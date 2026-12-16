import { describe, expect, it } from "vitest"

import { splitReserves } from "@/api/balances/reserves.utils"
import { TokenReserveType } from "@/api/balances/types"

const USDC = "22"

type Intents = Parameters<typeof splitReserves>[1]

const dca = (asset_in: number, remaining_budget: bigint) => ({
  type: "Dca",
  value: { asset_in, remaining_budget },
})

const swap = (asset_in: number, amount_in: bigint) => ({
  type: "Swap",
  value: { asset_in, amount_in },
})

const intents = (...data: unknown[]) => data as unknown as Intents

const intentReserve = (amount: bigint) => ({
  type: TokenReserveType.Intent,
  amount,
})

describe("splitReserves", () => {
  it("counts a partly executed TWAP intent as TWAP", () => {
    expect(
      splitReserves(
        [intentReserve(13333332n)],
        intents(dca(22, 13333332n)),
        USDC,
      ),
    ).toEqual({ twap: 13333332n, limit: 0n, otc: 0n, xcm: 0n })
  })

  it("leaves the rest of the intent reserve to limit orders", () => {
    expect(
      splitReserves(
        [intentReserve(50n)],
        intents(dca(22, 10n), dca(22, 5n), swap(22, 35n)),
        USDC,
      ),
    ).toMatchObject({ twap: 15n, limit: 35n })
  })

  it("ignores intents that sell another asset", () => {
    expect(
      splitReserves([intentReserve(35n)], intents(dca(10, 10n)), USDC),
    ).toMatchObject({ twap: 0n, limit: 35n })
  })

  it("adds intent TWAPs to legacy DCA and keeps other reserves apart", () => {
    expect(
      splitReserves(
        [
          { type: TokenReserveType.DCA, amount: 7n },
          { type: TokenReserveType.OTC, amount: 2n },
          { type: TokenReserveType.XCM, amount: 3n },
          intentReserve(10n),
        ],
        intents(dca(22, 10n)),
        USDC,
      ),
    ).toEqual({ twap: 17n, limit: 0n, otc: 2n, xcm: 3n })
  })
})
