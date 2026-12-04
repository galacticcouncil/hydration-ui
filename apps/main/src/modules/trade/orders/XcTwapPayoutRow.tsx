import { FC } from "react"
import { useTranslation } from "react-i18next"

import { XcScanPayout } from "@/api/xcIntents"
import { XcTwapOrderInfo } from "@/modules/trade/orders/lib/orderData"
import {
  getXcPayoutAmount,
  getXcPayoutTxLink,
  isXcPayoutInTransit,
} from "@/modules/trade/orders/lib/xcTwap"
import { XcTwapScanRow } from "@/modules/trade/orders/XcTwapScanRow"

type XcTwapPayoutRowProps = {
  readonly payout: XcScanPayout
  readonly xc: XcTwapOrderInfo
  readonly destinationAsset: string
}

export const XcTwapPayoutRow: FC<XcTwapPayoutRowProps> = ({
  payout,
  xc,
  destinationAsset,
}) => {
  const { t } = useTranslation(["common", "trade"])
  const amount = getXcPayoutAmount(payout, xc.destination)

  const isPending = isXcPayoutInTransit(destinationAsset, payout)
  const state = isPending
    ? t("pending")
    : t(`trade:trade.orders.xc.detail.${payout.state}`)

  return (
    <XcTwapScanRow
      amount={amount ? t("currency", amount) : null}
      timestamp={
        payout.dest_at
          ? Number(payout.dest_at)
          : (payout.signed?.blockTimestamp ?? null)
      }
      state={state}
      isStateSuccess={!isPending && payout.state === "delivered"}
      link={getXcPayoutTxLink(destinationAsset, payout)}
    />
  )
}
