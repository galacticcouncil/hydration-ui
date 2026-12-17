import { Alert, Stack } from "@galacticcouncil/ui/components"
import { Navigate } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { TwoColumnGrid } from "@/modules/layout/components/TwoColumnGrid/TwoColumnGrid"
import { StrategyBadgeType } from "@/modules/strategies/components/StrategyBadge"
import { StrategyHeader } from "@/modules/strategies/components/StrategyHeader"
import { StrategyPageSkeleton } from "@/modules/strategies/components/StrategyPageSkeleton"
import { HodlarAction } from "@/modules/strategies/hodlar/components/HodlarAction"
import { HodlarDetails } from "@/modules/strategies/hodlar/components/HodlarDetails"
import { HodlarLogo } from "@/modules/strategies/hodlar/components/HodlarLogo"
import { HodlarWithdrawals } from "@/modules/strategies/hodlar/components/HodlarWithdrawals"
import { useHodlar } from "@/modules/strategies/hodlar/hooks/useHodlar"
import { useRpcProvider } from "@/providers/rpcProvider"

export const HodlarPage = () => {
  const { t } = useTranslation(["strategies", "common"])
  const { isReady, featureFlags } = useRpcProvider()
  const { data, isError } = useHodlar()
  if (!isReady) return <StrategyPageSkeleton />
  if (!featureFlags.hodlarEnabled) return <Navigate to="/strategies" />
  if (isError)
    return <Alert variant="warning" description={t("hodlar.unavailable")} />
  if (!data) return <StrategyPageSkeleton />
  return (
    <Stack gap="xxl">
      <StrategyHeader
        logo={<HodlarLogo size={40} />}
        title={t("common:navigation.strategiesHodlar.title")}
        subtitle={t("hodlar.testnet")}
        badges={[StrategyBadgeType.FixedYield, StrategyBadgeType.Lark]}
      />
      <TwoColumnGrid template="sidebar">
        <Stack gap="xl" minWidth={0} sx={{ order: [1, null, 0] }}>
          <HodlarDetails vault={data} />
        </Stack>
        <Stack gap="xl" minWidth={0}>
          <HodlarAction vault={data} />
          <HodlarWithdrawals vault={data} />
        </Stack>
      </TwoColumnGrid>
    </Stack>
  )
}
