import { activityTradesInfiniteQuery } from "@galacticcouncil/indexer/neckwork"
import { neckwork, safeConvertPublicKeyToSS58 } from "@galacticcouncil/utils"
import {
  InfiniteData,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { useCallback, useMemo } from "react"

import { neckworkClient } from "@/api/neckwork"
import {
  ActivityBadge,
  getActivityBadge,
  getPalletId,
} from "@/modules/trade/orders/TradeActivity/tradeActivity.utils"
import { TAsset, useAssets } from "@/providers/assetsProvider"
import { scaleHuman } from "@/utils/formatting"

const PAGE_SIZE = 20
const REFETCH_INTERVAL = 10_000

const activityQuery = activityTradesInfiniteQuery(neckworkClient, {
  limit: PAGE_SIZE,
})

export type TradeActivityRow = {
  readonly id: string
  readonly badge: ActivityBadge
  readonly isPartial: boolean
  readonly from: TAsset | null
  readonly fromAmount: string | null
  readonly to: TAsset | null
  readonly toAmount: string | null
  readonly destination: {
    readonly chain: string | null
    readonly symbol: string | null
    readonly amount: string | null
  } | null
  readonly valueUsd: string | null
  readonly address: string | null
  readonly palletId: string | null
  readonly date: Date
  readonly link: string | undefined
}

/**
 * @param isLive refetch the newest page every 10 s; pass it only while the user
 * sits at the top of the list, so new rows never shift what they are reading.
 */
export const useTradeActivityData = (isLive: boolean) => {
  const { getAssetWithFallback } = useAssets()
  const queryClient = useQueryClient()

  const {
    data,
    isLoading,
    isError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteQuery({
    ...activityQuery,
    refetchInterval: (query) =>
      isLive && (query.state.data?.pages.length ?? 0) <= 1
        ? REFETCH_INTERVAL
        : false,
  })

  const rows = useMemo<Array<TradeActivityRow>>(
    () =>
      data?.pages.flatMap(({ items }) =>
        items.map((trade) => {
          const from = trade.assetIn
            ? getAssetWithFallback(trade.assetIn)
            : null
          const to = trade.assetOut
            ? getAssetWithFallback(trade.assetOut)
            : null
          const destination = trade.crossChain

          return {
            id: trade.id,
            badge: getActivityBadge(trade),
            isPartial: !!(trade.intent?.partialFill || trade.otc?.partial),
            from,
            fromAmount:
              from && trade.amountIn
                ? scaleHuman(trade.amountIn, from.decimals)
                : null,
            to,
            toAmount:
              to && trade.amountOut
                ? scaleHuman(trade.amountOut, to.decimals)
                : null,
            destination: destination && {
              chain: destination.destinationChain,
              symbol: destination.destinationSymbol,
              amount:
                destination.destinationAmount &&
                destination.destinationDecimals !== null
                  ? scaleHuman(
                      destination.destinationAmount,
                      destination.destinationDecimals,
                    )
                  : null,
            },
            valueUsd: trade.valueUsd,
            address: trade.account
              ? safeConvertPublicKeyToSS58(trade.account) || trade.account
              : null,
            palletId: trade.account ? getPalletId(trade.account) : null,
            date: new Date(trade.timestamp),
            link: trade.explorerPath
              ? `${neckwork.base}${trade.explorerPath}`
              : undefined,
          }
        }),
      ) ?? [],
    [data, getAssetWithFallback],
  )

  // Back to the newest page only, refreshed now, which also turns the live
  // refetch back on
  const resetToLatest = useCallback(() => {
    queryClient.setQueryData<InfiniteData<unknown, unknown>>(
      activityQuery.queryKey,
      (data) =>
        data && {
          pages: data.pages.slice(0, 1),
          pageParams: data.pageParams.slice(0, 1),
        },
    )
    queryClient.refetchQueries({ queryKey: activityQuery.queryKey })
  }, [queryClient])

  return {
    rows,
    resetToLatest,
    isLoading,
    isError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  }
}
