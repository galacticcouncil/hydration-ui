import {
  buildClaimAllRewards,
  buildClaimReward,
} from "@galacticcouncil/money-market/core"
import {
  useClaimableRewards,
  useUserIncentives,
} from "@galacticcouncil/money-market/react"
import { type ActionPlan } from "@galacticcouncil/money-market/types"
import { useAccount } from "@galacticcouncil/web3-connect"
import { useMutation, useQuery } from "@tanstack/react-query"
import Big from "big.js"
import { useCallback } from "react"
import { useTranslation } from "react-i18next"

import { accountOpenGovVotesQuery } from "@/api/democracy"
import { getDryRunError } from "@/api/dryRun"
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
import {
  fetchFeePerGas,
  planToTransaction,
} from "@/modules/money-market/actions/planToTransaction"
import { useUserAddress } from "@/modules/money-market/hooks"
import { useWalletRewardsSectionData } from "@/modules/portfolio/overview/Rewards/WalletRewardsSection.data"
import { selectRewardClaims } from "@/modules/portfolio/overview/Rewards/WalletRewardsSection.utils"
import { getClaimStakingTx } from "@/modules/staking/ClaimStaking.tx"
import { useProcessedVotes } from "@/modules/staking/Stake.data"
import { useCreateBatchTx } from "@/modules/transactions/hooks/useBatchTx"
import { type AnyPapiTx } from "@/modules/transactions/types"
import { isPapiTransaction } from "@/modules/transactions/utils/polkadot"
import { transformEvmCallToPapiTx } from "@/modules/transactions/utils/tx"
import { isEvmCall } from "@/modules/transactions/utils/xcm"
import { useRpcProvider } from "@/providers/rpcProvider"
import { useToasts } from "@/states/toasts"

/** Turns a plan into an extrinsic that can be batched with the other claims. */
const useGetPlanTx = () => {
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

/** The money market's claims that would go through, and the rewards left out. */
const useGetClaimBorrowTxs = () => {
  const rpc = useRpcProvider()
  const { account } = useAccount()
  const address = account?.address
  const user = useUserAddress()
  const { data: userIncentives } = useUserIncentives(user)
  const { data: rewards } = useClaimableRewards(user)
  const getPlanTx = useGetPlanTx()

  return useCallback(async () => {
    if (!address || !user || !userIncentives || !rewards)
      throw new Error("User incentives not found")

    return selectRewardClaims<AnyPapiTx>({
      all: await getPlanTx(
        buildClaimAllRewards({ userIncentives, to: user }),
        user,
      ),
      getEach: () =>
        Promise.all(
          rewards
            .filter(({ amount }) => Big(amount).gt(0))
            .map(async (reward) => ({
              symbol: reward.rewardTokenSymbol,
              tx: await getPlanTx(
                buildClaimReward({ reward, userIncentives, to: user }),
                user,
              ),
            })),
        ),
      passes: async (tx) => {
        const error = await getDryRunError(rpc, address, tx, { at: "best" })
        if (error) console.error("Rewards claim dry run failed", error)
        return !error
      },
    })
  }, [address, getPlanTx, rewards, rpc, user, userIncentives])
}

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
  const { t, i18n } = useTranslation("wallet")
  const rpc = useRpcProvider()
  const { papi } = rpc
  const toasts = useToasts()

  const { data: pools = [] } = useXykPools()

  const { rewards: miningRewards = [], refetch: refetchMiningRewards } =
    useLiquidityMiningRewards()

  const createBatch = useCreateBatchTx()

  const getClaimBorrowTxs = useGetClaimBorrowTxs()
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
        ? { txs: [], skipped: [] }
        : await getClaimBorrowTxs()

      const txs = [
        ...borrow.txs,
        ...(claimDistributor ? [claimDistributor] : []),
        ...(!walletRewards.farming.isEmpty ? farmRewardsTx : []),
        ...(!walletRewards.referral.isEmpty ? [claimReferral] : []),
      ]

      const symbols = new Intl.ListFormat(i18n.language).format(borrow.skipped)
      if (!txs.length && symbols) {
        toasts.error({ title: t("rewards.claim.skipped", { symbols }) })
        throw new Error("No reward can be claimed")
      }

      const sources = formatSources(!!borrow.txs.length || !!claimDistributor)

      const result = await createBatch({
        txs,
        transaction: {
          toasts: {
            submitted: t("rewards.claim.toasts.submitted", { sources }),
            success: t("rewards.claim.toasts.success", { sources }),
          },
          alerts: symbols
            ? [
                {
                  variant: "warning",
                  title: t("rewards.claim.skipped", { symbols }),
                  description: t("rewards.claim.skipped.description"),
                },
              ]
            : undefined,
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
