import { useTranslation } from "react-i18next"

import { LINKS } from "@/config/navigation"
import { StrategyBadgeType } from "@/modules/strategies/components/StrategyBadge"
import { StrategyCard } from "@/modules/strategies/components/StrategyCard/StrategyCard"
import { useHodlar } from "@/modules/strategies/hodlar/hooks/useHodlar"
import { scaleHuman } from "@/utils/formatting"

import { HodlarLogo } from "./HodlarLogo"

export const HodlarStrategyCard = () => {
  const { t } = useTranslation(["strategies", "common"])
  const { data, isLoading, isError } = useHodlar()
  return (
    <StrategyCard
      logo={<HodlarLogo size={56} />}
      title={t("common:navigation.strategiesHodlar.title")}
      description={
        isError
          ? t("hodlar.unavailable")
          : data && data.paused & 1
            ? t("hodlar.depositsPaused")
            : t("cards.hodlar.description")
      }
      badges={[StrategyBadgeType.FixedYield, StrategyBadgeType.Lark]}
      stats={[
        {
          label: t("hodlar.apr"),
          valueTone: "yield",
          value:
            data && !isError
              ? t("common:percent", { value: Number(data.apr) / 100 })
              : "—",
          isLoading,
        },
        {
          label: t("hodlar.available"),
          value:
            data && !isError
              ? t("common:currency.compact", {
                  value: scaleHuman(data.available, 18),
                })
              : "—",
          isLoading,
        },
      ]}
      link={LINKS.strategiesHodlar}
    />
  )
}
