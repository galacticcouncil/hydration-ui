import { useAccount } from "@galacticcouncil/web3-connect"
import { useQuery } from "@tanstack/react-query"
import { UseFormReturn } from "react-hook-form"
import { pick } from "remeda"
import { useShallow } from "zustand/shallow"

import { dcaOrderQuery } from "@/api/trade"
import { useXcIntentsClient } from "@/api/xcIntents"
import { xcTwapEstimateQuery } from "@/api/xcIntents"
import { getTimeFrameMillis } from "@/components/TimeFrame/TimeFrame.utils"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { DcaOrdersMode } from "@/modules/trade/swap/sections/DCA/useDcaForm"
import { getXcSwapAmountIn } from "@/modules/trade/swap/sections/XcSwap/lib/xcIntentsSwapParams"
import {
  getXcLeastInAfterSlippage,
  getXcPeriod,
  getXcTranches,
  XC_TWAP_MIN_ORDERS,
} from "@/modules/trade/swap/sections/XcTwap/utils/orders"
import { XcTwapFormValues } from "@/modules/trade/swap/sections/XcTwap/XcTwap.form"
import { useAssets } from "@/providers/assetsProvider"
import { useRpcProvider } from "@/providers/rpcProvider"
import { useTradeSettings } from "@/states/tradeSettings"
import { NATIVE_EVM_ASSET_ID } from "@/utils/consts"

type Args = {
  readonly form: UseFormReturn<XcTwapFormValues>
  readonly refundTo: string | null
  /** From the previous estimate; it doesn't depend on the order count */
  readonly leastIn: bigint | null
}

/** The Intent TWAP estimate for the form. */
export const useXcTwapEstimate = ({ form, refundTo, leastIn }: Args) => {
  const rpc = useRpcProvider()
  const client = useXcIntentsClient()
  const { account } = useAccount()
  const { getAsset } = useAssets()
  const {
    dca: { slippage },
  } = useTradeSettings(useShallow(pick(["dca"])))

  const [sellAsset, sellAmount, destChain, buyAsset, destAddress, duration] =
    form.watch([
      "sellAsset",
      "sellAmount",
      "destChain",
      "buyAsset",
      "destAddress",
      "duration",
    ])
  const orders = form.watch("orders")

  const [debouncedAmount, isAmountSynced] = useDebouncedValue(sellAmount)
  const amountIn = getXcSwapAmountIn(sellAsset, debouncedAmount) ?? 0n
  const durationMs = getTimeFrameMillis(duration)
  const isAuto = orders.type === DcaOrdersMode.Auto

  // Auto: the on-chain DCA's count for selling into WETH, then clamped
  const dcaOrderOptions = dcaOrderQuery(rpc, {
    sellAsset,
    sellAmount: debouncedAmount,
    buyAsset: getAsset(NATIVE_EVM_ASSET_ID) ?? null,
    duration,
    orders: { type: DcaOrdersMode.Auto },
    limitEnabled: false,
    limitPrice: "",
  })
  const { data: dcaOrder, isSuccess: isDcaOrderReady } = useQuery({
    ...dcaOrderOptions,
    enabled: isAuto && dcaOrderOptions.enabled,
  })

  const tranches = isAuto
    ? isDcaOrderReady
      ? Math.max(
          XC_TWAP_MIN_ORDERS,
          getXcTranches({
            mode: DcaOrdersMode.Auto,
            custom: 0,
            // null below the on-chain DCA minimum budget
            suggested: dcaOrder?.tradeCount ?? XC_TWAP_MIN_ORDERS,
            amountIn,
            leastIn: leastIn ?? 0n,
          }),
        )
      : null
    : (orders.value ?? null)

  const recipient = destAddress.trim()
  const destination = buyAsset?.oneClickId ?? ""

  const isEnabled =
    !!account &&
    !!sellAsset &&
    amountIn > 0n &&
    !!destination &&
    !!destChain?.addressValidator(recipient) &&
    !!refundTo &&
    durationMs > 0 &&
    tranches !== null &&
    tranches >= XC_TWAP_MIN_ORDERS

  // No minDelivery: it defaults to the route minimum, which every order reaches.
  // The router holds anything below it until the deadline, so a larger one
  // could delay the last payout by a day.
  const params = {
    account: account?.address ?? "",
    assetIn: Number(sellAsset?.id),
    amountIn,
    destination,
    recipient,
    refundTo: refundTo ?? "",
    tranches: tranches ?? 0,
    period: getXcPeriod(durationMs, tranches || 1),
    slippage,
  }

  const estimateQuery = useQuery({
    ...xcTwapEstimateQuery(client, params),
    enabled: isEnabled,
    // Keep the last estimate (and its leastIn) while the amount or order
    // count moves, but not across a different asset pair
    placeholderData: (previousData, previousQuery) => {
      const [, , previousAssetIn, , previousDestination] =
        previousQuery?.queryKey ?? []

      return previousAssetIn === Number(sellAsset?.id) &&
        previousDestination === destination
        ? previousData
        : undefined
    },
  })

  return {
    estimate: isEnabled ? estimateQuery.data : undefined,
    /** What the estimate was asked with; the submit re-fetches it */
    params: isEnabled ? params : null,
    leastIn: estimateQuery.data
      ? getXcLeastInAfterSlippage(estimateQuery.data.leastIn, slippage)
      : null,
    tranches,
    isLoading:
      isEnabled &&
      (!isAmountSynced ||
        estimateQuery.isLoading ||
        estimateQuery.isPlaceholderData),
    error: isEnabled ? estimateQuery.error : null,
  }
}
