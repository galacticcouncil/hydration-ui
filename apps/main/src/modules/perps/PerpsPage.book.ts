import { getSubscriptionTransport } from "@galacticcouncil/hyperliquid/subscriptions"
import { useEffect, useState } from "react"

import { HYPERLIQUID } from "@/config/hyperliquid"
import {
  applyBookDiff,
  BookDiff,
  BookLevel,
  OrderBook,
} from "@/modules/perps/utils/book"

export type { BookLevel, OrderBook } from "@/modules/perps/utils/book"

/**
 * One message of the `l2` stream: a snapshot, then diffs. Small diffs come as
 * `u`, larger ones raw-deflated and base64'd as `c`.
 */
type L2Event =
  | { s: { coin: string; levels: [BookLevel[], BookLevel[]] } }
  | { u: BookDiff }
  | { c: string }

const inflate = async (base64: string): Promise<BookDiff> => {
  const bytes = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0))
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"))
  return JSON.parse(await new Response(stream).text())
}

/**
 * Live L2 book, 20 levels a side every ~0.5s. `l2Book` makes you choose
 * between 20 levels every ~5s and 5 levels every ~0.5s.
 * ponytail: `l2` is the undocumented diff stream app.hyperliquid.xyz uses
 * itself; if it breaks, fall back to `l2Book`.
 */
export const useOrderBook = (coin: string) => {
  const [book, setBook] = useState<OrderBook | null>(null)

  useEffect(() => {
    setBook(null)

    let cancelled = false
    let sub: { unsubscribe: () => Promise<void> } | undefined
    let current: OrderBook | null = null
    // Inflating is async; the queue keeps diffs in arrival order.
    let queue = Promise.resolve()

    const onEvent = async (event: L2Event) => {
      if ("s" in event) {
        if (event.s.coin !== coin) return
        const [bids = [], asks = []] = event.s.levels
        current = { bids, asks }
      } else {
        const diff = "u" in event ? event.u : await inflate(event.c)
        if (diff.c !== coin || !current) return
        current = applyBookDiff(current, diff)
      }
      if (!cancelled) setBook(current)
    }

    getSubscriptionTransport(HYPERLIQUID.isTestnet)
      .subscribe<L2Event>(
        "l2",
        // Matches the server's echo, which confirms the subscription.
        { type: "l2", c: coin, s: null, m: null },
        ({ detail }) => {
          queue = queue.then(() => onEvent(detail)).catch(() => {})
        },
      )
      .then((subscription) => {
        // The effect may have been torn down while subscribing.
        if (cancelled) subscription.unsubscribe()
        else sub = subscription
      })
      .catch(() => setBook(null))

    return () => {
      cancelled = true
      sub?.unsubscribe()
    }
  }, [coin])

  return book
}
