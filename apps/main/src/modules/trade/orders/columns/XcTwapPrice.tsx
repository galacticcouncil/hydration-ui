import { FC } from "react"

import { SwapPrice } from "@/modules/trade/orders/columns/SwapPrice"
import {
  getOrderDestination,
  OrderData,
  XcTwapOrderInfo,
} from "@/modules/trade/orders/lib/orderData"
import { useXcTwapTradeQuery } from "@/modules/trade/orders/lib/useXcTwapScan"
import { getXcTwapAveragePrice } from "@/modules/trade/orders/lib/xcTwap"

type XcTwapPriceProps = {
  readonly order: OrderData
  readonly xc: XcTwapOrderInfo
}

export const XcTwapPrice: FC<XcTwapPriceProps> = ({ order, xc }) => {
  const { data } = useXcTwapTradeQuery(xc)

  const averagePrice =
    data && xc.destination
      ? getXcTwapAveragePrice(
          data,
          order.from.decimals,
          xc.destination.decimals,
        )
      : null

  return (
    <SwapPrice
      from={order.from}
      to={getOrderDestination(order)}
      price={averagePrice}
    />
  )
}
