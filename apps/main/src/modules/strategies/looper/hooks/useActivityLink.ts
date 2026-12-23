import { neckwork } from "@galacticcouncil/utils"
import { queryOptions, useQuery } from "@tanstack/react-query"
import { type Hex } from "viem"

import { LOOPER_QUERY_KEY_PREFIX } from "@/modules/strategies/looper/config/constants"
import { type ActivityRow } from "@/modules/strategies/looper/utils/activity"
import { findLogExtrinsic } from "@/modules/strategies/looper/utils/logExtrinsic"
import { type TProviderContext, useRpcProvider } from "@/providers/rpcProvider"

type ActivityTx = Pick<ActivityRow, "block" | "transactionHash">

const activityExtrinsicQuery = (
  { evm, papi, papiClient }: TProviderContext,
  position: Hex,
  { block, transactionHash }: ActivityTx,
) =>
  queryOptions({
    queryKey: [
      LOOPER_QUERY_KEY_PREFIX,
      "activityExtrinsic",
      position,
      transactionHash,
    ],
    queryFn: async () => {
      const [{ logs }, at] = await Promise.all([
        evm.getTransactionReceipt({ hash: transactionHash }),
        papiClient._request<string | null>("chain_getBlockHash", [
          Number(block),
        ]),
      ])
      if (!at) throw new Error("Block not found")
      const events = await papi.query.System.Events.getValue({ at })
      return findLogExtrinsic(logs, events, position)
    },
    staleTime: Infinity,
  })

export const useActivityLink = (position: Hex, tx: ActivityTx) => {
  const rpc = useRpcProvider()
  const { data: index } = useQuery(activityExtrinsicQuery(rpc, position, tx))
  const block = Number(tx.block)

  return typeof index === "number"
    ? neckwork.extrinsic(block, index)
    : neckwork.block(block)
}
