import { type ClaimableReward } from "@galacticcouncil/money-market/types"
import { useMutation } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"

import {
  rewardsDistributorAccountKey,
  useGetRewardsDistributorClaimCall,
} from "@/api/rewardsDistributor"
import { useActionPlanMutation } from "@/modules/money-market/actions/useActionPlanMutation"
import { useGetRewardClaims } from "@/modules/money-market/rewards/useRewardClaims"
import { useRpcProvider } from "@/providers/rpcProvider"
import { useToasts } from "@/states/toasts"
import { type TransactionToasts } from "@/states/transactions"

/** What one claim collects from each of the two payers. */
export type RewardsClaimSelection = {
  /** Every reward token the money market's controller holds, one, or none. */
  controller: "all" | ClaimableReward | undefined
  distributor: boolean
  /** Replace the general ones when no reward is left out. */
  toasts?: TransactionToasts
}

/**
 * Claims what the money market's controller and the rewards distributor hold
 * for the account, in one transaction, or only the part `selection` names.
 * Rewards the controller can't pay out are left out and named in the review.
 */
export const useClaimRewards = () => {
  const { t } = useTranslation("borrow")
  const rpc = useRpcProvider()
  const toasts = useToasts()
  const getRewardClaims = useGetRewardClaims()
  const getClaimDistributorCall = useGetRewardsDistributorClaimCall()
  const { mutateAsync: submitPlan } = useActionPlanMutation()

  return useMutation({
    mutationFn: async (selection: RewardsClaimSelection) => {
      const { controller } = selection
      // left out when it has nothing to pay: its claim would be an empty call
      const { plans, skipped } = controller
        ? await getRewardClaims(controller === "all" ? undefined : controller)
        : { plans: [], skipped: undefined }
      const claimDistributor = selection.distributor
        ? await getClaimDistributorCall()
        : undefined

      const plan = [
        ...plans.flat(),
        ...(claimDistributor ? [claimDistributor] : []),
      ]
      if (!plan.length) {
        if (skipped) toasts.error({ title: skipped.title })
        throw new Error("No rewards to claim")
      }

      return submitPlan({
        plan,
        toasts: (!skipped && selection.toasts) || {
          submitted: t("rewards.toasts.submitted"),
          success: t("rewards.toasts.success"),
        },
        alerts: skipped && [skipped],
        invalidateQueries: claimDistributor
          ? [rewardsDistributorAccountKey(rpc)]
          : undefined,
      })
    },
  })
}
