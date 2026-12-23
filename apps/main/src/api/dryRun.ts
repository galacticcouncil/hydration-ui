import { QUERY_KEY_BLOCK_PREFIX, safeStringify } from "@galacticcouncil/utils"
import { queryOptions } from "@tanstack/react-query"

import { evmAccountBindingQuery } from "@/api/evm"
import { decodeTx } from "@/modules/transactions/review/ReviewTransactionJsonView/ReviewTransactionJsonView.utils"
import { AnyPapiTx } from "@/modules/transactions/types"
import {
  containsEvmCall,
  prependEvmBindingTx,
} from "@/modules/transactions/utils/tx"
import { TProviderContext } from "@/providers/rpcProvider"

type DryRunCallArgs = Parameters<
  TProviderContext["papi"]["apis"]["DryRunApi"]["dry_run_call"]
>
type RuntimeCall = DryRunCallArgs[1]

/** The review step binds an unlinked account the same way before signing. */
export const withEvmBinding = async (
  rpc: TProviderContext,
  address: string,
  tx: AnyPapiTx,
) => {
  if (!containsEvmCall(tx)) return tx
  const isBound = await rpc.queryClient
    .fetchQuery({ ...evmAccountBindingQuery(rpc, address), staleTime: 0 })
    .catch(() => null)
  return isBound === false ? prependEvmBindingTx(rpc.papi, tx) : tx
}

/** null when the call would succeed or cannot be dry-run */
export const getDryRunError = async (
  rpc: TProviderContext,
  address: string,
  tx: AnyPapiTx,
  options?: DryRunCallArgs[3],
) => {
  const { papi, dryRunErrorDecoder } = rpc
  const { decodedCall } = await withEvmBinding(rpc, address, tx)
  const result = await papi.apis.DryRunApi.dry_run_call(
    { type: "system", value: { type: "Signed", value: address } },
    decodedCall as RuntimeCall,
    4,
    options,
  ).catch(() => null)
  if (!result?.success || result.value.execution_result.success) return null
  const { error } = result.value.execution_result.value
  return (await dryRunErrorDecoder.parseError(error)) ?? { name: error.type }
}

export const papiDryRunErrorQuery = (
  { papi, dryRunErrorDecoder }: TProviderContext,
  address: string,
  tx: AnyPapiTx,
  debug?: boolean,
) =>
  queryOptions({
    queryKey: [
      QUERY_KEY_BLOCK_PREFIX,
      "dryRun",
      "papi",
      address,
      safeStringify(tx.decodedCall),
    ],
    queryFn: async () => {
      try {
        const json = decodeTx(tx)
        const result = await papi.apis.DryRunApi.dry_run_call(
          {
            type: "system",
            value: {
              type: "Signed",
              value: address,
            },
          },
          // @ts-expect-error contains structured call data
          json,
          1,
        )

        if (!result.success || result.value.execution_result.success) {
          return null
        }

        const error = await dryRunErrorDecoder.parseError(
          result.value.execution_result.value.error,
        )

        if (debug && error) {
          console.log(new Date().toLocaleTimeString(), error.name, json)
        }

        return error
      } catch (error) {
        console.error(error)
        return null
      }
    },
  })
