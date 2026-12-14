import { useMoneyMarket } from "@galacticcouncil/money-market/react"
import { useEvmAddress } from "@galacticcouncil/web3-connect"
import { useQuery } from "@tanstack/react-query"
import { type ContractFunctionName, type Hex } from "viem"

import { reserveAssetId } from "@/modules/money-market/reserves/reserves"
import { ERC20_ABI } from "@/modules/strategies/bil/config/abi"
import {
  type Ladder,
  LOOPER_POSITION_ABI,
  type Stall,
} from "@/modules/strategies/multiply/config/abi"
import { MULTIPLY_QUERY_KEY_PREFIX } from "@/modules/strategies/multiply/config/constants"
import {
  buildLoop,
  findPairByAssets,
  LOOPER_FACTORY_ADDRESS,
  MULTIPLY_PAIRS,
  type MultiplyPair,
} from "@/modules/strategies/multiply/config/pairs"
import { readOwnedPositions } from "@/modules/strategies/multiply/utils/ownedPositions"
import { getMultiplyPositionStatus } from "@/modules/strategies/multiply/utils/status"
import { useRpcProvider } from "@/providers/rpcProvider"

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

/**
 * The connected account's open positions, on presets and custom loops alike. A
 * position on no preset carries its loop in `params()`.
 */
export const useMultiplyPositions = () => {
  const { evm, isReady } = useRpcProvider()
  const evmAddress = useEvmAddress()
  const { market } = useMoneyMarket()
  const factory = LOOPER_FACTORY_ADDRESS

  return useQuery({
    queryKey: [MULTIPLY_QUERY_KEY_PREFIX, "positions", factory, evmAddress],
    enabled: isReady && !!factory && !!evmAddress,
    queryFn: async (): Promise<MultiplyPosition[]> => {
      const read = <
        F extends ContractFunctionName<typeof LOOPER_POSITION_ABI, "view">,
      >(
        address: Hex,
        functionName: F,
      ) => evm.readContract({ address, abi: LOOPER_POSITION_ABI, functionName })

      const owned = await readOwnedPositions(evm, factory!, evmAddress!)

      const positions = await Promise.all(
        owned.map(async ({ id, address }) => {
          const [params, isClosed] = await Promise.all([
            evm.readContract({
              address,
              abi: LOOPER_POSITION_ABI,
              functionName: "params",
            }),
            evm.readContract({
              address,
              abi: LOOPER_POSITION_ABI,
              functionName: "isClosed",
            }),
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
          ] = await Promise.all([
            read(address, "ladder"),
            read(address, "closing"),
            read(address, "stalled"),
            evm.readContract({
              address,
              abi: LOOPER_POSITION_ABI,
              functionName: "pending",
            }),
            read(address, "nav"),
            read(address, "pnl"),
            read(address, "principal"),
            read(address, "leverage"),
            read(address, "targetLeverage"),
            read(address, "effectiveHealthFactor"),
            evm.readContract({
              address: params.feeAsset,
              abi: ERC20_ABI,
              functionName: "balanceOf",
              args: [address],
            }),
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
            nav,
            pnl,
            principal,
            leverage,
            targetLeverage,
            healthFactor,
            feeBudget,
          }
        }),
      )

      return positions.filter((p) => p !== null)
    },
    refetchInterval: (query) =>
      query.state.data?.some(
        (p) => getMultiplyPositionStatus(p, Date.now()) !== "active",
      )
        ? RUNNING_REFETCH_MS
        : IDLE_REFETCH_MS,
  })
}
