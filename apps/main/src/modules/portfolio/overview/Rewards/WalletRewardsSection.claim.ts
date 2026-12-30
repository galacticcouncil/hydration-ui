import { useAccount } from "@galacticcouncil/web3-connect"
import { useMutation, useQuery } from "@tanstack/react-query"
import { useCallback } from "react"
import { useTranslation } from "react-i18next"

import { accountOpenGovVotesQuery } from "@/api/democracy"
import { useXykPools } from "@/api/pools"
import {
  rewardsDistributorAccountKey,
  useGetRewardsDistributorClaimCall,
} from "@/api/rewardsDistributor"
import { stakingPositionsQuery, useInvalidateStakeData } from "@/api/staking"
import {
  getClaimFarmRewardsTx,
  useLiquidityMiningRewards,
} from "@/modules/liquidity/components/PoolsHeader/ClaimRewardsButton.utils"
import { useUserAddress } from "@/modules/money-market/hooks"
import {
  useGetPlanTx,
  useGetRewardClaims,
} from "@/modules/money-market/rewards/useRewardClaims"
import { useWalletRewardsSectionData } from "@/modules/portfolio/overview/Rewards/WalletRewardsSection.data"
import { getClaimStakingTx } from "@/modules/staking/ClaimStaking.tx"
import { useProcessedVotes } from "@/modules/staking/Stake.data"
import { useCreateBatchTx } from "@/modules/transactions/hooks/useBatchTx"
import { useRpcProvider } from "@/providers/rpcProvider"
import { useToasts } from "@/states/toasts"

/** The rewards distributor's claim, or nothing when it has none to make. */
const useGetClaimDistributorTx = () => {
  const user = useUserAddress()
  const getClaimCall = useGetRewardsDistributorClaimCall()
  const getPlanTx = useGetPlanTx()

  return useCallback(async () => {
    const call = await getClaimCall()
    if (!user || !call) return undefined

    return getPlanTx([call], user)
  }, [getClaimCall, getPlanTx, user])
}

// @ts-expect-error Temporarily unused
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const useGetClaimStakingTx = () => {
  const rpc = useRpcProvider()
  const { papi } = rpc

  const { account } = useAccount()
  const address = account?.address

  const { data: stakingPositionsData } = useQuery(
    stakingPositionsQuery(rpc, address ?? ""),
  )
  const positionId = stakingPositionsData?.stakePositionId

  const { data: accountVotes, isSuccess: votesSuccess } = useQuery(
    accountOpenGovVotesQuery(rpc, address ?? ""),
  )
  const votes = accountVotes?.votes ?? []

  const { newProcessedVotesIds } = useProcessedVotes(votes, votesSuccess)

  return useCallback(() => {
    return positionId === undefined
      ? undefined
      : getClaimStakingTx(papi, positionId, newProcessedVotesIds)
  }, [papi, positionId, newProcessedVotesIds])
}

const useFormatClaimSources = () => {
  const { t, i18n } = useTranslation("wallet")
  const { incentives, farming, referral } = useWalletRewardsSectionData()

  return (hasIncentives = !incentives.isEmpty) =>
    new Intl.ListFormat(i18n.language).format([
      ...(hasIncentives ? [t("rewards.claim.source.incentives")] : []),
      ...(farming.isEmpty ? [] : [t("rewards.claim.source.farming")]),
      ...(referral.isEmpty ? [] : [t("rewards.claim.source.referrals")]),
    ])
}

export const useWalletRewardsClaimSources = () => useFormatClaimSources()()

export const useClaimAllWalletRewards = () => {
  const { t } = useTranslation("wallet")
  const rpc = useRpcProvider()
  const { papi } = rpc
  const toasts = useToasts()

  const { data: pools = [] } = useXykPools()

  const { rewards: miningRewards = [], refetch: refetchMiningRewards } =
    useLiquidityMiningRewards()

  const createBatch = useCreateBatchTx()

  const user = useUserAddress()
  const getRewardClaims = useGetRewardClaims()
  const getPlanTx = useGetPlanTx()
  const getClaimDistributorTx = useGetClaimDistributorTx()
  const walletRewards = useWalletRewardsSectionData()
  const invalidateStakeData = useInvalidateStakeData()
  const formatSources = useFormatClaimSources()

  return useMutation({
    mutationFn: async () => {
      const farmRewardsTx = getClaimFarmRewardsTx(papi, pools, miningRewards)
      const claimReferral = papi.tx.Referrals.claim_rewards()
      const claimDistributor = await getClaimDistributorTx()

      // `isEmpty` covers the distributor too; the controller has its own
      const borrow = walletRewards.incentives.isControllerEmpty
        ? { plans: [], skipped: undefined }
        : await getRewardClaims()
      const borrowTxs = user
        ? await Promise.all(borrow.plans.map((plan) => getPlanTx(plan, user)))
        : []

      const txs = [
        ...borrowTxs,
        ...(claimDistributor ? [claimDistributor] : []),
        ...(!walletRewards.farming.isEmpty ? farmRewardsTx : []),
        ...(!walletRewards.referral.isEmpty ? [claimReferral] : []),
      ]

      if (!txs.length && borrow.skipped) {
        toasts.error({ title: borrow.skipped.title })
        throw new Error("No reward can be claimed")
      }

      const sources = formatSources(!!borrowTxs.length || !!claimDistributor)

      const result = await createBatch({
        txs,
        transaction: {
          toasts: {
            submitted: t("rewards.claim.toasts.submitted", { sources }),
            success: t("rewards.claim.toasts.success", { sources }),
          },
          alerts: borrow.skipped && [borrow.skipped],
          invalidateQueries: claimDistributor
            ? [rewardsDistributorAccountKey(rpc)]
            : undefined,
        },
      })

      await Promise.all([
        ...(farmRewardsTx.length ? [refetchMiningRewards] : []),
        invalidateStakeData.mutateAsync(),
      ])

      return result
    },
  })
}
