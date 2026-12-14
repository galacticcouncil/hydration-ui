import { describe, expect, it } from "vitest"

import {
  getXcFillCount,
  getXcReturnedFills,
  toXcFills,
} from "@/modules/trade/orders/lib/xcReturnedFills"

const fill = (block: number, timestamp = 0) => ({
  kind: "dca_trade" as const,
  block,
  eventIndex: 0,
  timestamp,
  amountIn: 1n,
  amountOut: 1n,
})

const order = (block: number) => ({
  published: { txHash: "0x", extrinsic: `${block}-2` },
})

const LATER = 60 * 60_000

const returnedBlocks = (
  fills: number[],
  orders: number[],
  now: number = LATER,
) =>
  getXcReturnedFills(
    fills.map((block) => fill(block)),
    orders.map(order),
    now,
  ).map(({ block }) => block)

describe("getXcReturnedFills", () => {
  // Mainnet trades 0x0deaeb…, 0xb261c9…, 0xc556ca… and 0xc4ba04…
  it.each([
    [[17656842, 17656296, 17655750], [17655751, 17656843], 17656296],
    [[17642507, 17629416, 17616325], [17616326, 17642508], 17629416],
    [
      [17794803, 17788257, 17781711, 17775165, 17768619, 17762073],
      [17762074, 17768620, 17775166, 17781712, 17794804],
      17788257,
    ],
    [[17662719, 17634350, 17621259], [17621278, 17634351], 17662719],
  ])("finds the fill that was never forwarded", (fills, orders, returned) => {
    expect(returnedBlocks(fills, orders)).toEqual([returned])
  })

  it("finds none when every fill was forwarded, however late", () => {
    expect(returnedBlocks([100, 200], [101, 232])).toEqual([])
    // Forwarded after the next fill
    expect(returnedBlocks([100, 115], [116, 132])).toEqual([])
  })

  it("returns a filled swap that scan never got", () => {
    expect(returnedBlocks([100], [])).toEqual([100])
  })

  it("waits for scan to index a recent fill", () => {
    expect(returnedBlocks([100], [], 60_000)).toEqual([])
  })

  it("finds none when an order can't be matched", () => {
    expect(
      getXcReturnedFills([fill(100), fill(200)], [{ published: null }], LATER),
    ).toEqual([])
  })
})

describe("toXcFills", () => {
  it("keeps the events that sold something, the last order included", () => {
    const event = { blockHeight: 1, eventIndex: 2, timestamp: 3 }
    const sold = { amountIn: "10", amountOut: "20" }

    expect(
      toXcFills([
        { ...event, ...sold, kind: "dca_completed" },
        { ...event, ...sold, kind: "dca_trade" },
        { ...event, kind: "cancelled", amountIn: null, amountOut: null },
        { ...event, kind: "submitted", amountIn: null, amountOut: null },
      ]).map(({ kind }) => kind),
    ).toEqual(["dca_completed", "dca_trade"])
  })
})

describe("getXcFillCount", () => {
  it("counts filled orders despite the budget's rounding", () => {
    expect(
      getXcFillCount({
        fromAmountExecuted: "49.999998",
        singleTradeSize: "16.666666",
      }),
    ).toBe(3)
  })

  it("is 0 before the first fill", () => {
    expect(
      getXcFillCount({ fromAmountExecuted: null, singleTradeSize: "1" }),
    ).toBe(0)
  })
})
