import { buildClaimAllRewards } from "@galacticcouncil/money-market/core"
import type {
  ClaimableReward,
  UserReserveIncentives,
} from "@galacticcouncil/money-market/types"
import Big from "big.js"
import { encodeFunctionData, erc20Abi, type Hex, parseAbi } from "viem"

import { MIN_CLAIMABLE_INCENTIVES_USDT } from "@/modules/money-market/constants"
import { EVM_CALL_GAS } from "@/modules/strategies/bil/config/constants"
import { type BatchEvmCall } from "@/modules/strategies/bil/hooks/useVaultWrites"
import { LOOPER_POSITION_ABI } from "@/modules/strategies/multiply/config/abi"
import {
  MULTIPLY_CLAIM_GAS,
  MULTIPLY_MAX_CLAIMS,
  MULTIPLY_MAX_CLAIMS_GAS,
  MULTIPLY_PRIME_CLAIM_GAS,
  MULTIPLY_PRIME_FORWARD_GAS,
} from "@/modules/strategies/multiply/config/constants"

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

const DISTRIBUTOR_CLAIM_ABI = parseAbi([
  "function claim(address account, address reward, uint256 claimable, bytes32[] proof)",
])

export type PositionPrimeClaim = {
  position: Hex
  owner: Hex
  distributor: Hex
  prime: Hex
  /** Cumulative amount in the tree, the leaf the proof is for. */
  claimable: bigint
  proof: Hex[]
  /** claimable minus what the distributor has already paid the position. */
  owed: bigint
  /** PRIME the position holds before the claim. */
  heldInPosition: bigint
  ownerPrimeBalance: bigint
  existentialDeposit: bigint
}

type PrimeAmounts = Pick<
  PositionPrimeClaim,
  "owed" | "heldInPosition" | "ownerPrimeBalance" | "existentialDeposit"
>

// An empty account can't receive less than the existential deposit.
const isPrimeClaimed = ({
  owed,
  heldInPosition,
  existentialDeposit,
}: PrimeAmounts) =>
  owed > 0n && (owed >= existentialDeposit || heldInPosition > 0n)

/**
 * The PRIME a position's claim moves into the owner's wallet: what it is owed
 * and already holds, or nothing when the transfer would be under the
 * existential deposit into a wallet without PRIME.
 */
export const getPrimeForwardAmount = (amounts: PrimeAmounts): bigint => {
  const total =
    amounts.heldInPosition + (isPrimeClaimed(amounts) ? amounts.owed : 0n)
  const forwards =
    total > 0n &&
    (total >= amounts.existentialDeposit || amounts.ownerPrimeBalance > 0n)

  return forwards ? total : 0n
}

/**
 * The distributor pays a position's PRIME to the position, so the position
 * then forwards it, with any PRIME it already held, to the owner via `execute`.
 */
export const buildPositionPrimeClaimCalls = ({
  position,
  owner,
  distributor,
  prime,
  claimable,
  proof,
  ...amounts
}: PositionPrimeClaim): BatchEvmCall[] => {
  const forward = getPrimeForwardAmount(amounts)

  const claimCall: BatchEvmCall = {
    to: distributor,
    data: encodeFunctionData({
      abi: DISTRIBUTOR_CLAIM_ABI,
      functionName: "claim",
      args: [position, prime, claimable, proof],
    }),
    abi: [...DISTRIBUTOR_CLAIM_ABI],
    gas: MULTIPLY_PRIME_CLAIM_GAS,
  }
  const forwardCall: BatchEvmCall = {
    to: position,
    data: encodeFunctionData({
      abi: LOOPER_POSITION_ABI,
      functionName: "execute",
      args: [
        prime,
        0n,
        encodeFunctionData({
          abi: erc20Abi,
          functionName: "transfer",
          args: [owner, forward],
        }),
      ],
    }),
    abi: [...LOOPER_POSITION_ABI],
    gas: MULTIPLY_PRIME_FORWARD_GAS,
  }

  return [
    ...(isPrimeClaimed(amounts) ? [claimCall] : []),
    ...(forward > 0n ? [forwardCall] : []),
  ]
}

/**
 * Whether one more position's claim fits the batch: every inner call's gas
 * adds to the permit's, which has to stay under its cap. A call without its
 * own gas gets the batch's default.
 */
export const fitsClaimBatch = (
  batch: BatchEvmCall[],
  claim: BatchEvmCall[],
): boolean => {
  const calls = [...batch, ...claim]
  const gas = calls.reduce((sum, call) => sum + (call.gas ?? EVM_CALL_GAS), 0n)

  return calls.length <= MULTIPLY_MAX_CLAIMS && gas <= MULTIPLY_MAX_CLAIMS_GAS
}

/**
 * A position is claimed once its GDOT and PRIME together pass the minimum, and
 * listed while it has that, or PRIME from a closed epoch still on its way.
 */
export const getPositionRewardsListing = ({
  rewardsUsd,
  primeUsd,
  hasPendingPrime,
}: {
  rewardsUsd: string
  primeUsd: string
  hasPendingPrime: boolean
}) => {
  const usd = Number(Big(rewardsUsd).plus(primeUsd))
  const isClaimable = usd >= MIN_CLAIMABLE_INCENTIVES_USDT

  return { usd, isClaimable, isListed: isClaimable || hasPendingPrime }
}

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
