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
import {
  createContext,
  type PropsWithChildren,
  useContext,
  useMemo,
} from "react"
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
import { LOOPER_POSITION_ABI } from "@/modules/strategies/looper/config/abi"
import { LOOPER_QUERY_KEY_PREFIX } from "@/modules/strategies/looper/config/constants"
import { LOOPER_FACTORY } from "@/modules/strategies/looper/config/pairs"
import { useOwnedLooperPositions } from "@/modules/strategies/looper/hooks/useLooperPositions"
import {
  buildPositionClaimCalls,
  buildPositionPrimeClaimCalls,
  fitsClaimBatch,
  getLooperClaimSummary,
  getPositionRewardsListing,
  getPrimeForwardAmount,
  hasBlockedPrime,
  isPrimeBlocked,
  type PrimeProgram,
  sumRewardsUsd,
} from "@/modules/strategies/looper/utils/rewards"
import { useRpcProvider } from "@/providers/rpcProvider"
import { scaleHuman } from "@/utils/formatting"

const REFETCH_MS = 60_000
const POSITION_CHUNK = 5

type PrimeClaimContext = {
  distributor: Hex
  reward: Hex
  ownerPrimeBalance: bigint
  existentialDeposit: bigint
}

export type PositionPrime = PositionRewardsProgram & {
  /** Raw PRIME. */
  forward: bigint
  forwardUsd: string
  /** It can't be passed on, as the position holds or borrows PRIME itself. */
  isBlocked: boolean
  /** Raw PRIME. */
  pending: bigint
}

/** Closed positions are included: a close pays out no rewards. */
const useLooperRewardsValue = () => {
  const rpc = useRpcProvider()
  const { isReady } = rpc
  const evmAddress = useEvmAddress()
  const queryClient = useQueryClient()
  const { config, market } = useMoneyMarket()
  const { data: owned, isError: isOwnedError } = useOwnedLooperPositions()
  const {
    data: reserves,
    isPending: isReservesPending,
    isError: isReservesError,
  } = useMarketReserves()

  const {
    data,
    dataUpdatedAt,
    isError: isRewardsError,
  } = useQuery({
    queryKey: [
      LOOPER_QUERY_KEY_PREFIX,
      "rewards",
      market.market,
      LOOPER_FACTORY,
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
                // fixed at open
                queryClient.ensureQueryData({
                  queryKey: [LOOPER_QUERY_KEY_PREFIX, "params", address],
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
                debt: params.debt,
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
  const { isDeployed, reward, asset, latest, liveTree, root, reads } =
    distributor
  const owner = evmAddress?.toLowerCase() as Hex | undefined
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
  // a forward under the existential deposit lands only if the owner holds PRIME
  const { data: ownerState } = useQuery(
    rewardsDistributorAccountQuery(rpc, reward, owner),
  )

  // the programme runs on the main market's reserves only
  const prime =
    isDeployed && asset && market.market === DEFAULT_MARKET ? asset : undefined
  const primePriceUsd = useRewardPriceUsd(reward)
  const program = useMemo(
    (): PrimeProgram | null =>
      reads && {
        ...reads,
        decimals: asset?.decimals,
        priceUsd: { data: primePriceUsd, isPending: isReservesPending },
      },
    [asset?.decimals, isReservesPending, primePriceUsd, reads],
  )

  const rewarded = useMemo(() => {
    if (!data || !reserves) return []

    const currentTimestamp = Math.floor(dataUpdatedAt / 1000)
    const summaries = summarizeReserves({ ...reserves, currentTimestamp })
    const now = getRewardsReadTime(pendingReadAt, dataUpdatedAt)

    return data.map(({ positions, collateral, debt, ...position }) => {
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
        const isBlocked =
          !!reward && isPrimeBlocked(reward, { collateral, debt })
        const forward = getPrimeForwardAmount({
          owed: program.owed,
          heldInPosition: program.heldInPosition,
          ownerPrimeBalance: ownerState?.accountBalance ?? 0n,
          existentialDeposit: BigInt(prime.existentialDeposit),
          isBlocked,
        })

        return {
          ...program,
          isBlocked,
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
        hasPendingPrime:
          !!positionPrime?.pending || hasBlockedPrime(positionPrime),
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
    reward,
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

  const earning = useMemo(
    () =>
      rewarded.filter(
        ({ prime }) =>
          !!prime && (prime.accruingToday > 0n || prime.pending > 0n),
      ),
    [rewarded],
  )

  const primeClaim = useMemo(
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
  )
  const isLoaded = !!data && !!reserves
  const isSettled =
    isLoaded || isOwnedError || isReservesError || isRewardsError

  return useMemo(
    () => ({
      positions,
      earning,
      primePriceUsd,
      byAddress,
      prime,
      program,
      primeClaim,
      isLoaded,
      isSettled,
    }),
    [
      positions,
      earning,
      primePriceUsd,
      byAddress,
      prime,
      program,
      primeClaim,
      isLoaded,
      isSettled,
    ],
  )
}

const LooperRewardsContext = createContext<ReturnType<
  typeof useLooperRewardsValue
> | null>(null)

export const LooperRewardsProvider: React.FC<PropsWithChildren> = ({
  children,
}) => (
  <LooperRewardsContext.Provider value={useLooperRewardsValue()}>
    {children}
  </LooperRewardsContext.Provider>
)

export const useLooperRewards = () => {
  const value = useContext(LooperRewardsContext)
  if (!value) throw new Error("useLooperRewards needs a LooperRewardsProvider")
  return value
}

type RewardedPosition = ReturnType<typeof useLooperRewards>["positions"][number]

export class NothingClaimableError extends Error {}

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
    isBlocked: prime.isBlocked,
  })
}

export const useClaimLooperRewards = () => {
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
          // The forward spends what the claim pays, so the pair can't be tried together.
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
          submitted: t("looper.rewards.toast.submitted"),
          success: t("looper.rewards.toast.success"),
        },
        [[LOOPER_QUERY_KEY_PREFIX], rewardsDistributorAccountKey(rpc)],
      )
    },
  })
}

export const useLooperRewardsClaim = () => {
  const { positions, earning, prime, primePriceUsd, primeClaim } =
    useLooperRewards()
  const { market } = useMoneyMarket()
  const { mutate, isPending, error } = useClaimLooperRewards()

  const summary = useMemo(
    () => getLooperClaimSummary({ positions, prime, market }),
    [market, positions, prime],
  )

  return {
    ...summary,
    positions,
    earning,
    prime,
    primePriceUsd,
    isClaiming: isPending,
    isNothingClaimable: error instanceof NothingClaimableError,
    claim: (options?: Parameters<typeof mutate>[1]) =>
      mutate({ positions: summary.claimable, primeClaim }, options),
  }
}
