import { useAccount } from "@galacticcouncil/web3-connect"
import { useQuery } from "@tanstack/react-query"

import { useAccountBalances } from "@/api/balances"
import { useAccountFeePaymentAssetId } from "@/api/payments"
import { getTwapSellOrder } from "@/api/trade"
import { getIsIceSwap } from "@/modules/trade/swap/sections/XcSwap/hooks/useIsIceSwap"
import { useMaxBalanceWithFee } from "@/modules/transactions/hooks/useMaxBalanceWithFee"
import { useAssets } from "@/providers/assetsProvider"
import { useRpcProvider } from "@/providers/rpcProvider"
import { useTradeSettings } from "@/states/tradeSettings"
import { scaleHuman } from "@/utils/formatting"

export const useMaxSellAmount = ({
  assetIn,
  assetOut,
  enabled: isEnabled = true,
  isIntentOnly = false,
}: {
  assetIn: string
  assetOut: string
  enabled?: boolean
  /** Orders that are always intents, so Max never estimates a Router swap */
  isIntentOnly?: boolean
}) => {
  const { account } = useAccount()
  const { getAsset, getAssetWithFallback, getErc20AToken } = useAssets()
  const rpc = useRpcProvider()
  const { sdk, isReady } = rpc
  const {
    swap: {
      single: { swapSlippage },
    },
    dca: { slippage: twapSlippage },
  } = useTradeSettings()

  const { data: accountFeePaymentAssetId } = useAccountFeePaymentAssetId()
  const { getTransferableBalance, isBalanceLoading } = useAccountBalances()
  const enabled =
    isEnabled &&
    isReady &&
    !!account &&
    accountFeePaymentAssetId === Number(assetIn)

  const { data: tx, isPending: isTxPending } = useQuery({
    enabled,
    queryKey: [
      "maxSellAmount",
      assetIn,
      assetOut,
      swapSlippage,
      twapSlippage,
      isIntentOnly,
      account?.address,
    ],
    queryFn: async () => {
      const swap = await sdk.api.router.getBestSell(
        Number(assetIn),
        Number(assetOut),
        "1",
      )
      // The same order the TWAP quote builds, so the fee matches what is signed
      const twap = await getTwapSellOrder(
        sdk,
        Number(assetIn),
        Number(assetOut),
        "1",
      )

      const isIceSwap =
        isIntentOnly ||
        (await getIsIceSwap(rpc, swap, swapSlippage, {
          getAsset,
          getErc20AToken,
        }))

      const swapTx = await (
        isIceSwap ? sdk.tx.intentMarket(swap) : sdk.tx.trade(swap)
      )
        .withSlippage(swapSlippage)
        .withBeneficiary(account?.address ?? "")
        .build()
        .then((tx) => tx.get())

      const twapTx = await sdk.tx
        .intentOrder(twap)
        .withSlippage(twapSlippage)
        .withBeneficiary(account?.address ?? "")
        .build()
        .then((tx) => tx.get())

      return {
        swapTx,
        twapTx,
      }
    },
  })

  const maxSwapBalanceWithFee = useMaxBalanceWithFee(tx?.swapTx ?? null)
  const maxTwapBalanceWithFee = useMaxBalanceWithFee(tx?.twapTx ?? null)

  if (!enabled) {
    const balance = scaleHuman(
      getTransferableBalance(assetIn).toString(),
      getAssetWithFallback(assetIn).decimals,
    )

    return {
      maxSwapSellBalance: balance,
      maxTwapSellBalance: balance,
      isMaxSwapSellBalanceLoading: isBalanceLoading,
      isMaxTwapSellBalanceLoading: isBalanceLoading,
    }
  }

  return {
    maxSwapSellBalance: maxSwapBalanceWithFee?.maxBalanceHuman ?? "0",
    maxTwapSellBalance: maxTwapBalanceWithFee?.maxBalanceHuman ?? "0",
    isMaxSwapSellBalanceLoading: isTxPending || !maxSwapBalanceWithFee,
    isMaxTwapSellBalanceLoading: isTxPending || !maxTwapBalanceWithFee,
  }
}
