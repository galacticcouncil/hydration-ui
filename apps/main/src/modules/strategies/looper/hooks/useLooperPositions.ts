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
} from "@/modules/strategies/looper/config/abi"
import { LOOPER_QUERY_KEY_PREFIX } from "@/modules/strategies/looper/config/constants"
import {
  buildLoop,
  findPairByAssets,
  LOOPER_FACTORY,
  LOOPER_PAIRS,
  type LooperPair,
} from "@/modules/strategies/looper/config/pairs"
import { readSavedClose } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import { readOwnedPositionIds } from "@/modules/strategies/looper/utils/ownedPositions"
import { getLooperPositionStatus } from "@/modules/strategies/looper/utils/status"
import { useRpcProvider } from "@/providers/rpcProvider"
import {
  EMPTY_SAVED_ACCOUNT,
  type SavedLooperAccount,
  useLooperStore,
} from "@/states/looper"

const OWNED_REFETCH_MS = 60_000
const IDLE_REFETCH_MS = 30_000
const RUNNING_REFETCH_MS = 6_000

export type LooperPosition = {
  pair: LooperPair
  id: bigint
  address: Hex
  ladder: Ladder
  closing: boolean
  stalled: Stall
  pendingKind: number
  pendingDeadline: number
  pendingSubmittedAt: number
  slippageBps: number
  // collateral base units
  minIntentAToken: bigint
  // debt base units
  minIntentDebt: bigint
  // collateral base units
  nav: bigint
  principal: bigint
  // debt base units
  debt: bigint
  // what it holds of the debt asset, not yet used to repay
  debtAssetBalance: bigint
  // WAD
  leverage: bigint
  targetLeverage: bigint
  healthFactor: bigint
  // fee asset base units
  feeBudget: bigint
}

type OwnedPosition = { id: bigint; address: Hex }

export type ClosedLooperPosition = OwnedPosition & {
  isClosed: true
  // unchanged for as long as it stays closed
  nonce: bigint
  // WAD
  targetLeverage: bigint
  pair: Pick<
    LooperPair,
    "collateralAssetId" | "debtAssetId" | "collateral" | "debt"
  >
}

export const useOwnedLooperPositions = () => {
  const { evm, isReady, featureFlags } = useRpcProvider()
  const evmAddress = useEvmAddress()
  const queryClient = useQueryClient()

  return useQuery({
    queryKey: [LOOPER_QUERY_KEY_PREFIX, "owned", LOOPER_FACTORY, evmAddress],
    enabled: isReady && featureFlags.looperEnabled && !!evmAddress,
    queryFn: async (): Promise<OwnedPosition[]> => {
      const ids = await readOwnedPositionIds(
        evm,
        LOOPER_FACTORY,
        evmAddress as Hex,
      )
      return Promise.all(
        ids.map(async (id) => ({
          id,
          // an id's address never changes
          address: await queryClient.ensureQueryData({
            queryKey: [
              LOOPER_QUERY_KEY_PREFIX,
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

type ReadPosition = LooperPosition | ClosedLooperPosition

const isClosedPosition = (
  position: ReadPosition,
): position is ClosedLooperPosition => "isClosed" in position

/** The owner can deposit into a closed position again, which raises its nonce. */
const readSavedPosition = async (
  evm: PublicClient,
  { id, address }: OwnedPosition,
): Promise<ClosedLooperPosition | null> => {
  const saved = await readSavedClose(evm, address)
  if (!saved) return null
  const position = { address, abi: LOOPER_POSITION_ABI } as const
  const [isClosed, nonce, targetLeverage] = await Promise.all([
    evm.readContract({ ...position, functionName: "isClosed" }),
    evm.readContract({ ...position, functionName: "nonce" }),
    evm.readContract({ ...position, functionName: "targetLeverage" }),
  ])
  if (isClosed && nonce === saved.nonce)
    return { isClosed, id, address, nonce, targetLeverage, pair: saved.pair }
  useLooperStore.getState().removeClosedPosition(address)
  return null
}

/** Reads start in one tick so a `batch.multicall` client folds them into one `eth_call`. */
const readPosition = async (
  evm: PublicClient,
  queryClient: QueryClient,
  market: ReturnType<typeof useMoneyMarket>["market"],
  { id, address }: OwnedPosition,
): Promise<ReadPosition> => {
  const read = <
    F extends ContractFunctionName<typeof LOOPER_POSITION_ABI, "view">,
  >(
    functionName: F,
  ) => evm.readContract({ address, abi: LOOPER_POSITION_ABI, functionName })

  const [params, isClosed, nonce, targetLeverage] = await Promise.all([
    // fixed at open
    queryClient.ensureQueryData({
      queryKey: [LOOPER_QUERY_KEY_PREFIX, "params", address],
      queryFn: () => read("params"),
      staleTime: Infinity,
      gcTime: Infinity,
    }),
    read("isClosed"),
    read("nonce"),
    read("targetLeverage"),
  ])

  const collateralAssetId = reserveAssetId(params.collateral, market)
  const debtAssetId = params.debtAssetId.toString()
  const pair: LooperPair = findPairByAssets(
    LOOPER_PAIRS,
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

  if (isClosed) return { isClosed, id, address, nonce, targetLeverage, pair }

  const [
    ladder,
    closing,
    stalled,
    pending,
    nav,
    principal,
    debt,
    debtAssetBalance,
    leverage,
    healthFactor,
    feeBudget,
    slippageBps,
  ] = await Promise.all([
    read("ladder"),
    read("closing"),
    read("stalled"),
    read("pending"),
    read("nav"),
    read("principal"),
    evm.readContract({
      address: pair.variableDebt,
      abi: ERC20_ABI,
      functionName: "balanceOf",
      args: [address],
    }),
    evm.readContract({
      address: pair.debt,
      abi: ERC20_ABI,
      functionName: "balanceOf",
      args: [address],
    }),
    read("leverage"),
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
    minIntentAToken: params.minIntentAToken,
    minIntentDebt: params.minIntentDebt,
    nav,
    principal,
    debt,
    debtAssetBalance,
    leverage,
    targetLeverage,
    healthFactor,
    feeBudget,
  }
}

// module-level so useQueries memoizes it
const combinePositions = (
  results: { data?: ReadPosition; isPending: boolean }[],
) => ({
  data: results.flatMap(({ data }) =>
    data && !isClosedPosition(data) ? [data] : [],
  ),
  closed: results.flatMap(({ data }) =>
    data && isClosedPosition(data) ? [data] : [],
  ),
  isPending: results.some((r) => r.isPending),
  isLoaded: results.every((r) => r.data !== undefined),
})

export const useLooperPositions = () => {
  const { evm } = useRpcProvider()
  const { market } = useMoneyMarket()
  const queryClient = useQueryClient()
  const owned = useOwnedLooperPositions()

  const positions = useQueries({
    queries: (owned.data ?? []).map((position) => ({
      queryKey: [LOOPER_QUERY_KEY_PREFIX, "position", position.address],
      queryFn: async () =>
        (await readSavedPosition(evm, position)) ??
        readPosition(evm, queryClient, market, position),
      staleTime: ({ state: { data } }: { state: { data?: ReadPosition } }) =>
        data && isClosedPosition(data) ? Infinity : 0,
      refetchInterval: ({
        state: { data },
      }: {
        state: { data?: ReadPosition }
      }) => {
        if (data && isClosedPosition(data)) return false
        return data && getLooperPositionStatus(data, Date.now()) !== "active"
          ? RUNNING_REFETCH_MS
          : IDLE_REFETCH_MS
      },
    })),
    combine: combinePositions,
  })

  return {
    data: positions.data,
    closed: positions.closed,
    isPending: owned.isPending || positions.isPending,
    isLoaded: !!owned.data && positions.isLoaded,
  }
}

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
