import { FC } from "react"
import { useTranslation } from "react-i18next"

import { EmptyState } from "@/components/EmptyState/EmptyState"
import { PerpsPanelTab } from "@/modules/perps/components/PerpsBottomPanel"

const EMPTY_KEYS = {
  positions: {
    header: "panel.positions.empty",
    description: "panel.positions.empty.description",
  },
  orders: {
    header: "panel.orders.empty",
    description: "panel.orders.empty.description",
  },
  balances: {
    header: "panel.balances.empty",
    description: "panel.balances.empty.description",
  },
  history: {
    header: "panel.history.empty",
    description: "panel.history.empty.description",
  },
} as const satisfies Record<PerpsPanelTab, Record<string, string>>

type PerpsPanelEmptyStateProps = {
  tab: PerpsPanelTab
}

export const PerpsPanelEmptyState: FC<PerpsPanelEmptyStateProps> = ({
  tab,
}) => {
  const { t } = useTranslation("perps")

  return (
    <EmptyState
      header={t(EMPTY_KEYS[tab].header)}
      description={t(EMPTY_KEYS[tab].description)}
    />
  )
}
