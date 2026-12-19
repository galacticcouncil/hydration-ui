import { describe, expect, it } from "vitest"

import { readAmountOut } from "@/modules/strategies/multiply/utils/swap"
import { type TSuccessResult } from "@/states/transactions"

const ev = (pallet: string, type: string, value: object) => ({
  type: pallet,
  value: { type, value },
})
const result = (events: object[]) => ({ events }) as unknown as TSuccessResult

describe("readAmountOut", () => {
  it("reads the last router execution into the asset", () => {
    const events = [
      ev("Router", "Executed", { asset_out: 5, amount_out: 1n }),
      ev("Omnipool", "SellExecuted", { asset_out: 10, amount_out: 2n }),
      ev("Router", "Executed", { asset_out: 10, amount_out: 3n }),
      ev("Router", "Executed", { asset_out: 10, amount_out: 4n }),
    ]
    expect(readAmountOut(result(events), "10")).toBe(4n)
  })

  it("is undefined without one, or without events", () => {
    const events = [ev("Router", "Executed", { asset_out: 5, amount_out: 1n })]
    expect(readAmountOut(result(events), "10")).toBeUndefined()
    expect(readAmountOut(undefined, "10")).toBeUndefined()
  })
})
