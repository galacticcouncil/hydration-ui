import { queryOptions } from "@tanstack/react-query"

import {
  NECKWORK_BASE_STALE_TIME,
  NeckworkClient,
  NeckworkResponse,
  WithEpoch,
  withEpoch,
} from "."

export type MarketTrade = WithEpoch<
  NeckworkResponse<"/v1/trades">["items"][number]
>

type MarketTradesArgs = {
  assetIds: string[]
  limit: number
  offset: number
}

/**
 * Global market trades feed. The query omits `swapper` because the API serves
 * the global feed only when no account is named.
 */
export const marketTradesQuery = (
  client: NeckworkClient,
  { assetIds, limit, offset }: MarketTradesArgs,
) =>
  queryOptions({
    queryKey: ["neckwork", "marketTrades", assetIds, limit, offset],
    staleTime: NECKWORK_BASE_STALE_TIME,
    queryFn: async (): Promise<{
      items: readonly MarketTrade[]
      totalCount: number
    }> => {
      const { data } = await client.GET("/v1/trades", {
        params: {
          query: {
            limit,
            offset,
            ...(assetIds.length ? { assets: assetIds.join(",") } : {}),
          },
        },
      })

      if (!data) throw new Error("Neckwork API returned no market trades")

      return { items: data.items.map(withEpoch), totalCount: data.totalCount }
    },
  })
