import {
  Flex,
  ToggleGroup,
  ToggleGroupItem,
} from "@galacticcouncil/ui/components"
import { useAccount } from "@galacticcouncil/web3-connect"
import { useLocation, useNavigate, useSearch } from "@tanstack/react-router"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { TabItem, TabMenu } from "@/components/TabMenu"
import { TabMenuItem } from "@/components/TabMenu/TabMenuItem"
import { PaginationProps } from "@/hooks/useDataTableUrlPagination"
import { TradeHistorySearchParams } from "@/routes/trade/_history/route"

const PAIR_FILTER_ENABLED = false

export const tradeOrderTabs = [
  "orderHistory",
  "openOrders",
  "marketActivity",
] as const

export type TradeOrderTab = (typeof tradeOrderTabs)[number]

/**
 * The tab in the URL, else Order history with a wallet and the global Market
 * activity without one (the personal tabs have nothing to show then).
 */
export const useTradeOrdersTab = (): TradeOrderTab => {
  const { tab } = useSearch({ from: "/trade/_history" })
  const { isConnected } = useAccount()

  return tab ?? (isConnected ? "orderHistory" : "marketActivity")
}

/**
 * Order History shows ONE source at a time. The two endpoints each page over
 * their own whole set, so a merged view would have to give up server
 * pagination — see wayfinder ticket 03. The cut is by SOURCE, not by order
 * kind: "intents" holds both TWAP and limit intents, because they are one
 * request.
 */
export const orderHistoryKinds = ["dca", "intents"] as const

export type OrderHistoryKind = (typeof orderHistoryKinds)[number]

const ORDER_HISTORY_KIND_KEYS = {
  dca: "trade.orders.orderHistory.source.dca",
  intents: "trade.orders.orderHistory.source.intents",
} as const satisfies Record<OrderHistoryKind, string>

const TAB_TITLE_KEYS = {
  openOrders: "trade.orders.openOrders",
  orderHistory: "trade.orders.orderHistory",
  marketActivity: "trade.orders.marketActivity",
} as const satisfies Record<TradeOrderTab, string>

type PairFilter = "all" | "current"

type Props = {
  readonly tabs?: ReadonlyArray<TradeOrderTab>
  readonly paginationProps: PaginationProps
  readonly openOrdersCount: number
  readonly kind?: OrderHistoryKind
  readonly onKindChange?: (kind: OrderHistoryKind) => void
}

export const TradeOrdersHeader: FC<Props> = ({
  tabs = tradeOrderTabs,
  paginationProps,
  openOrdersCount,
  kind,
  onKindChange,
}) => {
  const { t } = useTranslation("trade")
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { allPairs, assetIn, assetOut, destPlatform } = useSearch({
    from: "/trade/_history",
  })
  const tab = useTradeOrdersTab()

  const showSourceToggle =
    !!onKindChange && tab === ("orderHistory" satisfies TradeOrderTab)

  return (
    <Flex align="center" px="xl">
      <TabMenu
        gap="base"
        my="l"
        horizontalEdgeOffset="xl"
        items={tabs.map<TabItem>((tab) => ({
          to: pathname,
          title: t(TAB_TITLE_KEYS[tab]),
          search: {
            tab,
            allPairs,
            assetIn,
            assetOut,
            destPlatform,
          } satisfies TradeHistorySearchParams,
          resetScroll: false,
        }))}
        onClick={() => paginationProps.onPageClick(1)}
        renderItem={(item) => (
          <TabMenuItem
            size="small"
            item={item}
            variant="muted"
            isActive={item.search?.tab === tab}
            badge={
              item.search?.tab === ("openOrders" satisfies TradeOrderTab) &&
              openOrdersCount > 0
                ? openOrdersCount
                : undefined
            }
          />
        )}
      />
      {showSourceToggle && (
        <Flex ml="auto" pl="xl" sx={{ flexShrink: 0 }}>
          <ToggleGroup<OrderHistoryKind>
            type="single"
            size="small"
            value={kind}
            onValueChange={(value) => {
              if (!value) return

              onKindChange(value)
              paginationProps.onPageClick(1)
            }}
          >
            {orderHistoryKinds.map((value) => (
              <ToggleGroupItem key={value} value={value}>
                {t(ORDER_HISTORY_KIND_KEYS[value])}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Flex>
      )}
      {PAIR_FILTER_ENABLED && (
        <Flex ml="auto" pl="xl" sx={{ flexShrink: 0 }}>
          <ToggleGroup<PairFilter>
            type="single"
            size="small"
            value={allPairs ? "all" : "current"}
            onValueChange={(value) => {
              if (!value) return

              navigate({
                to: ".",
                search: (search) => ({
                  ...search,
                  allPairs: value === "all",
                  page: 1,
                }),
                resetScroll: false,
              })
            }}
          >
            <ToggleGroupItem value="all">
              {t("trade.orders.allPairs.on")}
            </ToggleGroupItem>
            <ToggleGroupItem value="current">
              {t("trade.orders.allPairs.off")}
            </ToggleGroupItem>
          </ToggleGroup>
        </Flex>
      )}
    </Flex>
  )
}
