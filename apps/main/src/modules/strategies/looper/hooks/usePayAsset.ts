import { useAccount } from "@galacticcouncil/web3-connect"
import {
  queryOptions,
  useQuery,
  type UseQueryResult,
} from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { useInterval } from "react-use"
import { formatUnits, maxUint128 } from "viem"

import { useAccountBalances } from "@/api/balances"
import { withEvmBinding } from "@/api/dryRun"
import { useAccountFeePaymentAssetId } from "@/api/payments"
import { useVaultEvmCall } from "@/modules/strategies/bil/hooks/useVaultWrites"
import {
  LOOPER_MIN_LEVERAGE,
  LOOPER_OPEN_GAS,
  LOOPER_QUERY_KEY_PREFIX,
} from "@/modules/strategies/looper/config/constants"
import { type LooperPair } from "@/modules/strategies/looper/config/pairs"
import { useOpenCalls } from "@/modules/strategies/looper/hooks/useOpenLooperPosition"
import { getPayLimits } from "@/modules/strategies/looper/utils/pay"
import { useEstimateFee } from "@/modules/transactions/hooks/useEstimateFee"
import { useAssets } from "@/providers/assetsProvider"
import { type TProviderContext, useRpcProvider } from "@/providers/rpcProvider"
import { scaleHuman } from "@/utils/formatting"

const openReferenceTxQuery = (
  rpc: TProviderContext,
  {
    pair,
    address,
    buildOpenCalls,
    buildBatchTx,
    enabled,
  }: {
    pair: LooperPair
    address: string
    buildOpenCalls: ReturnType<typeof useOpenCalls>
    buildBatchTx: ReturnType<typeof useVaultEvmCall>["buildBatchTx"]
    enabled: boolean
  },
) =>
  queryOptions({
    queryKey: [LOOPER_QUERY_KEY_PREFIX, "openReference", pair.slug, address],
    enabled: enabled && rpc.isReady && !!address,
    queryFn: async () => {
      const calls = await buildOpenCalls({
        // The fee follows the gas limits, not the amount. This one is above any
        // allowance, so the approval is included.
        amount: maxUint128,
        leverage: LOOPER_MIN_LEVERAGE,
        minIntentDebt: 0n,
        minIntentAToken: 0n,
        feeBudget: pair.feeBudget,
      })
      const tx = await buildBatchTx(calls, LOOPER_OPEN_GAS)
      return withEvmBinding(rpc, address, tx)
    },
  })

const FEE_RETRY_MS = 10_000

const hasFailed = ({
  data,
  errorUpdateCount,
}: Pick<UseQueryResult, "data" | "errorUpdateCount">) =>
  // TanStack clears isError when a refetch starts without data
  data === undefined && errorUpdateCount > 0

export const usePayMaxBalance = (pair: LooperPair) => {
  const rpc = useRpcProvider()
  const address = useAccount().account?.address ?? ""
  const { getAssetWithFallback } = useAssets()
  const { getTransferableBalance } = useAccountBalances()
  const { data: txFeeAssetId } = useAccountFeePaymentAssetId()
  const { buildBatchTx } = useVaultEvmCall()
  const buildOpenCalls = useOpenCalls(pair)
  const { collateralAssetId, feeAssetId, feeBudget } = pair
  const { decimals, existentialDeposit } =
    getAssetWithFallback(collateralAssetId)

  const needsEstimate =
    txFeeAssetId === Number(collateralAssetId) ||
    txFeeAssetId === Number(feeAssetId)
  const reference = useQuery(
    openReferenceTxQuery(rpc, {
      pair,
      address,
      buildOpenCalls,
      buildBatchTx,
      enabled: needsEstimate,
    }),
  )
  const estimate = useEstimateFee(
    needsEstimate ? (reference.data ?? null) : null,
  )

  const isEstimateFailed =
    needsEstimate && (hasFailed(reference) || hasFailed(estimate))
  useInterval(
    () => void (reference.data ? estimate : reference).refetch(),
    isEstimateFailed ? FEE_RETRY_MS : null,
  )

  // The calls carry max_fee_per_gas, so refetching them can change the estimate's
  // query key, which clears its data.
  const feeKey = `${address}:${pair.slug}:${txFeeAssetId}`
  const lastFee = useRef({ key: "", amount: "" })
  if (estimate.data)
    lastFee.current = { key: feeKey, amount: estimate.data.feeEstimate }
  const estimated =
    lastFee.current.key === feeKey ? lastFee.current.amount : undefined
  const amount = needsEstimate ? estimated : "0"
  const txFee =
    txFeeAssetId === undefined || amount === undefined
      ? undefined
      : { assetId: txFeeAssetId.toString(), amount }

  const isFeeAssetMissing = !!address && txFeeAssetId === undefined
  const [isFeeAssetUnread, setIsFeeAssetUnread] = useState(false)
  useEffect(() => {
    if (!isFeeAssetMissing) return
    const timeout = setTimeout(() => setIsFeeAssetUnread(true), FEE_RETRY_MS)
    return () => {
      clearTimeout(timeout)
      setIsFeeAssetUnread(false)
    }
  }, [isFeeAssetMissing, address])

  return {
    isResolved: !!txFee,
    isError: !txFee && (isEstimateFailed || isFeeAssetUnread),
    ...getPayLimits({
      balance: formatUnits(getTransferableBalance(collateralAssetId), decimals),
      decimals,
      existentialDeposit: scaleHuman(existentialDeposit, decimals),
      payAssetId: collateralAssetId,
      budgetAssetId: feeAssetId,
      feeBudget: formatUnits(
        feeBudget,
        getAssetWithFallback(feeAssetId).decimals,
      ),
      txFee,
    }),
  }
}
