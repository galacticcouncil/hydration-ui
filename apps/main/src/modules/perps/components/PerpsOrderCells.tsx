import {
  ButtonTransparent,
  Chip,
  Flex,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { PerpsCoinLogo } from "@/modules/perps/components/PerpsCoinLogo"
import { PerpsOrder } from "@/modules/perps/PerpsPage.data"
import { getMarketPair } from "@/modules/perps/utils/pair"

const ORDER_TYPE_KEYS = {
  Market: "panel.orders.type.market",
  Limit: "panel.orders.type.limit",
  "Stop Market": "panel.orders.type.stopMarket",
  "Stop Limit": "panel.orders.type.stopLimit",
  "Take Profit Market": "panel.orders.type.takeProfitMarket",
  "Take Profit Limit": "panel.orders.type.takeProfitLimit",
  "Twap Slice": "panel.orders.type.twapSlice",
  "Vault Close": "panel.orders.type.vaultClose",
  "Spot Dust Conversion": "panel.orders.type.spotDustConversion",
} as const satisfies Record<PerpsOrder["orderType"], string>

type OrderCellProps = { order: PerpsOrder }

/**
 * A listed market switches the page to it; any other shows its wire name.
 * `withSide` puts the side under the pair and stretches the cell, for the
 * phone cards' header.
 */
export const PerpsOrderMarketCell: FC<
  OrderCellProps & {
    withSide?: boolean
    onMarketSelect: (symbol: string) => void
  }
> = ({ order, withSide = false, onMarketSelect }) => {
  const { t } = useTranslation("perps")

  const pair = (
    <Text fw={600} whiteSpace="nowrap">
      {order.isListed ? t("pair", getMarketPair(order.symbol)) : order.symbol}
    </Text>
  )

  const content = (
    <>
      <PerpsCoinLogo
        coin={order.symbol}
        isSpot={order.isSpot}
        size={withSide ? "medium" : "small"}
      />
      {withSide ? (
        <Stack>
          {pair}
          <Text fs="p6">
            <PerpsOrderSideCell order={order} />
          </Text>
        </Stack>
      ) : (
        pair
      )}
    </>
  )

  if (!order.isListed) {
    return (
      <Flex align="center" gap="base">
        {content}
      </Flex>
    )
  }

  return (
    <ButtonTransparent
      sx={{
        gap: "base",
        justifyContent: "start",
        textAlign: "start",
        width: withSide ? "100%" : undefined,
      }}
      onClick={() => onMarketSelect(order.symbol)}
    >
      {content}
    </ButtonTransparent>
  )
}

export const PerpsOrderTypeCell: FC<OrderCellProps> = ({ order }) => {
  const { t } = useTranslation("perps")

  return (
    <Flex align="center" gap="s" sx={{ whiteSpace: "nowrap" }}>
      {t(ORDER_TYPE_KEYS[order.orderType])}
      {order.isReduceOnly && (
        <Chip size="small" variant="tertiary">
          {t("panel.orders.reduceOnly")}
        </Chip>
      )}
    </Flex>
  )
}

export const PerpsOrderSideCell: FC<OrderCellProps> = ({ order }) => {
  const { t } = useTranslation("common")

  return (
    <Text
      as="span"
      color={
        order.isBuy
          ? getToken("details.values.positive")
          : getToken("details.values.negative")
      }
    >
      {t(order.isBuy ? "buy" : "sell")}
    </Text>
  )
}
