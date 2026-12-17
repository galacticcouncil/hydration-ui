import { useAccount } from "@galacticcouncil/web3-connect"
import { useMutation } from "@tanstack/react-query"
import { useCallback } from "react"
import { useTranslation } from "react-i18next"
import { encodeFunctionData, type Hex, parseUnits } from "viem"

import { getDryRunError } from "@/api/dryRun"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { ERC20_ABI } from "@/modules/strategies/bil/config/abi"
import {
  type BatchEvmCall,
  useVaultEvmCall,
} from "@/modules/strategies/bil/hooks/useVaultWrites"
import { LOOPER_FACTORY_ABI } from "@/modules/strategies/multiply/config/abi"
import {
  MULTIPLY_APPROVE_GAS,
  MULTIPLY_OPEN_GAS,
  MULTIPLY_QUERY_KEY_PREFIX,
} from "@/modules/strategies/multiply/config/constants"
import { type MultiplyPair } from "@/modules/strategies/multiply/config/pairs"
import { useLooper } from "@/modules/strategies/multiply/hooks/useLooperFactory"
import { useMoneyMarketWithdrawCall } from "@/modules/strategies/multiply/hooks/useMoneyMarketFunding"
import { getIntentFloors } from "@/modules/strategies/multiply/utils/projection"
import {
  getShownLeverage,
  getTradeAssets,
  getTradeSide,
} from "@/modules/strategies/multiply/utils/trade"
import { type AnyPapiTx } from "@/modules/transactions/types"
import { useAssets } from "@/providers/assetsProvider"
import { useRpcProvider } from "@/providers/rpcProvider"
import { useLooperSlippageBps } from "@/states/looperSettings"
import { useTransactionsStore } from "@/states/transactions"

export type OpenMultiplyPositionInput = {
  amount: string
  /** what of `amount` is withdrawn from the money market first */
  withdraw: string
  leverage: number
  collateralPriceInDebt: number
}

/** `factory.open`'s amount, floors and fee budget, in base units */
export type OpenCallArgs = {
  amount: bigint
  // money-market supply withdrawn into the wallet ahead of the open
  withdraw?: bigint
  leverage: number
  minIntentDebt: bigint
  minIntentAToken: bigint
  feeBudget: bigint
}

/**
 * Throws when the batch would fail. Its calls are dispatched, so a revert
 * surfaces only as `EvmCallFailed`; an EVM-wallet permit would still be charged
 * its whole gas, so it is never signed.
 */
export const useAssertDryRun = () => {
  const rpc = useRpcProvider()
  const { account } = useAccount()
  const { t } = useTranslation("strategies")

  return useCallback(
    async (tx: AnyPapiTx) => {
      const error = await getDryRunError(rpc, account?.address ?? "", tx, {
        at: "best",
      })
      if (error) {
        console.error("Multiply dry run failed", error)
        throw new Error(t("multiply.dryRunFailed"))
      }
    },
    [rpc, account, t],
  )
}

/**
 * The open sequence: withdraws the money-market part, approves the collateral and the fee budget to the factory
 * when the allowance is short (exact amounts — the ERC20 precompile rejects
 * uint256.max), then `factory.open`.
 */
export const useOpenCalls = (pair: MultiplyPair) => {
  const { evm } = useRpcProvider()
  const { factory } = useLooper()
  const { evmAddress } = useVaultEvmCall()
  const slippageBps = useLooperSlippageBps()
  const buildWithdrawCalls = useMoneyMarketWithdrawCall(pair)

  return useCallback(
    async ({
      amount,
      withdraw = 0n,
      leverage,
      minIntentDebt,
      minIntentAToken,
      feeBudget,
    }: OpenCallArgs) => {
      const calls: BatchEvmCall[] = buildWithdrawCalls(withdraw)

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
          args: [evmAddress, factory],
        })

        if (allowance < value) {
          calls.push({
            to: token,
            data: encodeFunctionData({
              abi: ERC20_ABI,
              functionName: "approve",
              args: [factory, value],
            }),
            abi: [...ERC20_ABI],
            gas: MULTIPLY_APPROVE_GAS,
          })
        }
      }

      calls.push({
        to: factory,
        data: encodeFunctionData({
          abi: LOOPER_FACTORY_ABI,
          functionName: "open",
          args: [params, amount, feeBudget],
        }),
        abi: [...LOOPER_FACTORY_ABI],
      })

      return calls
    },
    [pair, evm, factory, evmAddress, slippageBps, buildWithdrawCalls],
  )
}

/**
 * Opens a Multiply position with the collateral itself, in one atomic batch
 * that first withdraws what the wallet lacks from the money market.
 */
export const useOpenMultiplyPosition = (pair: MultiplyPair) => {
  const { t } = useTranslation("strategies")
  const { getAssetWithFallback } = useAssets()
  const display = useResolveAssetDisplay()
  const { buildBatchTx } = useVaultEvmCall()
  const createTransaction = useTransactionsStore((s) => s.createTransaction)
  const buildOpenCalls = useOpenCalls(pair)
  const assertDryRun = useAssertDryRun()

  return useMutation({
    mutationFn: async ({
      amount,
      withdraw,
      leverage,
      collateralPriceInDebt,
    }: OpenMultiplyPositionInput) => {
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
        withdraw: parseUnits(withdraw, collateral.decimals),
        leverage,
        feeBudget: pair.feeBudget,
        ...floors,
      })

      const side = getTradeSide(pair)
      const toastKey = side
        ? (`multiply.trade.${side}.toast` as const)
        : "multiply.open.toast"
      const toastValues = {
        amount,
        symbol: collateral.symbol,
        leverage: getShownLeverage(pair, leverage),
        asset: side && display(getTradeAssets(side, pair).assetId).symbol,
      }

      const tx = await buildBatchTx(calls, MULTIPLY_OPEN_GAS)
      await assertDryRun(tx)

      return createTransaction({
        tx,
        toasts: {
          submitted: t(`${toastKey}.submitted`, toastValues),
          success: t(`${toastKey}.success`, toastValues),
        },
        invalidateQueries: [[MULTIPLY_QUERY_KEY_PREFIX]],
      })
    },
  })
}
