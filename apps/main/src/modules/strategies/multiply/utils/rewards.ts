import { buildClaimAllRewards } from "@galacticcouncil/money-market/core"
import type {
  ClaimableReward,
  UserReserveIncentives,
} from "@galacticcouncil/money-market/types"
import Big from "big.js"
import { encodeFunctionData, type Hex } from "viem"

import { type BatchEvmCall } from "@/modules/strategies/bil/hooks/useVaultWrites"
import { LOOPER_POSITION_ABI } from "@/modules/strategies/multiply/config/abi"
import { MULTIPLY_CLAIM_GAS } from "@/modules/strategies/multiply/config/constants"

/**
 * Claims everything a position has accrued straight to `to`. The position is
 * the account that earns, so it has to make the claim itself, via `execute`.
 */
export const buildPositionClaimCalls = (
  position: Hex,
  userIncentives: UserReserveIncentives[],
  to: Hex,
): BatchEvmCall[] =>
  buildClaimAllRewards({ userIncentives, to }).map((claim) => ({
    to: position,
    data: encodeFunctionData({
      abi: LOOPER_POSITION_ABI,
      functionName: "execute",
      args: [claim.to, 0n, claim.data],
    }),
    abi: [...LOOPER_POSITION_ABI],
    gas: MULTIPLY_CLAIM_GAS,
  }))

export const sumRewardsUsd = (rewards: ClaimableReward[]): string =>
  rewards.reduce((sum, r) => sum.plus(r.amountUsd), Big(0)).toFixed()

/** One entry per reward token, however many positions earned it. */
export const mergeRewards = (rewards: ClaimableReward[]): ClaimableReward[] => {
  const merged = new Map<Hex, ClaimableReward>()

  for (const reward of rewards) {
    const seen = merged.get(reward.rewardTokenAddress)
    merged.set(
      reward.rewardTokenAddress,
      seen
        ? {
            ...seen,
            amount: Big(seen.amount).plus(reward.amount).toFixed(),
            amountUsd: Big(seen.amountUsd).plus(reward.amountUsd).toFixed(),
          }
        : reward,
    )
  }

  return [...merged.values()]
}
