import { intentEventsInfiniteQuery } from "@galacticcouncil/indexer/neckwork"
import { queryOptions, useQuery } from "@tanstack/react-query"

import { neckworkClient } from "@/api/neckwork"
import type {
  OrderData,
  XcTwapOrderInfo,
} from "@/modules/trade/orders/lib/orderData"
import { useXcTwapTradeQuery } from "@/modules/trade/orders/lib/useXcTwapScan"
import {
  getXcFillCount,
  getXcReturnedFills,
  toXcFills,
  XcFill,
} from "@/modules/trade/orders/lib/xcReturnedFills"
import { useNeckworkEnabled } from "@/states/neckwork"

const xcFillsQuery = (intentId: string, fillCount: number) => {
  const events = intentEventsInfiniteQuery(neckworkClient, { intentId })

  return queryOptions({
    queryKey: [...events.queryKey, "fills", fillCount],
    queryFn: async ({ client }) => {
      const { pages } = await client.fetchInfiniteQuery({
        ...events,
        // The past executions list may have cached only the first page
        staleTime: 0,
        pages: Infinity,
      })
      return toXcFills(pages.flatMap(({ items }) => items))
    },
  })
}

/** An xc order's fills that came back as WETH; reads them only when scan has fewer orders than were filled. */
export const useXcReturnedFills = (
  order: OrderData,
  xc: XcTwapOrderInfo,
): ReadonlyArray<XcFill> => {
  const neckworkEnabled = useNeckworkEnabled()
  const { data: scan } = useXcTwapTradeQuery(xc)

  // Null when scan has no trade, which is also what a failed only order leaves
  const orders = scan === null ? [] : scan?.orders
  // Only an intent TWAP row carries `xc`
  const intent = "xc" in order ? order : null
  const fillCount = intent ? getXcFillCount(intent) : 0
  const hasMissingOrders = !!orders && fillCount > orders.length

  const { data: fills } = useQuery({
    ...xcFillsQuery(String(intent?.intentId ?? ""), fillCount),
    enabled: neckworkEnabled && hasMissingOrders,
  })

  return hasMissingOrders && fills
    ? getXcReturnedFills(fills, orders, Date.now())
    : []
}
