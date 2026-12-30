import {
  getTradeLimits,
  TradeRouteBuilder,
} from "@galacticcouncil/sdk-next/sor"
import { useAccount } from "@galacticcouncil/web3-connect"
import { queryOptions, useMutation } from "@tanstack/react-query"
import { useCallback } from "react"
import { useTranslation } from "react-i18next"
import { encodeFunctionData, type Hex, parseUnits } from "viem"

import { AAVE_GAS_LIMIT } from "@/api/aave"
import { getDryRunError } from "@/api/dryRun"
import { type Trade } from "@/api/trade"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { ERC20_ABI } from "@/modules/strategies/bil/config/abi"
import {
  type BatchEvmCall,
  useVaultEvmCall,
} from "@/modules/strategies/bil/hooks/useVaultWrites"
import { LOOPER_FACTORY_ABI } from "@/modules/strategies/looper/config/abi"
import {
  LOOPER_APPROVE_GAS,
  LOOPER_BUDGET_SWAP_SLIPPAGE,
  LOOPER_OPEN_GAS,
  LOOPER_QUERY_KEY_PREFIX,
} from "@/modules/strategies/looper/config/constants"
import {
  LOOPER_FACTORY,
  type LooperPair,
} from "@/modules/strategies/looper/config/pairs"
import { getIntentFloors } from "@/modules/strategies/looper/utils/projection"
import {
  getShownLeverage,
  getTradeAssets,
  getTradeSide,
} from "@/modules/strategies/looper/utils/trade"
import { type AnyPapiTx } from "@/modules/transactions/types"
import { useAssets } from "@/providers/assetsProvider"
import { type TProviderContext, useRpcProvider } from "@/providers/rpcProvider"
import { useLooperSlippageBps } from "@/states/looperSettings"
import { useTransactionsStore } from "@/states/transactions"

export type OpenLooperPositionInput = {
  amount: string
  leverage: number
  collateralPriceInDebt: number
  /** Human units. Buys what the wallet is missing for the fee budget. */
  budgetSwap?: { amountOut: string; maxAmountIn: string }
  onSubmitted: () => void
}

/** Only sizes the swap; the call it becomes is a sell. */
const getBudgetTrade = (
  { sdk }: TProviderContext,
  pair: LooperPair,
  amountOut: bigint,
) =>
  sdk.api.router.getBestBuy(
    Number(pair.collateralAssetId),
    Number(pair.feeAssetId),
    amountOut,
  )

/** What the whole fee budget costs in the collateral. */
export const budgetTradeQuery = (rpc: TProviderContext, pair: LooperPair) =>
  queryOptions({
    queryKey: [
      LOOPER_QUERY_KEY_PREFIX,
      "budgetTrade",
      pair.collateralAssetId,
      pair.feeAssetId,
    ],
    // A refresh would move the max balance under an amount already entered, so
    // it waits for a refused open. The open itself is quoted again.
    staleTime: Infinity,
    queryFn: () => getBudgetTrade(rpc, pair, pair.feeBudget),
  })

/**
 * Sells a little more than the quote and asks for at least the exact budget.
 * Built directly: from a buy quote the SDK would make a buy, which isn't allowed.
 */
export const buildBudgetSwapTx = async (
  { papi, sdk }: TProviderContext,
  address: string,
  trade: Trade,
  maxAmountIn?: bigint,
): Promise<AnyPapiTx> => {
  const { amountIn, amountOut } = getTradeLimits(
    trade,
    LOOPER_BUDGET_SWAP_SLIPPAGE,
  )
  const sellTx = papi.tx.Router.sell({
    asset_in: trade.swaps[0]?.assetIn ?? 0,
    asset_out: trade.swaps.at(-1)?.assetOut ?? 0,
    amount_in:
      maxAmountIn !== undefined && maxAmountIn < amountIn
        ? maxAmountIn
        : amountIn,
    min_amount_out: amountOut,
    route: TradeRouteBuilder.build(trade.swaps) as Parameters<
      typeof papi.tx.Router.sell
    >[0]["route"],
  })

  return (await sdk.api.aave.hasBorrowPositions(address))
    ? papi.tx.Dispatcher.dispatch_with_extra_gas({
        call: sellTx.decodedCall,
        extra_gas: AAVE_GAS_LIMIT,
      })
    : sellTx
}

/** Base units. */
export type OpenCallArgs = {
  amount: bigint
  leverage: number
  minIntentDebt: bigint
  minIntentAToken: bigint
  feeBudget: bigint
}

export class DryRunRefusedError extends Error {}

/**
 * A revert surfaces only as `EvmCallFailed`, and an EVM-wallet permit is still
 * charged its whole gas, so a failing batch must not be signed.
 */
export const useAssertDryRun = () => {
  const rpc = useRpcProvider()
  const { account } = useAccount()
  const { t } = useTranslation("looper")

  return useCallback(
    async (tx: AnyPapiTx) => {
      const error = await getDryRunError(rpc, account?.address ?? "", tx, {
        at: "best",
      })
      if (error) {
        console.error("Looper dry run failed", error)
        throw new DryRunRefusedError(t("dryRunFailed"))
      }
    },
    [rpc, account, t],
  )
}

/** Approvals are exact amounts: the ERC20 precompile rejects uint256.max. */
export const useOpenCalls = (pair: LooperPair) => {
  const { evm } = useRpcProvider()
  const { evmAddress } = useVaultEvmCall()
  const slippageBps = useLooperSlippageBps()

  return useCallback(
    async ({
      amount,
      leverage,
      minIntentDebt,
      minIntentAToken,
      feeBudget,
    }: OpenCallArgs) => {
      const calls: BatchEvmCall[] = []

      const params = {
        collateral: pair.collateral,
        aCollateral: pair.aCollateral,
        debt: pair.debt,
        variableDebt: pair.variableDebt,
        feeAsset: pair.feeAsset,
        debtAssetId: Number(pair.debtAssetId),
        aCollateralAssetId: pair.aCollateralAssetId,
        feeAssetId: Number(pair.feeAssetId),
        eMode: pair.eMode,
        slippageBps,
        leverage: parseUnits(leverage.toFixed(2), 18),
        minHf: pair.minHf,
        stepHf: pair.stepHf,
        feeReserve: pair.feeReserve,
        minIntentDebt,
        minIntentAToken,
      }

      const approvals: [Hex, bigint][] = [
        [pair.collateral, amount],
        [pair.feeAsset, feeBudget],
      ]
      for (const [token, value] of approvals) {
        const allowance = await evm.readContract({
          address: token,
          abi: ERC20_ABI,
          functionName: "allowance",
          args: [evmAddress, LOOPER_FACTORY],
        })

        if (allowance < value) {
          calls.push({
            to: token,
            data: encodeFunctionData({
              abi: ERC20_ABI,
              functionName: "approve",
              args: [LOOPER_FACTORY, value],
            }),
            abi: [...ERC20_ABI],
            gas: LOOPER_APPROVE_GAS,
          })
        }
      }

      calls.push({
        to: LOOPER_FACTORY,
        data: encodeFunctionData({
          abi: LOOPER_FACTORY_ABI,
          functionName: "open",
          args: [params, amount, feeBudget],
        }),
        abi: [...LOOPER_FACTORY_ABI],
      })

      return calls
    },
    [pair, evm, evmAddress, slippageBps],
  )
}

export const useOpenLooperPosition = (pair: LooperPair) => {
  const { t } = useTranslation("looper")
  const rpc = useRpcProvider()
  const { account } = useAccount()
  const { getAssetWithFallback } = useAssets()
  const display = useResolveAssetDisplay()
  const { buildBatchTx } = useVaultEvmCall()
  const createTransaction = useTransactionsStore((s) => s.createTransaction)
  const buildOpenCalls = useOpenCalls(pair)
  const assertDryRun = useAssertDryRun()

  return useMutation({
    mutationFn: async ({
      amount,
      leverage,
      collateralPriceInDebt,
      budgetSwap,
      onSubmitted,
    }: OpenLooperPositionInput) => {
      const collateral = display(pair.collateralAssetId)
      const debt = getAssetWithFallback(pair.debtAssetId)
      const aCollateral = getAssetWithFallback(
        pair.aCollateralAssetId.toString(),
      )
      const amountBig = parseUnits(amount, collateral.decimals)

      const floors = getIntentFloors({
        amount: amountBig,
        collateralDecimals: collateral.decimals,
        debtDecimals: debt.decimals,
        collateralPriceInDebt,
        debtEd: BigInt(debt.existentialDeposit),
        aCollateralEd: BigInt(aCollateral.existentialDeposit),
      })

      const calls = await buildOpenCalls({
        amount: amountBig,
        leverage,
        feeBudget: pair.feeBudget,
        ...floors,
      })

      const side = getTradeSide(pair)
      const toastKey = side ? (`trade.${side}.toast` as const) : "open.toast"
      const toastValues = {
        amount,
        symbol: collateral.symbol,
        leverage: getShownLeverage(pair, leverage),
        asset: side && display(getTradeAssets(side, pair).assetId).symbol,
      }

      let swapTx: AnyPapiTx | undefined
      if (budgetSwap) {
        const { amountOut, maxAmountIn } = budgetSwap
        const { decimals } = getAssetWithFallback(pair.feeAssetId)
        const trade = await getBudgetTrade(
          rpc,
          pair,
          parseUnits(amountOut, decimals),
        )
        // Past this it eats into the deposit or the transaction fee, and the
        // dry run doesn't charge that fee.
        const limit = parseUnits(maxAmountIn, collateral.decimals)
        if (trade.amountIn > limit)
          throw new DryRunRefusedError(t("dryRunFailed"))
        swapTx = await buildBudgetSwapTx(
          rpc,
          account?.address ?? "",
          trade,
          limit,
        )
      }

      const tx = await buildBatchTx(calls, LOOPER_OPEN_GAS, swapTx)
      await assertDryRun(tx)

      return createTransaction(
        {
          tx,
          toasts: {
            submitted: t(`${toastKey}.submitted`, toastValues),
            success: t(`${toastKey}.success`, toastValues),
          },
          invalidateQueries: [[LOOPER_QUERY_KEY_PREFIX]],
        },
        { onSubmitted },
      )
    },
    onError: (error) => {
      if (error instanceof DryRunRefusedError)
        rpc.queryClient.invalidateQueries({
          queryKey: budgetTradeQuery(rpc, pair).queryKey,
        })
    },
  })
}
