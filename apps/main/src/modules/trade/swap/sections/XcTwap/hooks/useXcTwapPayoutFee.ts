import Big from "big.js"
import { useFormContext } from "react-hook-form"

import { useKrakenSpotPrice } from "@/api/external/kraken"
import { getSelectedPayout } from "@/modules/trade/swap/sections/XcTwap/utils/payout"
import { XcTwapFormValues } from "@/modules/trade/swap/sections/XcTwap/XcTwap.form"
import { useXcTwap } from "@/modules/trade/swap/sections/XcTwap/XcTwapProvider"
import { toDecimal } from "@/utils/formatting"

/** What the destination chain takes over the chosen option's payouts; 0 for NEAR */
export const useXcTwapPayoutFee = () => {
  const { watch } = useFormContext<XcTwapFormValues>()
  const { estimate } = useXcTwap()
  const [destChain, buyAsset, payoutEvery] = watch([
    "destChain",
    "buyAsset",
    "payoutEvery",
  ])

  const payouts = estimate
    ? getSelectedPayout(estimate, payoutEvery).payouts
    : 0
  const payoutFeeTotal = estimate ? BigInt(payouts) * estimate.fees.payout : 0n
  const payoutFee = buyAsset
    ? toDecimal(payoutFeeTotal, buyAsset.decimals)
    : "0"
  // Kraken USD price of the destination coin (BTC, ZEC, NEAR)
  const { data: spotPrice } = useKrakenSpotPrice(destChain?.platform)
  const payoutFeeUsd =
    payoutFeeTotal > 0n
      ? spotPrice
        ? Big(payoutFee).times(spotPrice).toString()
        : null
      : "0"

  return { payouts, payoutFee, payoutFeeUsd, spotPrice }
}
