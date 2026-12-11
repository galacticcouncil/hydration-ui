import { infiniteQueryOptions } from "@tanstack/react-query"

import {
  NECKWORK_BASE_STALE_TIME,
  NeckworkClient,
  NeckworkResponse,
  WithEpoch,
  withEpoch,
} from "."

type ActivityTradesResponse = NeckworkResponse<"/v1/activity/trades">

export type ActivityTrade = WithEpoch<ActivityTradesResponse["items"][number]>

export type ActivityTradeKind = ActivityTrade["kind"]

/**
 * Global trade activity feed (swaps, DCA, OTC, intents, cross-chain swaps),
 * newest first. Cursor-paged with no total and no filters: each page's
 * `nextCursor` is the next page's `before`.
 */
export const activityTradesInfiniteQuery = (
  client: NeckworkClient,
  { limit }: { limit: number },
) =>
  infiniteQueryOptions({
    queryKey: ["neckwork", "activityTrades", limit],
    staleTime: NECKWORK_BASE_STALE_TIME,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({
      pageParam,
    }): Promise<{
      items: readonly ActivityTrade[]
      nextCursor: string | null
    }> => {
      const { data } = await client.GET("/v1/activity/trades", {
        params: {
          query: { limit, ...(pageParam ? { before: pageParam } : {}) },
        },
      })

      if (!data) throw new Error("Neckwork API returned no trade activity")

      return {
        items: data.items.map(withEpoch),
        nextCursor: data.hasMore ? data.nextCursor : null,
      }
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  })
