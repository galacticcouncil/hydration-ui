import { buildClaimAllRewards } from "@galacticcouncil/money-market/core"
import type {
  ClaimableReward,
  MarketDescriptor,
  UserReserveIncentives,
} from "@galacticcouncil/money-market/types"
import Big from "big.js"
import {
  encodeFunctionData,
  erc20Abi,
  formatUnits,
  type Hex,
  isAddressEqual,
  parseAbi,
} from "viem"

import {
  getOwedReward,
  type RewardsClaimsFile,
} from "@/api/rewardsDistributor.utils"
import { MIN_CLAIMABLE_INCENTIVES_USDT } from "@/modules/money-market/constants"
import { reserveAssetId } from "@/modules/money-market/reserves/reserves"
import { EVM_CALL_GAS } from "@/modules/strategies/bil/config/constants"
import { type BatchEvmCall } from "@/modules/strategies/bil/hooks/useVaultWrites"
import { LOOPER_POSITION_ABI } from "@/modules/strategies/looper/config/abi"
import {
  LOOPER_CLAIM_GAS,
  LOOPER_MAX_CLAIMS,
  LOOPER_MAX_CLAIMS_GAS,
  LOOPER_PRIME_CLAIM_GAS,
  LOOPER_PRIME_FORWARD_GAS,
} from "@/modules/strategies/looper/config/constants"
import { scaleHuman } from "@/utils/formatting"

/** The position is the account that earns, so it has to claim itself, via `execute`. */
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
    gas: LOOPER_CLAIM_GAS,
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
  owed: bigint
  heldInPosition: bigint
  ownerPrimeBalance: bigint
  existentialDeposit: bigint
  isBlocked: boolean
}

/** A position's `execute` refuses calls to its own collateral and debt tokens. */
export const isPrimeBlocked = (
  prime: Hex,
  loop: { collateral: Hex; debt: Hex },
) => isAddressEqual(prime, loop.collateral) || isAddressEqual(prime, loop.debt)

type PrimeAmounts = Pick<
  PositionPrimeClaim,
  | "owed"
  | "heldInPosition"
  | "ownerPrimeBalance"
  | "existentialDeposit"
  | "isBlocked"
>

// An empty account can't receive less than the existential deposit.
const isPrimeClaimed = ({
  owed,
  heldInPosition,
  existentialDeposit,
  isBlocked,
}: PrimeAmounts) =>
  !isBlocked && owed > 0n && (owed >= existentialDeposit || heldInPosition > 0n)

export const getPrimeForwardAmount = (amounts: PrimeAmounts): bigint => {
  const total =
    amounts.heldInPosition + (isPrimeClaimed(amounts) ? amounts.owed : 0n)
  const forwards =
    !amounts.isBlocked &&
    total > 0n &&
    (total >= amounts.existentialDeposit || amounts.ownerPrimeBalance > 0n)

  return forwards ? total : 0n
}

/** The distributor pays the position, which forwards it to the owner via `execute`. */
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
    gas: LOOPER_PRIME_CLAIM_GAS,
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
    gas: LOOPER_PRIME_FORWARD_GAS,
  }

  return [
    ...(isPrimeClaimed(amounts) ? [claimCall] : []),
    ...(forward > 0n ? [forwardCall] : []),
  ]
}

/** The inner calls' gas must stay under the permit's cap. */
export const fitsClaimBatch = (
  batch: BatchEvmCall[],
  claim: BatchEvmCall[],
): boolean => {
  const calls = [...batch, ...claim]
  const gas = calls.reduce((sum, call) => sum + (call.gas ?? EVM_CALL_GAS), 0n)

  return calls.length <= LOOPER_MAX_CLAIMS && gas <= LOOPER_MAX_CLAIMS_GAS
}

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

export type ClaimableRow = {
  assetId: string
  symbol: string
  amount: string
  amountUsd: string
}

type LooperClaimPosition = {
  isClaimable: boolean
  rewards: ClaimableReward[]
  usd: number
  /** Raw PRIME amounts. */
  prime?: {
    forward: bigint
    forwardUsd: string
    pending: bigint
    owed: bigint
    isBlocked: boolean
  }
}

/** Whether it earned PRIME that it can't pass on to its owner. */
export const hasBlockedPrime = (prime: LooperClaimPosition["prime"]) =>
  !!prime?.isBlocked && (prime.owed > 0n || prime.pending > 0n)

type LooperClaimPrime = { id: string; symbol: string; decimals: number }

export const getLooperClaimSummary = <P extends LooperClaimPosition>({
  positions,
  prime,
  market,
}: {
  positions: P[]
  prime: LooperClaimPrime | undefined
  market: MarketDescriptor
}) => {
  const claimable = positions.filter(({ isClaimable }) => isClaimable)

  const gdotRows: ClaimableRow[] = mergeRewards(
    claimable.flatMap((p) => p.rewards),
  ).map((reward) => ({
    assetId: reserveAssetId(reward.rewardTokenAddress, market),
    symbol: reward.rewardTokenSymbol,
    amount: reward.amount,
    amountUsd: reward.amountUsd,
  }))

  const primeForward = claimable.reduce(
    (sum, p) => sum + (p.prime?.forward ?? 0n),
    0n,
  )
  const primeRows: ClaimableRow[] =
    prime && primeForward > 0n
      ? [
          {
            assetId: prime.id,
            symbol: prime.symbol,
            amount: scaleHuman(primeForward, prime.decimals),
            amountUsd: claimable
              .reduce((sum, p) => sum.plus(p.prime?.forwardUsd ?? 0), Big(0))
              .toFixed(),
          },
        ]
      : []
  const rows = [...gdotRows, ...primeRows]

  return {
    claimable,
    rows,
    claimableUsd: claimable.reduce((sum, { usd }) => sum + usd, 0),
    /** Raw PRIME. */
    primePending: positions.reduce(
      (sum, p) => sum + (p.prime?.pending ?? 0n),
      0n,
    ),
    hasBlockedPrime: positions.some(({ prime }) => hasBlockedPrime(prime)),
  }
}

type Read<T> = { data?: T; isPending: boolean }

export type PrimeProgram = {
  deployed: Read<boolean>
  root: Read<Hex | null>
  /** The live root's file, null while it isn't served. */
  tree: Read<Pick<RewardsClaimsFile, "claims"> | null>
  latest: Read<object | null>
  /** Raw PRIME by lowercase position address. */
  claimed: ReadonlyMap<string, Read<bigint>>
  decimals: number | undefined
  priceUsd: Read<string>
}

type EarnedPrime = {
  /** `amount` is in PRIME, `usd` at its price today. */
  rewards: { amount: number; usd: number } | null
  /** The part of `rewards` already claimed. */
  claimedUsd: number | null
  isLoading: boolean
}

const NOTHING_EARNED: EarnedPrime = {
  rewards: { amount: 0, usd: 0 },
  claimedUsd: 0,
  isLoading: false,
}

const missing = ({ isPending }: Read<unknown>): EarnedPrime => ({
  rewards: null,
  claimedUsd: null,
  isLoading: isPending,
})

export const getEarnedPrime = (
  position: Hex,
  program: PrimeProgram | null,
): EarnedPrime => {
  if (!program) return NOTHING_EARNED
  const { deployed, root, tree, latest, decimals, priceUsd } = program

  if (deployed.data === undefined) return missing(deployed)
  if (!deployed.data) return NOTHING_EARNED

  if (root.data === undefined) return missing(root)
  if (root.data && !tree.data) return missing(tree)
  if (!root.data && !latest.data)
    return latest.data === null ? NOTHING_EARNED : missing(latest)

  const account = position.toLowerCase()
  const claimed = program.claimed.get(account) ?? { isPending: false }
  if (claimed.data === undefined) return missing(claimed)
  const claimable = BigInt(tree.data?.claims[account]?.claimable ?? 0)
  const earned = claimed.data + getOwedReward(claimable, claimed.data)
  if (earned === 0n) return NOTHING_EARNED

  const price = Number(priceUsd.data ?? 0)
  if (decimals === undefined || !(price > 0)) return missing(priceUsd)
  const amount = Number(formatUnits(earned, decimals))
  return {
    rewards: { amount, usd: amount * price },
    claimedUsd: Number(formatUnits(claimed.data, decimals)) * price,
    isLoading: false,
  }
}
