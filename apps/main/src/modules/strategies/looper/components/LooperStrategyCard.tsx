import { useTranslation } from "react-i18next"

import { StrategyBadgeType } from "@/modules/strategies/components/StrategyBadge/StrategyBadge"
import { StrategyCard } from "@/modules/strategies/components/StrategyCard/StrategyCard"
import { LooperLogo } from "@/modules/strategies/looper/components/LooperLogo"
import { useLooperTvl } from "@/modules/strategies/looper/hooks/useLooperTvl"

export const LooperStrategyCard: React.FC = () => {
  const { t } = useTranslation(["looper", "strategies", "common"])
  const { tvl, isLoading } = useLooperTvl()

  return (
    <StrategyCard
      logo={<LooperLogo size="extra-large" />}
      title={t("name")}
      stats={[
        {
          label: t("strategies:bil.strategy.tvl"),
          value:
            tvl !== null
              ? t("common:currency.compact", { value: tvl })
              : t("common:notAvailable"),
          isLoading,
        },
      ]}
      badges={[StrategyBadgeType.Leverage]}
      description={t("subtitle")}
      link="/strategies/looper"
    />
  )
}
