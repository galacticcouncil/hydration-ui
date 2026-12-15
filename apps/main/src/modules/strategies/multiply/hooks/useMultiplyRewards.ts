import {
  readPositions,
  readUserIncentives,
  summarizeRewards,
} from "@galacticcouncil/money-market/core"
import {
  useMarketReserves,
  useMoneyMarket,
} from "@galacticcouncil/money-market/react"
import { useEvmAddress } from "@galacticcouncil/web3-connect"
import { useMutation, useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import { chunk } from "remeda"

import { MIN_CLAIMABLE_INCENTIVES_USDT } from "@/modules/money-market/constants"
import {
  type BatchEvmCall,
  useVaultEvmCall,
} from "@/modules/strategies/bil/hooks/useVaultWrites"
import {
  MULTIPLY_MAX_CLAIMS,
  MULTIPLY_QUERY_KEY_PREFIX,
} from "@/modules/strategies/multiply/config/constants"
import { useLooper } from "@/modules/strategies/multiply/hooks/useLooperFactory"
import { useOwnedMultiplyPositions } from "@/modules/strategies/multiply/hooks/useMultiplyPositions"
import {
  buildPositionClaimCalls,
  sumRewardsUsd,
} from "@/modules/strategies/multiply/utils/rewards"
import { useRpcProvider } from "@/providers/rpcProvider"

const REFETCH_MS = 60_000
// positions read at a time, each a handful of money-market reads
const POSITION_CHUNK = 5

/**
 * What the account's positions have accrued on the money market's incentives
 * controller, closed positions included: a close pays no rewards out.
 * Sorted by value, the highest first.
 */
export const useMultiplyRewards = () => {
  const { isReady } = useRpcProvider()
  const evmAddress = useEvmAddress()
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
              const [positions, userIncentives] = await Promise.all([
                readPositions(config, market, address),
                readUserIncentives(config, market, address),
              ])
              return { id, address, positions, userIncentives }
            }),
          )),
        )
      }
      return states
    },
    refetchInterval: REFETCH_MS,
  })

  const positions = useMemo(() => {
    if (!data || !reserves) return []

    return (
      data
        .map(({ positions, ...position }) => {
          const rewards = summarizeRewards({
            reserves,
            positions,
            userIncentives: position.userIncentives,
            currentTimestamp: Math.floor(dataUpdatedAt / 1000),
          })
          return { ...position, rewards, usd: Number(sumRewardsUsd(rewards)) }
        })
        // TEMP: do not commit, restore `usd >= MIN_CLAIMABLE_INCENTIVES_USDT`
        .filter(({ usd }) => usd > 0 * MIN_CLAIMABLE_INCENTIVES_USDT)
        .sort((a, b) => b.usd - a.usd)
    )
  }, [data, dataUpdatedAt, reserves])

  return { positions, isLoaded: !!data && !!reserves }
}

type RewardedPosition = ReturnType<
  typeof useMultiplyRewards
>["positions"][number]

/** Every position's claim would revert; told apart from a closed review. */
export class NothingClaimableError extends Error {}

export const useClaimMultiplyRewards = () => {
  const { t } = useTranslation("strategies")
  const { evm } = useRpcProvider()
  const { evmAddress, submitBatch } = useVaultEvmCall()

  return useMutation({
    mutationFn: async (positions: RewardedPosition[]) => {
      const calls: BatchEvmCall[] = []

      // One reverting claim, such as a payout under the token's existential
      // deposit, would fail the whole batch, so each is tried on its own first.
      // ponytail: what is over the cap waits for the next claim
      for (const { address, userIncentives } of positions) {
        const claim = buildPositionClaimCalls(
          address,
          userIncentives,
          evmAddress,
        )
        if (calls.length + claim.length > MULTIPLY_MAX_CLAIMS) break
        try {
          for (const { to, data, gas } of claim) {
            await evm.call({ account: evmAddress, to, data, gas })
          }
          calls.push(...claim)
        } catch (error) {
          console.error(`Rewards of ${address} can't be claimed`, error)
        }
      }
      if (!calls.length) throw new NothingClaimableError()

      return submitBatch(
        calls,
        {
          submitted: t("multiply.rewards.toast.submitted"),
          success: t("multiply.rewards.toast.success"),
        },
        [[MULTIPLY_QUERY_KEY_PREFIX]],
      )
    },
  })
}
