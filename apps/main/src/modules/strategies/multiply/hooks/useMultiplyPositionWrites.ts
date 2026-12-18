import { readPositions, readReserves } from "@galacticcouncil/money-market/core"
import { useMoneyMarket } from "@galacticcouncil/money-market/react"
import { safeConvertH160toSS58 } from "@galacticcouncil/utils"
import { useMutation } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { encodeFunctionData, erc20Abi, type Hex, parseUnits } from "viem"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { ERC20_ABI } from "@/modules/strategies/bil/config/abi"
import {
  type BatchEvmCall,
  useVaultEvmCall,
} from "@/modules/strategies/bil/hooks/useVaultWrites"
import {
  LOOPER_FACTORY_ABI,
  LOOPER_POSITION_ABI,
} from "@/modules/strategies/multiply/config/abi"
import {
  MULTIPLY_ACTION_GAS,
  MULTIPLY_APPROVE_GAS,
  MULTIPLY_GIFT_GAS,
  MULTIPLY_MAX_GIFTS,
  MULTIPLY_QUERY_KEY_PREFIX,
  MULTIPLY_SLIPPAGE_GAS,
} from "@/modules/strategies/multiply/config/constants"
import {
  LOOPER_FACTORY,
  type MultiplyPair,
} from "@/modules/strategies/multiply/config/pairs"
import { type MultiplyPosition } from "@/modules/strategies/multiply/hooks/useMultiplyPositions"
import { useAssertDryRun } from "@/modules/strategies/multiply/hooks/useOpenMultiplyPosition"
import { getGiftATokens } from "@/modules/strategies/multiply/utils/gifts"
import { isRungExpired } from "@/modules/strategies/multiply/utils/status"
import { useRpcProvider } from "@/providers/rpcProvider"
import { toLooperBps } from "@/states/looperSettings"
import { useTransactionsStore } from "@/states/transactions"

const INVALIDATE = [[MULTIPLY_QUERY_KEY_PREFIX]]

const positionCall = (
  position: Hex,
  functionName: "withdraw" | "close" | "resume",
  args: readonly bigint[] = [],
): BatchEvmCall => ({
  to: position,
  data: encodeFunctionData({
    abi: LOOPER_POSITION_ABI,
    functionName,
    args: args as never,
  }),
  abi: [...LOOPER_POSITION_ABI],
})

const setSlippageCall = (position: Hex, bps: number): BatchEvmCall => ({
  to: position,
  data: encodeFunctionData({
    abi: LOOPER_POSITION_ABI,
    functionName: "setSlippage",
    args: [bps],
  }),
  abi: [...LOOPER_POSITION_ABI],
  gas: MULTIPLY_SLIPPAGE_GAS,
})

export const useMultiplyPositionWrites = (pair: MultiplyPair) => {
  const { t } = useTranslation("strategies")
  const { evm, papi } = useRpcProvider()
  const display = useResolveAssetDisplay()
  const { config, market } = useMoneyMarket()
  const { evmAddress, submitBatch, buildBatchTx } = useVaultEvmCall()
  const createTransaction = useTransactionsStore((s) => s.createTransaction)
  const assertDryRun = useAssertDryRun()

  const collateral = display(pair.collateralAssetId)
  const submit = (
    calls: BatchEvmCall[],
    toasts: { submitted: string; success: string },
  ) => submitBatch(calls, toasts, INVALIDATE, MULTIPLY_ACTION_GAS)

  const deposit = useMutation({
    mutationFn: async ({
      position,
      amount,
      slippage,
    }: {
      position: MultiplyPosition
      amount: string
      // percent; set before the deposit, whose first step runs with it
      slippage: number
    }) => {
      const amountBig = parseUnits(amount, collateral.decimals)
      const calls: BatchEvmCall[] = []

      const bps = toLooperBps(slippage)
      if (bps !== position.slippageBps) {
        calls.push(setSlippageCall(position.address, bps))
      }

      const allowance = await evm.readContract({
        address: pair.collateral,
        abi: ERC20_ABI,
        functionName: "allowance",
        args: [evmAddress, LOOPER_FACTORY],
      })
      if (allowance < amountBig) {
        calls.push({
          to: pair.collateral,
          data: encodeFunctionData({
            abi: ERC20_ABI,
            functionName: "approve",
            args: [LOOPER_FACTORY, amountBig],
          }),
          abi: [...ERC20_ABI],
          gas: MULTIPLY_APPROVE_GAS,
        })
      }

      calls.push({
        to: LOOPER_FACTORY,
        data: encodeFunctionData({
          abi: LOOPER_FACTORY_ABI,
          functionName: "deposit",
          args: [position.id, amountBig],
        }),
        abi: [...LOOPER_FACTORY_ABI],
      })

      const values = {
        amount,
        symbol: collateral.symbol,
        id: position.id.toString(),
        pair: `${collateral.symbol}/${display(pair.debtAssetId).symbol}`,
      }
      const tx = await buildBatchTx(calls, MULTIPLY_ACTION_GAS)
      await assertDryRun(tx)
      return createTransaction({
        tx,
        toasts: {
          submitted: t("multiply.deposit.toast.submitted", values),
          success: t("multiply.deposit.toast.success", values),
        },
        invalidateQueries: INVALIDATE,
      })
    },
  })

  const withdraw = useMutation({
    mutationFn: ({
      position,
      amount,
    }: {
      position: MultiplyPosition
      amount: string
    }) => {
      const values = {
        amount,
        symbol: collateral.symbol,
        id: position.id.toString(),
      }
      return submit(
        [
          positionCall(position.address, "withdraw", [
            parseUnits(amount, collateral.decimals),
          ]),
        ],
        {
          submitted: t("multiply.withdraw.toast.submitted", values),
          success: t("multiply.withdraw.toast.success", values),
        },
      )
    },
  })

  // Transfers that would revert are left out; the gift stays claimable through
  // `execute` after the close. Read one by one: lark3 caps a JSON-RPC batch.
  const getGiftCalls = async (position: Hex): Promise<BatchEvmCall[]> => {
    const [{ reserves }, { positions }] = await Promise.all([
      readReserves(config, market),
      readPositions(config, market, position),
    ])
    const gifts = getGiftATokens(reserves, positions, pair.aCollateral)
    const calls: BatchEvmCall[] = []

    for (const aToken of gifts) {
      if (calls.length === MULTIPLY_MAX_GIFTS) break
      try {
        const balance = await evm.readContract({
          address: aToken,
          abi: ERC20_ABI,
          functionName: "balanceOf",
          args: [position],
        })
        const data = encodeFunctionData({
          abi: LOOPER_POSITION_ABI,
          functionName: "execute",
          args: [
            aToken,
            0n,
            encodeFunctionData({
              abi: erc20Abi,
              functionName: "transfer",
              args: [evmAddress, balance],
            }),
          ],
        })
        await evm.call({
          account: evmAddress,
          to: position,
          data,
          gas: MULTIPLY_GIFT_GAS,
        })
        calls.push({
          to: position,
          data,
          abi: [...LOOPER_POSITION_ABI],
          gas: MULTIPLY_GIFT_GAS,
        })
      } catch (error) {
        console.error(`Gift ${aToken} can't be moved out`, error)
      }
    }

    return calls
  }

  const close = useMutation({
    mutationFn: async (position: MultiplyPosition) => {
      const values = { id: position.id.toString() }
      // a gift must never stand in the way of closing
      const giftCalls = await getGiftCalls(position.address).catch((error) => {
        console.error("Failed to read gifts", error)
        return []
      })
      const calls = [...giftCalls, positionCall(position.address, "close")]
      return submit(calls, {
        submitted: t("multiply.close.toast.submitted", values),
        success: t("multiply.close.toast.success", values),
      })
    },
  })

  /**
   * A stalled ladder resumes with id 0. A rung past its deadline needs its live
   * intent id, read from the position's own account; when the intent is
   * already cleaned up, the id is rebuilt from its submission second, which
   * still passes the contract's prefix check and falls through to reconcile.
   */
  const resume = useMutation({
    mutationFn: async (position: MultiplyPosition) => {
      let intentId = 0n

      if (isRungExpired(position, Date.now())) {
        const submittedAt = BigInt(position.pendingSubmittedAt)
        const entries = await papi.query.Intent.AccountIntents.getEntries(
          safeConvertH160toSS58(position.address),
        )
        const live = entries
          .map(({ keyArgs }) => keyArgs[1])
          .find((id) => (id >> 64n) / 1000n === submittedAt)

        intentId = live ?? (submittedAt * 1000n) << 64n
      }

      const values = { id: position.id.toString() }
      return submit([positionCall(position.address, "resume", [intentId])], {
        submitted: t("multiply.resume.toast.submitted", values),
        success: t("multiply.resume.toast.success", values),
      })
    },
  })

  const setTradeLimit = useMutation({
    mutationFn: ({
      position,
      slippage,
    }: {
      position: MultiplyPosition
      slippage: number
    }) => {
      const values = { id: position.id.toString(), value: slippage }
      return submit(
        [setSlippageCall(position.address, toLooperBps(slippage))],
        {
          submitted: t("multiply.tradeLimit.toast.submitted", values),
          success: t("multiply.tradeLimit.toast.success", values),
        },
      )
    },
  })

  return { deposit, withdraw, close, resume, setTradeLimit }
}
