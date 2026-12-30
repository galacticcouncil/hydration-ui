import { pairCandlesQuery } from "@galacticcouncil/indexer/neckwork"
import { type RiskLevel } from "@galacticcouncil/ui/components"
import { USDT_ASSET_ID } from "@galacticcouncil/utils"
import {
  persistQueryClientRestore,
  persistQueryClientSave,
} from "@tanstack/query-persist-client-core"
import {
  type Query,
  type QueryClient,
  queryOptions,
  useQueries,
  type UseQueryResult,
} from "@tanstack/react-query"
import { useCallback } from "react"

import { neckworkClient } from "@/api/neckwork"
import {
  getLargestFall,
  getRiskLevel,
  toPriceRatios,
} from "@/modules/strategies/looper/utils/risk"
import { IndexedDBStores } from "@/utils/indexedDB"
import { createIndexedDbPersister } from "@/utils/indexedDbPersister"

const WINDOW_MS = 30 * 24 * 60 * 60_000
const RISK_SERIES_MAX_AGE = 4 * 60 * 60_000
const RISK_SERIES_BUSTER = "risk-series-v2"
const RISK_SERIES_KEY = ["looper", "riskSeries"] as const

export const riskSeriesQuery = (assetId: string) => {
  const candles = pairCandlesQuery(neckworkClient, {
    assetIn: assetId,
    assetOut: USDT_ASSET_ID,
    bucket: "1h",
    rangeMs: WINDOW_MS,
  })

  return queryOptions({
    queryKey: [...RISK_SERIES_KEY, assetId],
    staleTime: RISK_SERIES_MAX_AGE,
    gcTime: RISK_SERIES_MAX_AGE,
    refetchOnWindowFocus: false,
    queryFn: async (ctx) => {
      const data = await candles.queryFn!({
        ...ctx,
        queryKey: candles.queryKey,
      })
      return data.map(({ time, close }) => ({ time, close }))
    },
  })
}

const riskSeriesPersister = createIndexedDbPersister({
  store: IndexedDBStores.RiskSeries,
  key: "closes",
})

const isRiskSeriesQuery = (query: Query): boolean =>
  RISK_SERIES_KEY.every((part, i) => query.queryKey[i] === part)

export const setupRiskSeriesPersistence = (queryClient: QueryClient) => {
  persistQueryClientRestore({
    queryClient,
    persister: riskSeriesPersister,
    maxAge: RISK_SERIES_MAX_AGE,
    buster: RISK_SERIES_BUSTER,
  })
    .catch((error) => {
      console.error("Failed to restore risk series cache", error)
    })
    .then(() => {
      const persistOptions = {
        queryClient,
        persister: riskSeriesPersister,
        buster: RISK_SERIES_BUSTER,
        dehydrateOptions: {
          shouldDehydrateQuery: (query: Query) =>
            query.state.status === "success" && isRiskSeriesQuery(query),
        },
      }
      // persistQueryClientSubscribe would rewrite every series on each event of
      // any query in the app
      queryClient.getQueryCache().subscribe((event) => {
        if (
          event.type === "updated" &&
          event.action.type === "success" &&
          isRiskSeriesQuery(event.query)
        )
          persistQueryClientSave(persistOptions)
      })
      persistQueryClientSave(persistOptions)
    })
}

export type PairRisk = {
  level: RiskLevel
  correlated?: boolean
  largestFall: number | null
}

const USDT_KEY = {}
const fallCache = new WeakMap<
  object,
  WeakMap<object, ReturnType<typeof getLargestFall>>
>()

/** One series per reserve: a request per pair would hit the price API's rate limit. */
export const usePairRiskLevels = (assetIds: string[]) => {
  const ids = [...new Set(assetIds)].filter((id) => id !== USDT_ASSET_ID)
  const idsKey = ids.join()

  const series = useQueries({
    queries: ids.map(riskSeriesQuery),
    // a stable combine keeps the useQueries result stable between refetches
    combine: useCallback(
      (results: UseQueryResult<{ time: number; close: number }[]>[]) => ({
        byId: new Map(
          (idsKey ? idsKey.split(",") : []).map((id, i) => [id, results[i]!]),
        ),
      }),
      [idsKey],
    ),
  })

  return useCallback(
    (
      collateralAssetId: string,
      debtAssetId: string,
      { correlated, hf }: { correlated: boolean; hf: number },
    ): PairRisk | null => {
      const closes = (id: string) => {
        if (id === USDT_ASSET_ID) return "usdt" as const
        const query = series.byId.get(id)
        if (!query || query.isPending) return null
        return query.data ?? []
      }
      const c = closes(collateralAssetId)
      const d = closes(debtAssetId)
      if (c === null || d === null)
        return correlated
          ? { level: "low", largestFall: null, correlated }
          : null

      const ck = c === "usdt" ? USDT_KEY : c
      const dk = d === "usdt" ? USDT_KEY : d
      let byDebt = fallCache.get(ck)
      if (!byDebt) fallCache.set(ck, (byDebt = new WeakMap()))
      if (!byDebt.has(dk)) {
        const flat = (other: typeof c) =>
          other === "usdt" ? [] : other.map(({ time }) => ({ time, close: 1 }))
        byDebt.set(
          dk,
          getLargestFall(
            toPriceRatios(
              c === "usdt" ? flat(d) : c,
              d === "usdt" ? flat(c) : d,
            ),
          ),
        )
      }
      const largestFall = byDebt.get(dk) ?? null

      return {
        level: getRiskLevel({ correlated, largestFall, hf }),
        largestFall: largestFall?.fall ?? null,
        correlated,
      }
    },
    [series],
  )
}
