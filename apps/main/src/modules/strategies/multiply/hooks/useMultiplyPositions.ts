import { useMoneyMarket } from "@galacticcouncil/money-market/react"
import { useEvmAddress } from "@galacticcouncil/web3-connect"
import {
  type QueryClient,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { useCallback } from "react"
import { type ContractFunctionName, type Hex, type PublicClient } from "viem"

import { reserveAssetId } from "@/modules/money-market/reserves/reserves"
import { ERC20_ABI } from "@/modules/strategies/bil/config/abi"
import {
  type Ladder,
  LOOPER_FACTORY_ABI,
  LOOPER_POSITION_ABI,
  type Stall,
} from "@/modules/strategies/multiply/config/abi"
import { MULTIPLY_QUERY_KEY_PREFIX } from "@/modules/strategies/multiply/config/constants"
import {
  buildLoop,
  findPairByAssets,
  LOOPER_FACTORY,
  MULTIPLY_PAIRS,
  type MultiplyPair,
} from "@/modules/strategies/multiply/config/pairs"
import { readOwnedPositionIds } from "@/modules/strategies/multiply/utils/ownedPositions"
import { getMultiplyPositionStatus } from "@/modules/strategies/multiply/utils/status"
import { useRpcProvider } from "@/providers/rpcProvider"
import {
  EMPTY_SAVED_ACCOUNT,
  type SavedLooperAccount,
  useLooperStore,
} from "@/states/looper"

const OWNED_REFETCH_MS = 60_000
const IDLE_REFETCH_MS = 30_000
// ponytail: a fixed interval stands in for "every block"; switch to the best-block subscription if 6 s lags
const RUNNING_REFETCH_MS = 6_000

export type MultiplyPosition = {
  pair: MultiplyPair
  id: bigint
  address: Hex
  ladder: Ladder
  closing: boolean
  stalled: Stall
  pendingKind: number
  pendingDeadline: number
  pendingSubmittedAt: number
  // the trade limit each loop step uses, in basis points
  slippageBps: number
  // collateral base units
  nav: bigint
  pnl: bigint
  principal: bigint
  // WAD
  leverage: bigint
  targetLeverage: bigint
  healthFactor: bigint
  // fee asset base units
  feeBudget: bigint
}

type OwnedPosition = { id: bigint; address: Hex }

/**
 * Every position the connected account holds, closed ones included. One scan
 * shared by the positions and the rewards; an open or a close invalidates it.
 */
export const useOwnedMultiplyPositions = () => {
  const { evm, isReady } = useRpcProvider()
  const evmAddress = useEvmAddress()
  const queryClient = useQueryClient()

  return useQuery({
    queryKey: [MULTIPLY_QUERY_KEY_PREFIX, "owned", LOOPER_FACTORY, evmAddress],
    enabled: isReady && !!evmAddress,
    queryFn: async (): Promise<OwnedPosition[]> => {
      const ids = await readOwnedPositionIds(evm, LOOPER_FACTORY, evmAddress!)
      return Promise.all(
        ids.map(async (id) => ({
          id,
          // an id's address never changes
          address: await queryClient.ensureQueryData({
            queryKey: [
              MULTIPLY_QUERY_KEY_PREFIX,
              "predict",
              LOOPER_FACTORY,
              id.toString(),
            ],
            queryFn: () =>
              evm.readContract({
                address: LOOPER_FACTORY,
                abi: LOOPER_FACTORY_ABI,
                functionName: "predict",
                args: [id],
              }),
            staleTime: Infinity,
            gcTime: Infinity,
          }),
        })),
      )
    },
    refetchInterval: OWNED_REFETCH_MS,
  })
}

/**
 * One position's state, or null once closed. Each wave of reads starts in one
 * tick so a `batch.multicall` client folds it into a single `eth_call`.
 */
const readPosition = async (
  evm: PublicClient,
  queryClient: QueryClient,
  market: ReturnType<typeof useMoneyMarket>["market"],
  { id, address }: OwnedPosition,
): Promise<MultiplyPosition | null> => {
  const read = <
    F extends ContractFunctionName<typeof LOOPER_POSITION_ABI, "view">,
  >(
    functionName: F,
  ) => evm.readContract({ address, abi: LOOPER_POSITION_ABI, functionName })

  const [params, isClosed] = await Promise.all([
    // fixed at open
    queryClient.ensureQueryData({
      queryKey: [MULTIPLY_QUERY_KEY_PREFIX, "params", address],
      queryFn: () => read("params"),
      staleTime: Infinity,
      gcTime: Infinity,
    }),
    read("isClosed"),
  ])

  if (isClosed) return null

  const collateralAssetId = reserveAssetId(params.collateral, market)
  const debtAssetId = params.debtAssetId.toString()
  // a custom loop keeps the position's own params, not today's defaults
  const pair: MultiplyPair = findPairByAssets(
    MULTIPLY_PAIRS,
    collateralAssetId,
    debtAssetId,
  ) ?? {
    ...buildLoop({
      collateralAssetId,
      debtAssetId,
      collateral: params.collateral,
      aCollateral: params.aCollateral,
      debt: params.debt,
      variableDebt: params.variableDebt,
      aCollateralAssetId: params.aCollateralAssetId,
      eMode: params.eMode,
    }),
    minHf: params.minHf,
    stepHf: params.stepHf,
    feeAssetId: params.feeAssetId.toString(),
    feeAsset: params.feeAsset,
    feeReserve: params.feeReserve,
  }

  const [
    ladder,
    closing,
    stalled,
    pending,
    nav,
    pnl,
    principal,
    leverage,
    targetLeverage,
    healthFactor,
    feeBudget,
    slippageBps,
  ] = await Promise.all([
    read("ladder"),
    read("closing"),
    read("stalled"),
    read("pending"),
    read("nav"),
    read("pnl"),
    read("principal"),
    read("leverage"),
    read("targetLeverage"),
    read("effectiveHealthFactor"),
    evm.readContract({
      address: params.feeAsset,
      abi: ERC20_ABI,
      functionName: "balanceOf",
      args: [address],
    }),
    read("slippageBps"),
  ])

  return {
    pair,
    id,
    address,
    ladder: ladder as Ladder,
    closing,
    stalled: stalled as Stall,
    pendingKind: pending.kind,
    pendingDeadline: Number(pending.deadline),
    pendingSubmittedAt: Number(pending.submittedAt),
    slippageBps,
    nav,
    pnl,
    principal,
    leverage,
    targetLeverage,
    healthFactor,
    feeBudget,
  }
}

// module-level so useQueries memoizes it: a stable array between fetches
const combinePositions = (
  results: { data?: MultiplyPosition | null; isPending: boolean }[],
) => ({
  data: results.flatMap(({ data }) => (data ? [data] : [])),
  isPending: results.some((r) => r.isPending),
  // every position read at least once; a failed read has no data and so never counts
  isLoaded: results.every((r) => r.data !== undefined),
})

/**
 * The connected account's open positions, on presets and custom loops alike. A
 * position on no preset carries its loop in `params()`. Each position loads and
 * polls on its own: a running one every 6 s, the rest every 30 s, a closed one
 * never again.
 */
export const useMultiplyPositions = () => {
  const { evm } = useRpcProvider()
  const { market } = useMoneyMarket()
  const queryClient = useQueryClient()
  const owned = useOwnedMultiplyPositions()

  const positions = useQueries({
    queries: (owned.data ?? []).map((position) => ({
      queryKey: [MULTIPLY_QUERY_KEY_PREFIX, "position", position.address],
      queryFn: () => readPosition(evm, queryClient, market, position),
      staleTime: (query: { state: { data?: MultiplyPosition | null } }) =>
        query.state.data === null ? Infinity : 0,
      refetchInterval: (query: {
        state: { data?: MultiplyPosition | null }
      }) => {
        const data = query.state.data
        if (data === null) return false
        return data && getMultiplyPositionStatus(data, Date.now()) !== "active"
          ? RUNNING_REFETCH_MS
          : IDLE_REFETCH_MS
      },
    })),
    combine: combinePositions,
  })

  return {
    data: positions.data,
    isPending: owned.isPending || positions.isPending,
    isLoaded: !!owned.data && positions.isLoaded,
  }
}

/** What the last load found for the connected account on this looper. */
export const useSavedLooperAccount = () => {
  const evmAddress = useEvmAddress()
  const key = `${LOOPER_FACTORY}:${evmAddress}`
  const saved = useLooperStore((s) => s.accounts[key]) ?? EMPTY_SAVED_ACCOUNT
  const saveAccount = useLooperStore((s) => s.saveAccount)
  const save = useCallback(
    (next: Partial<SavedLooperAccount>) => saveAccount(key, next),
    [saveAccount, key],
  )
  return { saved, save }
}
