export type BookLevel = {
  px: string
  sz: string
  n?: number
}

export type OrderBook = {
  bids: BookLevel[]
  asks: BookLevel[]
}

/** One diff of the `l2` stream: upserts and removed indexes, `[bids, asks]`. */
export type BookDiff = {
  c: string
  l: [{ p: string; s: string }[], { p: string; s: string }[]]
  r: [number[], number[]]
}

const applySide = (
  levels: BookLevel[],
  upserts: { p: string; s: string }[],
  removed: number[],
  isBid: boolean,
) => {
  // Indexes point into the previous side, so drop them before upserting.
  const gone = new Set(removed)
  const byPx = new Map(
    levels.filter((_, i) => !gone.has(i)).map((level) => [level.px, level]),
  )
  for (const { p, s } of upserts) byPx.set(p, { px: p, sz: s })

  return [...byPx.values()].sort((a, b) =>
    isBid ? Number(b.px) - Number(a.px) : Number(a.px) - Number(b.px),
  )
}

export const applyBookDiff = (book: OrderBook, diff: BookDiff): OrderBook => ({
  bids: applySide(book.bids, diff.l[0], diff.r[0], true),
  asks: applySide(book.asks, diff.l[1], diff.r[1], false),
})
