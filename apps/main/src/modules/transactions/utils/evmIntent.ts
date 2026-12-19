import {
  catchError,
  defer,
  firstValueFrom,
  Observable,
  of,
  retry,
  timeout,
} from "rxjs"

import { getIntentIdFromEvents } from "@/modules/transactions/utils/toasts/successToastUpdate"
import { type TProviderContext } from "@/providers/rpcProvider"
import { type TSuccessResult } from "@/states/transactions"

const READ_RETRY_DELAY_MS = 500
// Success waits for this read, so it has to end before the block is finalized
const READ_TIMEOUT_MS = 5_000

type BlockEvent = {
  readonly phase: { readonly type: string; readonly value?: number }
  readonly event: {
    readonly type: string
    readonly value: { readonly type: string; readonly value?: unknown }
  }
}

export const getEvmTxIntentId = (
  events: ReadonlyArray<BlockEvent>,
  txHash: string,
): string | null => {
  const executed = events.find(({ event }) => {
    if (event.type !== "Ethereum" || event.value.type !== "Executed")
      return false
    const { transaction_hash } = event.value.value as {
      transaction_hash?: unknown
    }
    return transaction_hash === txHash
  })
  if (executed?.phase.type !== "ApplyExtrinsic") return null

  const extrinsicIndex = executed.phase.value
  return getIntentIdFromEvents(
    events
      .filter(
        ({ phase }) =>
          phase.type === "ApplyExtrinsic" && phase.value === extrinsicIndex,
      )
      .map(({ event }) => event),
  )
}

/**
 * An EVM receipt carries no substrate events, so the id of the intent it placed
 * is read from its block.
 */
export const withEvmIntentId = async (
  { papi, papiClient }: Pick<TProviderContext, "papi" | "papiClient">,
  result: TSuccessResult,
): Promise<TSuccessResult> => {
  if (!("transactionHash" in result)) return result

  const intentId$: Observable<string | null> = defer(async () => {
    const at = await papiClient._request<string | null>("chain_getBlockHash", [
      Number(result.blockNumber),
    ])
    if (!at) throw new Error("Block not found")

    const events = await papi.query.System.Events.getValue({ at })
    const id = getEvmTxIntentId(events, result.transactionHash)
    if (!id) throw new Error("Intent not found")
    return id
  })

  const intentId = await firstValueFrom(
    intentId$.pipe(
      // The node may not have imported the receipt's block yet
      retry({ delay: READ_RETRY_DELAY_MS }),
      timeout(READ_TIMEOUT_MS),
      catchError(() => of(null)),
    ),
  )

  return intentId ? { ...result, intentId } : result
}
