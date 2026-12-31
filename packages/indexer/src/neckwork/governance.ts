import { queryOptions } from "@tanstack/react-query"

import { NECKWORK_BASE_STALE_TIME, NeckworkClient } from "."

export const ongoingReferendaTitlesQuery = (client: NeckworkClient) =>
  queryOptions({
    queryKey: ["neckwork", "governance", "referenda", "ongoing", "titles"],
    staleTime: NECKWORK_BASE_STALE_TIME,
    queryFn: async (): Promise<ReadonlyMap<number, string | null>> => {
      const { data } = await client.GET("/v1/governance/referenda", {
        params: { query: { status: "ongoing", limit: 500 } },
      })

      if (!data) throw new Error("Neckwork API returned no referenda")

      return new Map(data.items.map((item) => [item.index, item.title]))
    },
  })
