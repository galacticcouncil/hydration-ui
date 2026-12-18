import {
  getConnectionState,
  getSubscriptionClient,
  watchConnectionState,
} from "@galacticcouncil/hyperliquid/subscriptions"
import { hashKey, QueryKey, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useSyncExternalStore } from "react"

import { HYPERLIQUID } from "@/config/hyperliquid"

type SubscriptionClient = ReturnType<typeof getSubscriptionClient>

type PerpsStreamOptions<TData, TEvent> = {
  /** The query that seeds the stream; every message is written into it. */
  queryKey: QueryKey
  subscribe: (
    client: SubscriptionClient,
    listener: (event: TEvent) => void,
  ) => Promise<{ unsubscribe: () => Promise<void> }>
  /** Folds a message into the cached snapshot. */
  update: (data: TData | undefined, event: TEvent) => TData | undefined
  enabled?: boolean
}

/**
 * Keeps a query's cache live from a websocket stream. The stream is keyed by
 * `queryKey`: a new key unsubscribes the old stream and subscribes again, so
 * the key must carry every argument the subscription takes.
 */
export const usePerpsStream = <TData, TEvent>({
  queryKey,
  subscribe,
  update,
  enabled = true,
}: PerpsStreamOptions<TData, TEvent>) => {
  const queryClient = useQueryClient()
  const key = hashKey(queryKey)

  // Callers pass inline functions; only the key decides when to resubscribe.
  const latest = useRef({ queryKey, subscribe, update })
  latest.current = { queryKey, subscribe, update }

  useEffect(() => {
    if (!enabled) return

    let cancelled = false
    let sub: { unsubscribe: () => Promise<void> } | undefined

    const { queryKey, subscribe } = latest.current

    subscribe(getSubscriptionClient(HYPERLIQUID.isTestnet), (event) =>
      queryClient.setQueryData<TData>(queryKey, (data) =>
        latest.current.update(data, event),
      ),
    )
      .then((subscription) => {
        // The effect may have been torn down while subscribing.
        if (cancelled) subscription.unsubscribe()
        else sub = subscription
      })
      // The snapshot query still holds the last good data.
      .catch(() => {})

    return () => {
      cancelled = true
      sub?.unsubscribe()
    }
  }, [key, enabled, queryClient])
}

const subscribeConnectionState = (onChange: () => void) =>
  watchConnectionState(HYPERLIQUID.isTestnet, onChange)

const readConnectionState = () => getConnectionState(HYPERLIQUID.isTestnet)

/** Live state of the shared Hyperliquid websocket. */
export const useConnectionState = () =>
  useSyncExternalStore(subscribeConnectionState, readConnectionState)
