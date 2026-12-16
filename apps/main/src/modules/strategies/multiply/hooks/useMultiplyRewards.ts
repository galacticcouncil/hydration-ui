import {
  readPositions,
  readUserIncentives,
  summarizeAccount,
  summarizeReserves,
  summarizeRewards,
} from "@galacticcouncil/money-market/core"
import {
  useMarketReserves,
  useMoneyMarket,
} from "@galacticcouncil/money-market/react"
import { getAssetIdFromAddress } from "@galacticcouncil/utils"
import { useEvmAddress } from "@galacticcouncil/web3-connect"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import Big from "big.js"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import { chunk } from "remeda"
import { type Hex } from "viem"

import {
  rewardsDistributorAccountKey,
  rewardsDistributorAccountQuery,
  rewardsDistributorAccruedTreeQuery,
  rewardsDistributorPendingRootQuery,
  rewardsDistributorTimelockQuery,
  useRewardPriceUsd,
  useRewardsDistributorAccounts,
} from "@/api/rewardsDistributor"
import {
  getHollarDebtUsd,
  getPositionRewardsProgram,
  getRewardsReadTime,
  type PositionRewardsProgram,
} from "@/api/rewardsDistributor.utils"
import { DEFAULT_MARKET } from "@/modules/money-market/hooks"
import {
  type BatchEvmCall,
  useVaultEvmCall,
} from "@/modules/strategies/bil/hooks/useVaultWrites"
import { LOOPER_POSITION_ABI } from "@/modules/strategies/multiply/config/abi"
import { MULTIPLY_QUERY_KEY_PREFIX } from "@/modules/strategies/multiply/config/constants"
import { useLooper } from "@/modules/strategies/multiply/hooks/useLooperFactory"
import { useOwnedMultiplyPositions } from "@/modules/strategies/multiply/hooks/useMultiplyPositions"
import {
  buildPositionClaimCalls,
  buildPositionPrimeClaimCalls,
  fitsClaimBatch,
  getPositionRewardsListing,
  getPrimeForwardAmount,
  sumRewardsUsd,
} from "@/modules/strategies/multiply/utils/rewards"
import { useRpcProvider } from "@/providers/rpcProvider"
import { scaleHuman } from "@/utils/formatting"

const REFETCH_MS = 60_000
// positions read at a time, each a handful of money-market reads
const POSITION_CHUNK = 5

type PrimeClaimContext = {
  distributor: Hex
  reward: Hex
  ownerPrimeBalance: bigint
  existentialDeposit: bigint
}

export type PositionPrime = PositionRewardsProgram & {
  /** Raw PRIME a claim moves into the wallet: owed plus held, or nothing. */
  forward: bigint
  forwardUsd: string
  /** Raw PRIME from closed epochs whose root is not claimable yet. */
  pending: bigint
}

/**
 * What the account's positions have accrued, closed positions included: a
 * close pays no rewards out. GDOT from the money market's incentives
 * controller and, where the rewards distributor is deployed, PRIME, which the
 * programme pays to each position's own address. Listed by value, the highest
 * first; `byAddress` holds every owned position, listed or not.
 */
export const useMultiplyRewards = () => {
  const rpc = useRpcProvider()
  const { isReady } = rpc
  const evmAddress = useEvmAddress()
  const queryClient = useQueryClient()
  const { config, market } = useMoneyMarket()
  const { data: owned } = useOwnedMultiplyPositions()
  const { data: reserves } = useMarketReserves()
  const { factory } = useLooper()

  const { data, dataUpdatedAt } = useQuery({
    queryKey: [
      MULTIPLY_QUERY_KEY_PREFIX,
      "rewards",
      market.market,
      factory,
      evmAddress,
      owned?.map(({ address }) => address),
    ],
    enabled: isReady && !!owned,
    queryFn: async () => {
      const states = []
      for (const group of chunk(owned!, POSITION_CHUNK)) {
        states.push(
          ...(await Promise.all(
            group.map(async ({ id, address }) => {
              const [positions, userIncentives, params] = await Promise.all([
                readPositions(config, market, address),
                readUserIncentives(config, market, address),
                // the same query as the position's own read: fixed at open
                queryClient.ensureQueryData({
                  queryKey: [MULTIPLY_QUERY_KEY_PREFIX, "params", address],
                  queryFn: () =>
                    rpc.evm.readContract({
                      address,
                      abi: LOOPER_POSITION_ABI,
                      functionName: "params",
                    }),
                  staleTime: Infinity,
                  gcTime: Infinity,
                }),
              ])
              return {
                id,
                address,
                positions,
                userIncentives,
                collateral: params.collateral,
                collateralAssetId: getAssetIdFromAddress(params.collateral),
                debtAssetId: String(params.debtAssetId),
              }
            }),
          )),
        )
      }
      return states
    },
    refetchInterval: REFETCH_MS,
  })

  const distributor = useRewardsDistributorAccounts(
    owned?.map(({ address }) => address) ?? [],
  )
  const { isDeployed, reward, asset, latest, liveTree, root } = distributor
  const owner = evmAddress?.toLowerCase() as Hex | undefined
  // the pending and closed roots, as the wallet's accrued figures read them
  const { data: pending, dataUpdatedAt: pendingReadAt } = useQuery(
    rewardsDistributorPendingRootQuery(rpc, isDeployed, owner),
  )
  const { data: timelock } = useQuery(
    rewardsDistributorTimelockQuery(rpc, isDeployed, owner),
  )
  const { data: pendingTree } = useQuery(
    rewardsDistributorAccruedTreeQuery(rpc, pending?.root, owner),
  )
  const { data: closedTree } = useQuery(
    rewardsDistributorAccruedTreeQuery(rpc, latest?.latestTree?.root, owner),
  )
  // the owner's own PRIME decides whether a forward under the deposit can land
  const { data: ownerState } = useQuery(
    rewardsDistributorAccountQuery(rpc, reward, owner),
  )

  // the programme runs on the main market's reserves only
  const prime =
    isDeployed && asset && market.market === DEFAULT_MARKET ? asset : undefined
  // priced in the main market, as the programme's own figures are
  const primePriceUsd = useRewardPriceUsd(reward)

  const rewarded = useMemo(() => {
    if (!data || !reserves) return []

    const currentTimestamp = Math.floor(dataUpdatedAt / 1000)
    const summaries = summarizeReserves({ ...reserves, currentTimestamp })
    const now = getRewardsReadTime(pendingReadAt, dataUpdatedAt)

    return data.map(({ positions, collateral, ...position }) => {
      const rewards = summarizeRewards({
        reserves,
        positions,
        userIncentives: position.userIncentives,
        currentTimestamp,
      })
      const account = distributor.accounts.find(
        (entry) => entry.account === position.address.toLowerCase(),
      )

      const getPrime = (): PositionPrime | undefined => {
        if (!prime || !account) return undefined

        const supplied = summarizeAccount({
          reserves,
          summaries,
          positions,
          currentTimestamp,
        }).positions.find(
          ({ underlyingAsset }) =>
            underlyingAsset.toLowerCase() === collateral.toLowerCase(),
        )
        const program = getPositionRewardsProgram({
          position: account.account,
          collateral,
          hollarDebtUsd: getHollarDebtUsd(
            [
              {
                hollar: market.addresses.HOLLAR_TOKEN,
                positions: positions.positions,
                reserves,
              },
            ],
            currentTimestamp,
          ),
          latest,
          now,
          timelock,
          liveRoot: root,
          liveTree,
          pending,
          pendingTree,
          closedTree,
          claimed: account.claimed,
          heldInPosition: account.balance ?? 0n,
          suppliedUsd: supplied?.underlyingBalanceUsd,
        })
        const forward = getPrimeForwardAmount({
          owed: program.owed,
          heldInPosition: program.heldInPosition,
          ownerPrimeBalance: ownerState?.accountBalance ?? 0n,
          existentialDeposit: BigInt(prime.existentialDeposit),
        })

        return {
          ...program,
          forward,
          forwardUsd: primePriceUsd
            ? Big(scaleHuman(forward, prime.decimals))
                .times(primePriceUsd)
                .toFixed()
            : "0",
          pending: program.pendingAfterEpoch.reduce(
            (sum, { amount }) => sum + amount,
            0n,
          ),
        }
      }

      const positionPrime = getPrime()
      const listing = getPositionRewardsListing({
        rewardsUsd: sumRewardsUsd(rewards),
        primeUsd: positionPrime?.forwardUsd ?? "0",
        hasPendingPrime: !!positionPrime?.pending,
      })

      return { ...position, rewards, prime: positionPrime, ...listing }
    })
  }, [
    closedTree,
    data,
    dataUpdatedAt,
    distributor.accounts,
    latest,
    liveTree,
    market.addresses.HOLLAR_TOKEN,
    ownerState?.accountBalance,
    pending,
    pendingReadAt,
    pendingTree,
    prime,
    primePriceUsd,
    reserves,
    root,
    timelock,
  ])

  const positions = useMemo(
    () =>
      rewarded.filter(({ isListed }) => isListed).sort((a, b) => b.usd - a.usd),
    [rewarded],
  )
  const byAddress = useMemo(
    () => new Map(rewarded.map((position) => [position.address, position])),
    [rewarded],
  )

  // PRIME still accruing or waiting on a root, shown while nothing is claimable
  const earning = useMemo(
    () =>
      rewarded.filter(
        ({ prime }) =>
          !!prime && (prime.accruingToday > 0n || prime.pending > 0n),
      ),
    [rewarded],
  )

  return {
    positions,
    earning,
    primePriceUsd,
    byAddress,
    /** The reward token's registry entry; undefined where PRIME isn't paid. */
    prime,
    primeClaim: useMemo(
      (): PrimeClaimContext | undefined =>
        prime && distributor.distributor && reward
          ? {
              distributor: distributor.distributor,
              reward,
              ownerPrimeBalance: ownerState?.accountBalance ?? 0n,
              existentialDeposit: BigInt(prime.existentialDeposit),
            }
          : undefined,
      [distributor.distributor, ownerState?.accountBalance, prime, reward],
    ),
    isLoaded: !!data && !!reserves,
  }
}

type RewardedPosition = ReturnType<
  typeof useMultiplyRewards
>["positions"][number]

/** Every position's claim would revert; told apart from a closed review. */
export class NothingClaimableError extends Error {}

/** A position's PRIME calls; with `heldOnly`, just the forward of what it holds. */
const getPrimeCalls = (
  { address, prime }: RewardedPosition,
  owner: Hex,
  context: PrimeClaimContext,
  heldOnly = false,
): BatchEvmCall[] => {
  if (!prime) return []

  return buildPositionPrimeClaimCalls({
    ...context,
    position: address,
    owner,
    prime: context.reward,
    claimable: prime.claim?.claimable ?? 0n,
    proof: prime.claim?.proof ?? [],
    owed: heldOnly ? 0n : prime.owed,
    heldInPosition: prime.heldInPosition,
  })
}

export const useClaimMultiplyRewards = () => {
  const { t } = useTranslation("strategies")
  const rpc = useRpcProvider()
  const { evmAddress, submitBatch } = useVaultEvmCall()

  return useMutation({
    mutationFn: async ({
      positions,
      primeClaim,
    }: {
      positions: RewardedPosition[]
      primeClaim: PrimeClaimContext | undefined
    }) => {
      // One reverting call, such as a payout under the token's existential
      // deposit, would fail the whole batch, so each part is tried on its own.
      const passes = async (part: BatchEvmCall[], address: Hex) => {
        try {
          for (const { to, data, gas } of part) {
            await rpc.evm.call({ account: evmAddress, to, data, gas })
          }
          return true
        } catch (error) {
          console.error(`Rewards of ${address} can't be claimed`, error)
          return false
        }
      }

      const calls: BatchEvmCall[] = []
      // ponytail: what is over the cap waits for the next claim
      for (const position of positions) {
        if (!position.isClaimable) continue
        const { address, userIncentives } = position
        const claim: BatchEvmCall[] = []

        const gdot = buildPositionClaimCalls(
          address,
          userIncentives,
          evmAddress,
        )
        if (await passes(gdot, address)) claim.push(...gdot)

        if (primeClaim) {
          const prime = getPrimeCalls(position, evmAddress, primeClaim)
          // The forward spends what the claim pays, so the pair can't be tried
          // together: the claim is tried alone, the forward for what is held.
          const claimOnly = prime.filter(
            ({ to }) => to === primeClaim.distributor,
          )
          const heldOnly = getPrimeCalls(position, evmAddress, primeClaim, true)
          if (
            (await passes(claimOnly, address)) &&
            (await passes(heldOnly, address))
          ) {
            claim.push(...prime)
          }
        }

        if (claim.length && fitsClaimBatch(calls, claim)) calls.push(...claim)
      }
      if (!calls.length) throw new NothingClaimableError()

      return submitBatch(
        calls,
        {
          submitted: t("multiply.rewards.toast.submitted"),
          success: t("multiply.rewards.toast.success"),
        },
        [[MULTIPLY_QUERY_KEY_PREFIX], rewardsDistributorAccountKey(rpc)],
      )
    },
  })
}
