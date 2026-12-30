import { describe, expect, it, vi } from "vitest"

import { type TSuccessResult } from "@/states/transactions"

import {
  getInlineSwapSettlement,
  getInlineSwapSubmitted,
  readAmountOut,
} from "./InlineSwap.utils"

vi.mock("@/modules/transactions/utils/tx", () => ({}))
vi.mock("@/states/transactions", () => ({
  isSubstrateTxResult: (result: { type?: string }) =>
    result.type === "txBestBlocksState",
}))

describe("getInlineSwapSettlement", () => {
  it("keeps a router trade pending until the balance changes", () => {
    expect(
      getInlineSwapSettlement({
        submitted: { kind: "router", amountOut: 5n },
        outcomes: [],
        balanceBefore: 10n,
        balance: 10n,
        now: 0,
      }),
    ).toEqual({ status: "pending" })
  })

  it("settles a router trade with its event amount once the balance changes", () => {
    expect(
      getInlineSwapSettlement({
        submitted: { kind: "router", amountOut: 5n },
        outcomes: [],
        balanceBefore: 10n,
        balance: 15n,
        now: 0,
      }),
    ).toEqual({ status: "success", amountOut: 5n })
  })

  it("falls back to the balance change when a router trade has no event amount", () => {
    expect(
      getInlineSwapSettlement({
        submitted: { kind: "router" },
        outcomes: [],
        balanceBefore: 10n,
        balance: 17n,
        now: 0,
      }),
    ).toEqual({ status: "success", amountOut: 7n })
  })

  it("settles a router trade whose fee took more of the asset than it paid out", () => {
    expect(
      getInlineSwapSettlement({
        submitted: { kind: "router", amountOut: 5n },
        outcomes: [],
        balanceBefore: 10n,
        balance: 8n,
        now: 0,
      }),
    ).toEqual({ status: "success", amountOut: 5n })
  })

  it("keeps an intent pending while it has no outcome before its deadline", () => {
    expect(
      getInlineSwapSettlement({
        submitted: { kind: "intent", intentId: "1", deadline: 1000 },
        outcomes: [],
        balanceBefore: 10n,
        balance: 10n,
        now: 500,
      }),
    ).toEqual({ status: "pending" })
  })

  it("settles a resolved intent with its event amount once the balance is above the one at submit", () => {
    expect(
      getInlineSwapSettlement({
        submitted: { kind: "intent", intentId: "1", deadline: 1000 },
        outcomes: [{ id: 1n, kind: "resolved", amountOut: 5n }],
        balanceBefore: 10n,
        balance: 16n,
        now: 500,
      }),
    ).toEqual({ status: "success", amountOut: 5n })
  })

  it("keeps a resolved intent pending when only the fee was taken", () => {
    expect(
      getInlineSwapSettlement({
        submitted: { kind: "intent", intentId: "1", deadline: 1000 },
        outcomes: [{ id: 1n, kind: "resolved", amountOut: 5n }],
        balanceBefore: 10n,
        balance: 8n,
        now: 500,
      }),
    ).toEqual({ status: "pending" })
  })

  it("settles a resolved intent at its deadline when the balance never rose", () => {
    expect(
      getInlineSwapSettlement({
        submitted: { kind: "intent", intentId: "1", deadline: 1000 },
        outcomes: [{ id: 1n, kind: "resolved", amountOut: 5n }],
        balanceBefore: 10n,
        balance: 9n,
        now: 2000,
      }),
    ).toEqual({ status: "success", amountOut: 5n })
  })

  it("reports an expired or canceled intent as unfilled", () => {
    expect(
      getInlineSwapSettlement({
        submitted: { kind: "intent", intentId: "1", deadline: 1000 },
        outcomes: [{ id: 1n, kind: "unfilled" }],
        balanceBefore: 10n,
        balance: 10n,
        now: 500,
      }),
    ).toEqual({ status: "unfilled" })
  })

  it("ignores outcomes of other intents", () => {
    expect(
      getInlineSwapSettlement({
        submitted: { kind: "intent", intentId: "1", deadline: 1000 },
        outcomes: [{ id: 2n, kind: "unfilled" }],
        balanceBefore: 10n,
        balance: 10n,
        now: 500,
      }),
    ).toEqual({ status: "pending" })
  })

  it("gives up on an intent with no outcome past its deadline", () => {
    expect(
      getInlineSwapSettlement({
        submitted: { kind: "intent", intentId: "1", deadline: 1000 },
        outcomes: [],
        balanceBefore: 10n,
        balance: 10n,
        now: 2000,
      }),
    ).toEqual({ status: "lost" })
  })
})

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

const landed = (events: object[]) =>
  ({ type: "txBestBlocksState", events }) as unknown as TSuccessResult

describe("getInlineSwapSubmitted", () => {
  it("tracks a placed intent by its id until the deadline", () => {
    const events = [ev("Intent", "IntentSubmitted", { id: 7n })]
    expect(getInlineSwapSubmitted(landed(events), "10", 1000)).toEqual({
      kind: "intent",
      intentId: "7",
      deadline: 1000,
    })
  })

  it("treats a tx without a placed intent as a router trade with its amount out", () => {
    const events = [ev("Router", "Executed", { asset_out: 10, amount_out: 4n })]
    expect(getInlineSwapSubmitted(landed(events), "10", 1000)).toEqual({
      kind: "router",
      amountOut: 4n,
    })
  })

  it("tracks an intent placed by an EVM wallet", () => {
    const receipt = {
      blockNumber: 1n,
      intentId: "7",
    } as unknown as TSuccessResult
    expect(getInlineSwapSubmitted(receipt, "10", 1000)).toEqual({
      kind: "intent",
      intentId: "7",
      deadline: 1000,
    })
  })

  it("treats a non-substrate result as a router trade without an amount", () => {
    const receipt = { blockNumber: 1n } as unknown as TSuccessResult
    expect(getInlineSwapSubmitted(receipt, "10", 1000)).toEqual({
      kind: "router",
      amountOut: undefined,
    })
  })
})
