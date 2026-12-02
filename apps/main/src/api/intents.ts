import { keepPreviousData, queryOptions, useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { clamp } from "remeda"

import { bestNumberQuery } from "@/api/chain"
import { usePapiEntries } from "@/hooks/usePapiEntries"
import { Papi, TProviderContext, useRpcProvider } from "@/providers/rpcProvider"
import { useHasIntentPallet } from "@/states/intents"

/** Prefix of every intent query; invalidating it refreshes them all */
export const INTENTS_QUERY_KEY = ["intents"]

type IntentValue = NonNullable<
  Awaited<ReturnType<Papi["query"]["Intent"]["Intents"]["getValue"]>>
>

export type AccountIntentEntry = {
  id: bigint
  intent: IntentValue
}

const useAccountIntentIds = (address: string) => {
  const { isReady } = useRpcProvider()
  const hasIntentPallet = useHasIntentPallet()

  const queryEnabled = hasIntentPallet && isReady && !!address
  const { data, isLoading, isError } = usePapiEntries(
    "Intent.AccountIntents",
    [address],
    { enabled: queryEnabled },
  )

  const ids = useMemo(
    () => (queryEnabled ? (data ?? []).map(({ keyArgs }) => keyArgs[1]) : []),
    [data, queryEnabled],
  )

  return { ids, isLoading: queryEnabled && isLoading, isError }
}

export const useAccountIntents = (address: string) => {
  const { papi } = useRpcProvider()
  const hasIntentPallet = useHasIntentPallet()
  const {
    ids,
    isLoading: isIdsLoading,
    isError: isIdsError,
  } = useAccountIntentIds(address)

  const {
    data: pairs,
    isLoading: isValuesLoading,
    isError: isValuesError,
  } = useQuery({
    queryKey: [...INTENTS_QUERY_KEY, "values", ids.map(String)],
    enabled: hasIntentPallet && ids.length > 0,
    staleTime: Infinity,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const values = await papi.query.Intent.Intents.getValues(
        ids.map((id) => [id] as const),
        { at: "best" },
      )

      return ids.map((id, index): [bigint, IntentValue | null] => [
        id,
        values[index] ?? null,
      ])
    },
  })

  const data = useMemo<Array<AccountIntentEntry>>(() => {
    if (!hasIntentPallet) return []

    const byId = new Map(pairs ?? [])

    return ids.flatMap((id) => {
      const intent = byId.get(id)
      return intent ? [{ id, intent }] : []
    })
  }, [ids, pairs, hasIntentPallet])

  return {
    data,
    isLoading: isIdsLoading || (ids.length > 0 && isValuesLoading),
    isError: isIdsError || isValuesError,
  }
}

export const maxIntentDurationQuery = (context: TProviderContext) => {
  const { papi, isReady } = context

  return queryOptions({
    enabled: isReady,
    staleTime: Infinity,
    queryKey: [...INTENTS_QUERY_KEY, "maxAllowedIntentDuration"],
    queryFn: async () => {
      const maxIntentDuration =
        await papi.constants.Intent.MaxAllowedIntentDuration()
      return Number(maxIntentDuration - 60_000n) // safety margin of 60 seconds
    },
  })
}

/**
 * Intent deadline `durationMs` from the latest block's timestamp (chain time,
 * not the local clock), capped at the pallet's max allowed duration.
 */
export const getIntentDeadline = async (
  rpc: TProviderContext,
  durationMs: number,
): Promise<bigint> => {
  const [maxDurationMs, { timestamp }] = await Promise.all([
    rpc.queryClient.ensureQueryData(maxIntentDurationQuery(rpc)),
    rpc.queryClient.ensureQueryData(bestNumberQuery(rpc)),
  ])

  return BigInt(timestamp + clamp(durationMs, { min: 1, max: maxDurationMs }))
}

/**
 * An intent as submitted, read from storage at the block that added it, since
 * a finished intent is gone from current storage. Null when that block's state
 * doesn't hold it.
 */
export const submittedIntentQuery = (
  { papi, papiClient, isReady }: TProviderContext,
  intentId: string,
  block: number,
) =>
  queryOptions({
    queryKey: ["submittedIntent", intentId],
    enabled: isReady,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const at = await papiClient._request<string>("chain_getBlockHash", [
        block,
      ])
      const intent = await papi.query.Intent.Intents.getValue(
        BigInt(intentId),
        { at },
      )
      return intent ?? null
    },
  })
