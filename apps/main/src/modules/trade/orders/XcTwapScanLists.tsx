import { Separator } from "@galacticcouncil/ui/components"
import { neckwork } from "@galacticcouncil/utils"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { XcScanOrder } from "@/api/xcIntents"
import { toIntentActivitySlug } from "@/modules/trade/orders/lib/apiVocabulary"
import {
  OrderData,
  XcTwapOrderInfo,
} from "@/modules/trade/orders/lib/orderData"
import { useXcReturnedFills } from "@/modules/trade/orders/lib/useXcReturnedFills"
import { useXcTwapTradeQuery } from "@/modules/trade/orders/lib/useXcTwapScan"
import { XcFill } from "@/modules/trade/orders/lib/xcReturnedFills"
import {
  getXcOrderExtrinsic,
  getXcOrderTxLink,
} from "@/modules/trade/orders/lib/xcTwap"
import { XcTwapPayoutRow } from "@/modules/trade/orders/XcTwapPayoutRow"
import { XcTwapScanList } from "@/modules/trade/orders/XcTwapScanList"
import { SXcTwapScanLists } from "@/modules/trade/orders/XcTwapScanLists.styled"
import { XcTwapScanRow } from "@/modules/trade/orders/XcTwapScanRow"
import { scaleHuman } from "@/utils/formatting"

const ORDER_STATE_KEYS = {
  published: "trade.orders.xc.detail.published",
  forwarded: "trade.orders.xc.detail.forwarded",
  swapped: "trade.orders.xc.detail.swapped",
} as const satisfies Record<XcScanOrder["state"], string>

/** A scan order, or a fill that never became one. */
type OrderItem =
  | { readonly order: XcScanOrder }
  | { readonly returnedFill: XcFill }

const getItemBlock = (item: OrderItem) =>
  "order" in item
    ? (getXcOrderExtrinsic(item.order)?.block ?? 0)
    : item.returnedFill.block

type XcTwapScanListsProps = {
  readonly order: OrderData
  readonly xc: XcTwapOrderInfo
}

/** Replaces past executions for xc TWAPs: scan's orders and payouts. */
export const XcTwapScanLists: FC<XcTwapScanListsProps> = ({ order, xc }) => {
  const { t } = useTranslation(["common", "trade"])
  const { data, isError, isLoading } = useXcTwapTradeQuery(xc)
  const returnedFills = useXcReturnedFills(order, xc)

  if (data === null) return null

  const isUnavailable = !data && isError
  const orders = data?.orders ?? []
  const payouts = data?.payouts ?? []
  const orderItems: OrderItem[] = [
    ...orders.map((order) => ({ order })),
    ...returnedFills.map((returnedFill) => ({ returnedFill })),
  ].toSorted((a, b) => getItemBlock(a) - getItemBlock(b))

  const renderScanOrder = (scanOrder: XcScanOrder) => (
    <XcTwapScanRow
      amount={
        scanOrder.amount_in && scanOrder.asset_in_meta
          ? t("currency", {
              value: scaleHuman(
                scanOrder.amount_in,
                scanOrder.asset_in_meta.decimals,
              ),
              symbol: scanOrder.asset_in_meta.symbol,
            })
          : null
      }
      timestamp={scanOrder.published?.blockTimestamp ?? null}
      state={t(`trade:${ORDER_STATE_KEYS[scanOrder.state]}`)}
      isStateSuccess={scanOrder.state === "swapped"}
      link={getXcOrderTxLink(scanOrder)}
    />
  )

  const renderReturnedFill = (fill: XcFill) => {
    const slug = toIntentActivitySlug(fill.kind)

    return (
      <XcTwapScanRow
        amount={t("currency", {
          value: scaleHuman(fill.amountIn, order.from.decimals),
          symbol: order.from.symbol,
        })}
        timestamp={fill.timestamp}
        state={t("trade:trade.orders.xc.detail.returned", {
          value: scaleHuman(fill.amountOut, order.to.decimals),
          symbol: order.to.symbol,
        })}
        link={
          slug
            ? neckwork.activityEvent(slug, fill.block, fill.eventIndex)
            : null
        }
      />
    )
  }

  return (
    <SXcTwapScanLists>
      <XcTwapScanList
        title={t("trade:trade.orders.xc.detail.orders")}
        items={orderItems}
        isLoading={isLoading}
        isUnavailable={isUnavailable}
        renderItem={(item) =>
          "order" in item
            ? renderScanOrder(item.order)
            : renderReturnedFill(item.returnedFill)
        }
      />
      <Separator />
      <XcTwapScanList
        title={t("trade:trade.orders.xc.detail.payouts")}
        items={payouts}
        isLoading={isLoading}
        isUnavailable={isUnavailable}
        renderItem={(payout) => (
          <XcTwapPayoutRow
            payout={payout}
            xc={xc}
            destinationAsset={data?.trade.destination_asset ?? ""}
          />
        )}
      />
    </SXcTwapScanLists>
  )
}
