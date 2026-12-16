import {
  Button,
  Flex,
  Paper,
  ScrollArea,
  Separator,
} from "@galacticcouncil/ui/components"
import { FC, useState } from "react"
import { useTranslation } from "react-i18next"

import { TabMenuBadge } from "@/components/TabMenu/TabMenuBadge"
import { PerpsAdjustMargin } from "@/modules/perps/components/PerpsAdjustMargin"
import { PerpsBalances } from "@/modules/perps/components/PerpsBalances"
import { PerpsClosePosition } from "@/modules/perps/components/PerpsClosePosition"
import {
  DepositTab,
  PerpsDeposit,
} from "@/modules/perps/components/PerpsDeposit"
import { PerpsOpenOrders } from "@/modules/perps/components/PerpsOpenOrders"
import { PerpsOrderHistory } from "@/modules/perps/components/PerpsOrderHistory"
import { PerpsPanelEmptyState } from "@/modules/perps/components/PerpsPanelEmptyState"
import { PerpsPositions } from "@/modules/perps/components/PerpsPositions"
import { PerpsTpsl } from "@/modules/perps/components/PerpsTpsl"
import {
  PerpsPosition,
  usePerpsAddress,
  usePerpsBalances,
  usePerpsOpenOrders,
  usePerpsPositions,
} from "@/modules/perps/PerpsPage.data"

const PERPS_PANEL_TABS = ["positions", "orders", "balances", "history"] as const

export type PerpsPanelTab = (typeof PERPS_PANEL_TABS)[number]

const TAB_TITLE_KEYS = {
  positions: "panel.tab.positions",
  orders: "panel.tab.orders",
  balances: "panel.tab.balances",
  history: "panel.tab.history",
} as const satisfies Record<PerpsPanelTab, string>

type PerpsBottomPanelProps = {
  onMarketSelect: (symbol: string) => void
}

export const PerpsBottomPanel: FC<PerpsBottomPanelProps> = ({
  onMarketSelect,
}) => {
  const { t } = useTranslation(["perps", "common"])
  const [tab, setTab] = useState<PerpsPanelTab>("positions")
  const [fundsTab, setFundsTab] = useState<DepositTab | null>(null)
  const [closing, setClosing] = useState<PerpsPosition | null>(null)
  const [adjusting, setAdjusting] = useState<PerpsPosition | null>(null)
  const [protecting, setProtecting] = useState<PerpsPosition | null>(null)

  // Empty without an EVM account: the panel then asks for one on every tab.
  const isConnected = !!usePerpsAddress()
  const { positions, isLoading: isPositionsLoading } = usePerpsPositions()
  const { orders, isLoading: isOrdersLoading } = usePerpsOpenOrders()
  const { balances, isLoading: isBalancesLoading } = usePerpsBalances()

  const counts: Record<PerpsPanelTab, number> = {
    positions: positions.length,
    orders: orders.length,
    balances: balances.length,
    history: 0,
  }

  // The live position, so a modal follows fills; the snapshot once it's gone.
  const livePosition = (snapshot: PerpsPosition | null) =>
    snapshot
      ? (positions.find((p) => p.coin === snapshot.coin) ?? snapshot)
      : null

  const renderTab = () => {
    if (!isConnected) {
      return <PerpsPanelEmptyState tab={tab} />
    }

    switch (tab) {
      case "balances":
        return (
          <PerpsBalances balances={balances} isLoading={isBalancesLoading} />
        )
      case "history":
        return <PerpsOrderHistory onMarketSelect={onMarketSelect} />
      case "positions":
        return (
          <PerpsPositions
            positions={positions}
            isLoading={isPositionsLoading}
            onMarketSelect={onMarketSelect}
            onTpsl={setProtecting}
            onClose={setClosing}
            onAdjustMargin={setAdjusting}
          />
        )
      case "orders":
        return (
          <PerpsOpenOrders
            orders={orders}
            isLoading={isOrdersLoading}
            onMarketSelect={onMarketSelect}
          />
        )
    }
  }

  return (
    <Paper overflow="hidden">
      <Flex align="center" gap="m" px="xl">
        <ScrollArea
          orientation="horizontal"
          horizontalEdgeOffset="xl"
          hideScrollbar
          sx={{ flex: 1, minWidth: 0 }}
        >
          <Flex gap="base" my="l">
            {PERPS_PANEL_TABS.map((key) => (
              <Button
                key={key}
                size="small"
                variant={key === tab ? "secondary" : "muted"}
                aria-pressed={key === tab}
                sx={{ minWidth: "2xl", flexShrink: 0 }}
                onClick={() => setTab(key)}
              >
                {t(TAB_TITLE_KEYS[key])}
                {counts[key] > 0 && <TabMenuBadge>{counts[key]}</TabMenuBadge>}
              </Button>
            ))}
          </Flex>
        </ScrollArea>

        <Flex gap="xs" sx={{ flexShrink: 0 }}>
          <Button
            size="small"
            variant="tertiary"
            onClick={() => setFundsTab("withdraw")}
          >
            {t("withdraw.title")}
          </Button>
          <Button
            size="small"
            variant="tertiary"
            onClick={() => setFundsTab("hydration")}
          >
            {t("deposit.title")}
          </Button>
        </Flex>
      </Flex>
      <Separator />
      <div sx={{ overflowX: "auto" }}>{renderTab()}</div>

      <PerpsDeposit
        open={fundsTab !== null}
        onOpenChange={(open) => !open && setFundsTab(null)}
        initialTab={fundsTab ?? undefined}
      />
      <PerpsClosePosition
        position={livePosition(closing)}
        onClose={() => setClosing(null)}
      />
      <PerpsAdjustMargin
        position={livePosition(adjusting)}
        onClose={() => setAdjusting(null)}
      />
      <PerpsTpsl
        position={livePosition(protecting)}
        onClose={() => setProtecting(null)}
      />
    </Paper>
  )
}
