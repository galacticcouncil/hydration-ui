import { safeStringify } from "@galacticcouncil/utils"
import {
  type ExtendedEvmCall,
  useEvmAddress,
} from "@galacticcouncil/web3-connect"
import { CallType } from "@galacticcouncil/xc-core"
import { useMutation } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import {
  type Abi,
  type Address,
  encodeFunctionData,
  erc20Abi,
  type Hex,
  isAddress,
} from "viem"

import { estimateGasLimit } from "@/api/evm"
import {
  HODLAR_ABI,
  HODLAR_VAULT,
  type HodlarAsset,
  type STABLES,
} from "@/modules/strategies/hodlar/config/deployment"
import { minimumShares } from "@/modules/strategies/hodlar/utils/quote"
import { useRpcProvider } from "@/providers/rpcProvider"
import { useTransactionsStore } from "@/states/transactions"

import { HODLAR_KEY, verifyDeployment } from "./useHodlar"

type HodlarWrite =
  | { kind: "approve"; asset: HodlarAsset; amount: bigint }
  | {
      kind: "deposit"
      asset: (typeof STABLES)[number]
      amount: bigint
      quote: bigint
    }
  | { kind: "request"; amount: bigint }
  | { kind: "claim"; id: bigint }

const encodeAction = (
  action: HodlarWrite,
): { to: Address; abi: Abi; data: Hex } => {
  switch (action.kind) {
    case "approve":
      return {
        to: action.asset.address,
        abi: erc20Abi,
        data: encodeFunctionData({
          abi: erc20Abi,
          functionName: "approve",
          args: [HODLAR_VAULT, action.amount],
        }),
      }
    case "deposit":
      return {
        to: HODLAR_VAULT,
        abi: HODLAR_ABI,
        data: encodeFunctionData({
          abi: HODLAR_ABI,
          functionName: "deposit",
          args: [
            action.asset.address,
            action.amount,
            minimumShares(action.quote),
          ],
        }),
      }
    case "request":
      return {
        to: HODLAR_VAULT,
        abi: HODLAR_ABI,
        data: encodeFunctionData({
          abi: HODLAR_ABI,
          functionName: "requestWithdrawal",
          args: [action.amount],
        }),
      }
    case "claim":
      return {
        to: HODLAR_VAULT,
        abi: HODLAR_ABI,
        data: encodeFunctionData({
          abi: HODLAR_ABI,
          functionName: "claim",
          args: [action.id],
        }),
      }
  }
}

export const useHodlarWrite = () => {
  const { t } = useTranslation("strategies")
  const rpc = useRpcProvider()
  const from = useEvmAddress()
  const createTransaction = useTransactionsStore((s) => s.createTransaction)
  return useMutation({
    mutationFn: async (action: HodlarWrite) => {
      if (!from || !isAddress(from)) throw new Error("Missing wallet")
      const { to, data, abi } = encodeAction(action)
      const dryRun = async () => {
        await verifyDeployment(rpc)
        await rpc.evm.call({ account: from, to, data })
        return undefined
      }
      await dryRun()
      const { gasLimit, maxFeePerGas, maxPriorityFeePerGas } =
        await estimateGasLimit({ evm: rpc.evm, gasLimit: "2000000" })
      const tx: ExtendedEvmCall = {
        type: CallType.Evm,
        from,
        to,
        data,
        abi: safeStringify(abi),
        gasLimit,
        maxFeePerGas: maxFeePerGas[0],
        maxPriorityFeePerGas: maxPriorityFeePerGas[0],
        dryRun,
      }
      await createTransaction(
        {
          tx,
          toasts: {
            submitted: t(`hodlar.tx.${action.kind}.submitted`),
            success: t(`hodlar.tx.${action.kind}.success`),
          },
          invalidateQueries: [HODLAR_KEY],
        },
        { resolveOn: "success" },
      )
    },
  })
}
