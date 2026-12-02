import { useAccount } from "@galacticcouncil/web3-connect"
import { useQueryClient } from "@tanstack/react-query"
import { useMemo } from "react"

import { neckworkClient } from "@/api/neckwork"
import { useXcIntentsClient } from "@/api/xcIntents"
import { createToastProcessorFn } from "@/modules/transactions/utils/toasts"
import { useRpcProvider } from "@/providers/rpcProvider"

export const useTransactionToastProcessorFn = () => {
  const { account } = useAccount()
  const queryClient = useQueryClient()
  const { evm } = useRpcProvider()
  const xcIntentsClient = useXcIntentsClient()

  return useMemo(
    () =>
      createToastProcessorFn(
        account?.address ?? "",
        queryClient,
        neckworkClient,
        evm,
        xcIntentsClient,
      ),
    [account?.address, queryClient, evm, xcIntentsClient],
  )
}
