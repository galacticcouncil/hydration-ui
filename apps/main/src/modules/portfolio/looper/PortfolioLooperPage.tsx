import { useAccount } from "@galacticcouncil/web3-connect"
import { Navigate } from "@tanstack/react-router"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { LINKS } from "@/config/navigation"
import { ReserveApyProvider } from "@/modules/money-market/apy/ReserveApyProvider"
import { PortfolioLooper } from "@/modules/portfolio/looper/PortfolioLooper"
import { PortfolioEmptyState } from "@/modules/portfolio/PortfolioEmptyState"
import { LooperRewardsProvider } from "@/modules/strategies/looper/hooks/useLooperRewards"
import { useRpcProvider } from "@/providers/rpcProvider"

export const PortfolioLooperPage: FC = () => {
  const { t } = useTranslation("wallet")
  const { account } = useAccount()
  const { featureFlags, isReady } = useRpcProvider()

  if (isReady && !featureFlags.looperEnabled) {
    return <Navigate to={LINKS.portfolio} replace />
  }

  if (!account) {
    return <PortfolioEmptyState title={t("looper.title")} />
  }

  return (
    <ReserveApyProvider>
      <LooperRewardsProvider>
        <PortfolioLooper key={account.address} />
      </LooperRewardsProvider>
    </ReserveApyProvider>
  )
}
