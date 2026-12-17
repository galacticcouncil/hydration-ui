import { INTENT_KINDS, intentsQuery } from "@galacticcouncil/indexer/neckwork"
import {
  isH160Address,
  safeConvertSS58toPublicKey,
} from "@galacticcouncil/utils"
import { useAccount } from "@galacticcouncil/web3-connect"
import { keepPreviousData, useQueries, useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { isNonNullish } from "remeda"

import { AccountIntentEntry, submittedIntentQuery } from "@/api/intents"
import { neckworkClient } from "@/api/neckwork"
import { useXcIntentsClient } from "@/api/xcIntents"
import { xcTwapOwnerOrdersQuery, xcTwapTradeQuery } from "@/api/xcIntents"
import { XcScanTradeDetail } from "@/api/xcIntents"
import { toApiIntentStatuses } from "@/modules/trade/orders/lib/apiVocabulary"
import { toOrderStatusFromIntent } from "@/modules/trade/orders/lib/apiVocabulary"
import {
  neckworkIntentToOrder,
  withXcSwapIntent,
  withXcTwapTrade,
} from "@/modules/trade/orders/lib/buildOrderRows"
import {
  DCA_HISTORY_ORDER_STATUSES,
  OrderData,
  OrderKind,
} from "@/modules/trade/orders/lib/orderData"
import { useXcDestinationLookup } from "@/modules/trade/orders/lib/useIntentOrdersData"
import { useAssets } from "@/providers/assetsProvider"
import { useRpcProvider } from "@/providers/rpcProvider"
import { useNeckworkEnabled } from "@/states/neckwork"
import { NATIVE_EVM_ASSET_ID } from "@/utils/consts"

type FirstRead = { isLoading: boolean; failureCount: number }

// A failed read retries for a while, too long to keep the table waiting
const isFirstRead = ({ isLoading, failureCount }: FirstRead) =>
  isLoading && failureCount === 0

const combineTrades = (
  results: ReadonlyArray<FirstRead & { data?: XcScanTradeDetail | null }>,
) => ({
  isLoading: results.some(isFirstRead),
  byAuthPath: new Map(
    results.flatMap(({ data }) =>
      data ? [[data.trade.auth_path, data.trade] as const] : [],
    ),
  ),
})

type SubmittedIntent = AccountIntentEntry["intent"]

const toSubmittedById = (
  results: ReadonlyArray<{
    data?: readonly [string, SubmittedIntent] | null
  }>,
) => new Map(results.flatMap(({ data }) => (data ? [data] : [])))

/**
 * The Intents half of Order History. Sibling of `useHistoryData`, deliberately
 * not merged with it: each endpoint pages over its own whole set, and the
 * toggle shows one at a time. See wayfinder ticket 03.
 */
export const useIntentHistoryData = (
  assetIds: Array<string>,
  page: number,
  pageSize: number,
  enabled = true,
) => {
  const { account } = useAccount()
  const owner = safeConvertSS58toPublicKey(account?.address ?? "")
  const neckworkEnabled = useNeckworkEnabled()

  const { data, isLoading, isLoadingError } = useQuery({
    ...intentsQuery(neckworkClient, {
      owner,
      statuses: toApiIntentStatuses(DCA_HISTORY_ORDER_STATUSES),
      kinds: INTENT_KINDS,
      assetIds,
      page,
      pageSize,
    }),
    enabled: enabled && neckworkEnabled && !!owner,
    placeholderData: keepPreviousData,
  })

  const { getAssetWithFallback } = useAssets()

  // xc TWAPs and swaps are relabelled from scan; only EVM owners can have
  // them. A swap is a neckwork `swap` intent with a scan trade (one order).
  const xcOwner = isH160Address(account?.rawAddress) ? account.rawAddress : ""
  const ownerOrdersQuery = useQuery({
    ...xcTwapOwnerOrdersQuery(xcOwner),
    enabled: enabled && !!xcOwner,
  })
  const xcAuthPaths = ownerOrdersQuery.data

  const xcClient = useXcIntentsClient()
  const { byAuthPath: xcTrades, isLoading: isXcTradesLoading } = useQueries({
    queries: (data?.items ?? []).flatMap((intent) => {
      const authPath = xcAuthPaths?.get(intent.intentId)
      return authPath ? [xcTwapTradeQuery(xcClient, authPath)] : []
    }),
    combine: combineTrades,
  })
  // A swap whose intent ended unfilled never reaches scan: its dispatcher
  // forward is only in the intent as submitted
  const rpc = useRpcProvider()
  const unscannedSwaps = (xcAuthPaths ? (data?.items ?? []) : []).filter(
    (intent) =>
      intent.kind === "swap" &&
      intent.assetOut === NATIVE_EVM_ASSET_ID &&
      !xcAuthPaths?.has(intent.intentId),
  )
  const submittedSwaps = useQueries({
    queries: unscannedSwaps.map(({ intentId, createdAtBlock }) => ({
      ...submittedIntentQuery(rpc, intentId, createdAtBlock),
      select: (intent: SubmittedIntent | null) =>
        intent && ([intentId, intent] as const),
    })),
    combine: toSubmittedById,
  })
  const getXcDestination = useXcDestinationLookup()

  const totalCount = data?.totalCount ?? 0
  const orders = useMemo<Array<OrderData>>(
    () =>
      data?.items
        .map((intent) => {
          const order = neckworkIntentToOrder(
            intent,
            toOrderStatusFromIntent(intent.status),
            getAssetWithFallback,
          )
          if (!order) return null

          const authPath = xcAuthPaths?.get(intent.intentId)
          const trade = authPath ? xcTrades.get(authPath) : undefined
          if (trade) return withXcTwapTrade(order, trade, getXcDestination)

          // Without scan, a TWAP into WETH may be an xc TWAP, whose minimum
          // WETH out reads as a limit price
          const isMaybeXc = xcAuthPaths
            ? !!authPath
            : !!xcOwner && intent.assetOut === NATIVE_EVM_ASSET_ID

          return withXcSwapIntent(
            isMaybeXc && order.kind === OrderKind.Dca
              ? { ...order, limitPrice: null }
              : order,
            submittedSwaps.get(intent.intentId),
            getXcDestination,
          )
        })
        .filter(isNonNullish) ?? [],
    [
      data,
      getAssetWithFallback,
      xcAuthPaths,
      xcOwner,
      xcTrades,
      submittedSwaps,
      getXcDestination,
    ],
  )

  return {
    orders,
    totalCount,
    isLoading: isLoading || isFirstRead(ownerOrdersQuery) || isXcTradesLoading,
    isError: isLoadingError || (!neckworkEnabled && !data),
  }
}
