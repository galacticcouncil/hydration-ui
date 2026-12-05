import { CandleEvent } from "@galacticcouncil/hyperliquid/subscriptions"
import { describe, expect, it } from "vitest"

import { mergeCandle } from "@/modules/perps/utils/candles"

const candle = (t: number, c: string): CandleEvent => ({
  t,
  T: t + 59_999,
  s: "BTC",
  i: "1m",
  o: "100",
  c,
  h: "110",
  l: "90",
  v: "1",
  n: 1,
})

describe("mergeCandle", () => {
  const history = [candle(0, "100"), candle(60_000, "101")]

  it("drops messages before the snapshot", () => {
    expect(mergeCandle(undefined, candle(0, "100"))).toBeUndefined()
    expect(mergeCandle([], candle(0, "100"))).toEqual([])
  })

  it("replaces the open candle", () => {
    const next = mergeCandle(history, candle(60_000, "105"))
    expect(next).toHaveLength(2)
    expect(next?.at(-1)?.c).toBe("105")
    expect(history.at(-1)?.c).toBe("101")
  })

  it("appends a newer candle", () => {
    const next = mergeCandle(history, candle(120_000, "102"))
    expect(next?.map((c) => c.t)).toEqual([0, 60_000, 120_000])
  })

  it("ignores an older candle", () => {
    expect(mergeCandle(history, candle(0, "99"))).toBe(history)
  })
})
