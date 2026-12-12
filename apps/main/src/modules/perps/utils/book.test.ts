import { describe, expect, it } from "vitest"

import { applyBookDiff } from "@/modules/perps/utils/book"

const lv = (px: string, sz = "1") => ({ px, sz })
const pxs = (levels: { px: string }[]) => levels.map((l) => l.px)

describe("applyBookDiff", () => {
  it("removes by previous index, then upserts and keeps each side sorted", () => {
    const book = {
      bids: [lv("100"), lv("99"), lv("98")],
      asks: [lv("101"), lv("102"), lv("103")],
    }

    const next = applyBookDiff(book, {
      c: "BTC",
      // Bid 99 resized, 100.5 joins; ask 101 taken, 104 enters the window.
      l: [
        [
          { p: "99", s: "5" },
          { p: "100.5", s: "2" },
        ],
        [{ p: "104", s: "1" }],
      ],
      r: [[], [0]],
    })

    expect(pxs(next.bids)).toEqual(["100.5", "100", "99", "98"])
    expect(next.bids[2]?.sz).toBe("5")
    expect(pxs(next.asks)).toEqual(["102", "103", "104"])
  })
})
