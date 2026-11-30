import { useWeb3ConnectModal, WalletMode } from "@galacticcouncil/web3-connect"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import {
  EmptyState,
  EmptyStateAction,
} from "@/components/EmptyState/EmptyState"
import { PerpsPanelTab } from "@/modules/perps/components/PerpsBottomPanel"

const CONNECT_KEYS = {
  positions: "panel.positions.connect",
  orders: "panel.orders.connect",
  balances: "panel.balances.connect",
  history: "panel.history.connect",
} as const satisfies Record<PerpsPanelTab, string>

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
  /** False without an EVM account, which is all Hyperliquid can read. */
  isConnected: boolean
}

export const PerpsPanelEmptyState: FC<PerpsPanelEmptyStateProps> = ({
  tab,
  isConnected,
}) => {
  const { t } = useTranslation("perps")
  const { toggle } = useWeb3ConnectModal()

  if (!isConnected) {
    return (
      <EmptyState
        header={t(CONNECT_KEYS[tab])}
        description={t("panel.connect.description")}
        action={
          <EmptyStateAction onClick={() => toggle(WalletMode.EVM)}>
            {t("panel.connect.cta")}
          </EmptyStateAction>
        }
      />
    )
  }

  return (
    <EmptyState
      header={t(EMPTY_KEYS[tab].header)}
      description={t(EMPTY_KEYS[tab].description)}
    />
  )
}
