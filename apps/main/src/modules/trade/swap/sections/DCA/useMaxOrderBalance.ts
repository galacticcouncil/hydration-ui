import { useAccount } from "@galacticcouncil/web3-connect"
import { useQuery } from "@tanstack/react-query"
import Big from "big.js"

import { useAccountBalances } from "@/api/balances"
import { useAccountFeePaymentAssetId } from "@/api/payments"
import { getTimeFrameMillis } from "@/components/TimeFrame/TimeFrame.utils"
import { DEFAULT_DCA_DURATION } from "@/modules/trade/swap/sections/DCA/useDcaForm"
import { useMaxBalanceWithFee } from "@/modules/transactions/hooks/useMaxBalanceWithFee"
import { useAssets } from "@/providers/assetsProvider"
import { useRpcProvider } from "@/providers/rpcProvider"
import { useTradeSettings } from "@/states/tradeSettings"
import { scaleHuman } from "@/utils/formatting"

export const useMaxOrderBalance = ({
  assetIn,
  assetOut,
}: {
  assetIn: string
  assetOut: string
}) => {
  const { account } = useAccount()
  const { getAssetWithFallback } = useAssets()
  const rpc = useRpcProvider()
  const { data: accountFeePaymentAssetId } = useAccountFeePaymentAssetId()
  const {
    dca: { slippage: twapSlippage },
  } = useTradeSettings()
  const { getTransferableBalance } = useAccountBalances()
  const enabled =
    rpc.isReady && !!account && accountFeePaymentAssetId === Number(assetIn)
  const meta = getAssetWithFallback(assetIn)

  const balance = scaleHuman(
    getTransferableBalance(assetIn).toString(),
    meta.decimals,
  )

  const { data: tx } = useQuery({
    enabled: enabled && Big(balance).gt(0),
    queryKey: ["maxOrderAmount", assetIn, assetOut, twapSlippage, balance],
    queryFn: async () => {
      // The fee does not depend on the amount; price the order a Max
      // click would build.
      const openBudgetDcaOrder =
        await rpc.sdk.api.scheduler.getOpenBudgetDcaOrder(
          Number(assetIn),
          Number(assetOut),
          balance,
          getTimeFrameMillis(DEFAULT_DCA_DURATION),
        )
      const dcaOrder = await rpc.sdk.api.scheduler.getDcaOrder(
        Number(assetIn),
        Number(assetOut),
        balance,
        getTimeFrameMillis(DEFAULT_DCA_DURATION),
        undefined,
      )

      // The same intent useSubmitDcaOrder signs, so the fee matches
      const dcaOrderTx = await rpc.sdk.tx
        .intentOrder(dcaOrder)
        .withBeneficiary(account?.address ?? "")
        .withSlippage(twapSlippage)
        .build()
        .then((tx) => tx.get())

      const openBudgetDcaOrderTx = await rpc.sdk.tx
        .intentOrder(openBudgetDcaOrder)
        .withBeneficiary(account?.address ?? "")
        .withSlippage(twapSlippage)
        .build()
        .then((tx) => tx.get())

      return {
        dcaOrderTx,
        openBudgetDcaOrderTx,
      }
    },
  })

  const limitOrderBalanceWithFee = useMaxBalanceWithFee(tx?.dcaOrderTx ?? null)
  const openBudgetOrderBalanceWithFee = useMaxBalanceWithFee(
    tx?.openBudgetDcaOrderTx ?? null,
  )

  if (!enabled) {
    return {
      limitOrderMaxBalance: balance,
      openBudgetOrderMaxBalance: balance,
    }
  }

  return {
    limitOrderMaxBalance: limitOrderBalanceWithFee?.maxBalanceHuman ?? balance,
    openBudgetOrderMaxBalance:
      openBudgetOrderBalanceWithFee?.maxBalanceHuman ?? balance,
  }
}
