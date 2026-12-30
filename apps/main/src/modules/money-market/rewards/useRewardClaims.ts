import {
  buildClaimAllRewards,
  buildClaimReward,
} from "@galacticcouncil/money-market/core"
import {
  useClaimableRewards,
  useUserIncentives,
} from "@galacticcouncil/money-market/react"
import {
  type ActionPlan,
  type ClaimableReward,
} from "@galacticcouncil/money-market/types"
import { useAccount } from "@galacticcouncil/web3-connect"
import Big from "big.js"
import { useCallback } from "react"
import { useTranslation } from "react-i18next"

import { getDryRunError } from "@/api/dryRun"
import {
  fetchFeePerGas,
  planToTransaction,
} from "@/modules/money-market/actions/planToTransaction"
import { useUserAddress } from "@/modules/money-market/hooks"
import { selectRewardClaims } from "@/modules/money-market/rewards/selectRewardClaims"
import { isPapiTransaction } from "@/modules/transactions/utils/polkadot"
import { transformEvmCallToPapiTx } from "@/modules/transactions/utils/tx"
import { isEvmCall } from "@/modules/transactions/utils/xcm"
import { useRpcProvider } from "@/providers/rpcProvider"
import { type TransactionAlert } from "@/states/transactions"

/** Turns a plan into an extrinsic that can be dry-run or batched with others. */
export const useGetPlanTx = () => {
  const { papi, evm } = useRpcProvider()

  return useCallback(
    async (plan: ActionPlan, from: string) => {
      const feePerGas = await fetchFeePerGas(evm)
      const tx = planToTransaction(plan, { papi, from, feePerGas })

      if (isEvmCall(tx)) {
        return papi.tx.Dispatcher.dispatch_evm_call({
          call: transformEvmCallToPapiTx(papi, tx).decodedCall,
        })
      }
      if (isPapiTransaction(tx)) return tx

      throw new Error("Invalid claim transaction")
    },
    [papi, evm],
  )
}

type RewardClaims = {
  plans: ActionPlan[]
  /** Names the rewards left out, absent when there are none. */
  skipped: (TransactionAlert & { title: string }) | undefined
}

/**
 * The money market's claims that would go through, of every reward or of
 * `only` one.
 */
export const useGetRewardClaims = () => {
  const { t, i18n } = useTranslation()
  const rpc = useRpcProvider()
  const { account } = useAccount()
  const address = account?.address
  const user = useUserAddress()
  const { data: userIncentives } = useUserIncentives(user)
  const { data: rewards } = useClaimableRewards(user)
  const getPlanTx = useGetPlanTx()

  return useCallback(
    async (only?: ClaimableReward): Promise<RewardClaims> => {
      if (!address || !user || !userIncentives || !rewards)
        throw new Error("User incentives not found")

      const buildOne = (reward: ClaimableReward) =>
        buildClaimReward({ reward, userIncentives, to: user })

      const { txs, skipped } = await selectRewardClaims<ActionPlan>({
        all: only
          ? buildOne(only)
          : buildClaimAllRewards({ userIncentives, to: user }),
        getEach: async () =>
          (only ? [only] : rewards.filter(({ amount }) => Big(amount).gt(0)))
            // one plan each, so that a refused one is left out alone
            .map((reward) => ({
              symbol: reward.rewardTokenSymbol,
              tx: buildOne(reward),
            })),
        passes: async (plan) => {
          const tx = await getPlanTx(plan, user)
          const error = await getDryRunError(rpc, address, tx, { at: "best" })
          if (error) console.error("Rewards claim dry run failed", error)
          return !error
        },
      })

      return {
        plans: txs,
        skipped: skipped.length
          ? {
              variant: "warning",
              title: t("rewards.claim.skipped", {
                symbols: new Intl.ListFormat(i18n.language).format(skipped),
              }),
              description: t("rewards.claim.skipped.description"),
            }
          : undefined,
      }
    },
    [address, getPlanTx, i18n.language, rewards, rpc, t, user, userIncentives],
  )
}
