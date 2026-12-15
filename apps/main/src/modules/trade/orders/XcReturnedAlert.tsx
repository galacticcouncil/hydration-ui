import { Alert, Box } from "@galacticcouncil/ui/components"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import {
  getOrderDestination,
  OrderData,
  XcTwapOrderInfo,
} from "@/modules/trade/orders/lib/orderData"
import { useXcReturnedFills } from "@/modules/trade/orders/lib/useXcReturnedFills"
import { scaleHuman } from "@/utils/formatting"

type XcReturnedAlertProps = {
  readonly order: OrderData
  readonly xc: XcTwapOrderInfo
}

/** Says which part of an xc order came back as WETH instead of its destination asset. */
export const XcReturnedAlert: FC<XcReturnedAlertProps> = ({ order, xc }) => {
  const { t } = useTranslation("trade")
  const returnedFills = useXcReturnedFills(order, xc)

  if (!returnedFills.length) return null

  const returned = returnedFills.reduce(
    (sum, { amountOut }) => sum + amountOut,
    0n,
  )

  return (
    <Box pb="xl">
      <Alert
        variant="warning"
        description={t("trade.orders.xc.detail.returnedAlert", {
          count: returnedFills.length,
          destination: getOrderDestination(order).symbol,
          value: scaleHuman(returned, order.to.decimals),
          symbol: order.to.symbol,
        })}
      />
    </Box>
  )
}
