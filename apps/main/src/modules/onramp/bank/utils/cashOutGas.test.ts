import { defaultParseSearch } from "@tanstack/react-router"
import { describe, expect, it } from "vitest"

import {
  GET_WETH_HREF,
  isShortOfWeth,
  readCashOutGasCheck,
  REDEEM_GAS_BOUND,
} from "@/modules/onramp/bank/utils/cashOutGas"

const FROM = "0x1111111111111111111111111111111111111111"
const step = (data: string, value = "0x0") => ({
  to: "0x2222222222222222222222222222222222222222",
  data,
  value,
})
const hex = (n: bigint) => `0x${n.toString(16)}`

const provider = (answers: {
  balance?: unknown
  gasPrice?: unknown
  estimate?: Record<string, unknown>
}) => {
  const calls: { method: string; params?: unknown[] }[] = []
  const request = async (args: { method: string; params?: unknown[] }) => {
    calls.push(args)
    if (args.method === "eth_getBalance") return answers.balance
    if (args.method === "eth_gasPrice") return answers.gasPrice
    if (args.method === "eth_estimateGas") {
      const data = (args.params![0] as { data: string }).data
      if (!(data in (answers.estimate ?? {}))) throw new Error("reverted")
      return answers.estimate![data]
    }
    throw new Error(args.method)
  }
  return { request, calls }
}

describe("readCashOutGasCheck (HBR #158)", () => {
  it("approve + redeem: the approve estimated, the redeem bounded, summed at the send path's limit and fee", async () => {
    const p = provider({
      balance: hex(5n),
      gasPrice: hex(1_000_000n),
      estimate: { "0xaa": hex(46_187n) },
    })
    const read = await readCashOutGasCheck(p.request, {
      from: FROM,
      approve: step("0xaa"),
      redeem: step("0xbb"),
    })
    expect(REDEEM_GAS_BOUND).toBe(250_000n)
    // 46,187 + 30% = 60,043; 250,000 + 30% = 325,000; 1,000,000 + 5% = 1,050,000
    expect(read).toEqual({
      balance: 5n,
      need: (60_043n + 325_000n) * 1_050_000n,
    })
    expect(p.calls.find((c) => c.method === "eth_getBalance")!.params).toEqual([
      FROM,
      "latest",
    ])
  })

  it("a step's value is added to its need", async () => {
    const p = provider({
      balance: hex(0n),
      gasPrice: hex(100n),
      estimate: { "0xbb": hex(1_000n) },
    })
    const read = await readCashOutGasCheck(p.request, {
      from: FROM,
      approve: null,
      redeem: step("0xbb", hex(7n)),
    })
    expect(read.need).toBe(1_300n * 105n + 7n)
  })

  it.each([
    ["a missing balance", { balance: undefined }],
    ["a non-hex balance", { balance: "12" }],
    ["a missing gas price", { gasPrice: null }],
  ])("throws on %s", async (_label, over) => {
    const p = provider({
      balance: hex(1n),
      gasPrice: hex(1n),
      estimate: { "0xbb": hex(1n) },
      ...over,
    })
    await expect(
      readCashOutGasCheck(p.request, {
        from: FROM,
        approve: null,
        redeem: step("0xbb"),
      }),
    ).rejects.toThrow()
  })

  it("throws when the redeem cannot be estimated (no bound without an approve)", async () => {
    const p = provider({ balance: hex(1n), gasPrice: hex(1n), estimate: {} })
    await expect(
      readCashOutGasCheck(p.request, {
        from: FROM,
        approve: null,
        redeem: step("0xbb"),
      }),
    ).rejects.toThrow()
  })

  it("equal is enough, one wei less is short", () => {
    expect(isShortOfWeth({ balance: 10n, need: 10n })).toBe(false)
    expect(isShortOfWeth({ balance: 9n, need: 10n })).toBe(true)
  })

  it("Get WETH is the market swap with WETH (asset 20) to receive, as the router parses it", () => {
    const url = new URL(GET_WETH_HREF, "https://app.test")
    expect(url.pathname).toBe("/trade/swap/market")
    expect(defaultParseSearch(url.search)).toEqual({ assetOut: "20" })
  })
})
