import { useTranslation } from "react-i18next"

import { ReserveApyProvider } from "@/modules/money-market/apy/ReserveApyProvider"
import { StrategyBadgeType } from "@/modules/strategies/components/StrategyBadge/StrategyBadge"
import { StrategyCard } from "@/modules/strategies/components/StrategyCard/StrategyCard"
import { LooperLogo } from "@/modules/strategies/looper/components/LooperLogo"
import { best } from "@/modules/strategies/looper/components/LooperStrategyCard.utils"
import { useLooperPairsMetrics } from "@/modules/strategies/looper/hooks/useLooperPairMetrics"

const LooperStrategyCardContent: React.FC = () => {
  const { t } = useTranslation(["strategies", "common"])
  const pairs = useLooperPairsMetrics(undefined, { withRisk: false })

  const isLoading = pairs.some((p) => p.isLoading)
  const maxApy = best(pairs.map((p) => p.data?.maxNetApy))
  const maxLeverage = best(pairs.map((p) => p.data?.maxLeverage))

  return (
    <StrategyCard
      logo={<LooperLogo size="extra-large" />}
      title={t("looper.name")}
      stats={[
        {
          label: t("cards.looper.upToApy"),
          value:
            maxApy !== null
              ? t("common:percent", { value: maxApy * 100 })
              : t("common:notAvailable"),
          isLoading: maxApy === null && isLoading,
        },
        {
          label: t("cards.looper.upToLeverage"),
          value:
            maxLeverage !== null
              ? t("cards.looper.leverage", { value: maxLeverage })
              : t("common:notAvailable"),
          isLoading: maxLeverage === null && isLoading,
        },
      ]}
      badges={[StrategyBadgeType.Leverage]}
      description={t("cards.looper.description")}
      link="/strategies/looper"
    />
  )
}

export const LooperStrategyCard: React.FC = () => (
  <ReserveApyProvider>
    <LooperStrategyCardContent />
  </ReserveApyProvider>
)
