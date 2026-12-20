import { ValueStats, ValueStatsValue } from "@galacticcouncil/ui/components"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { SPortfolioOverviewStat } from "@/modules/portfolio/overview/PortfolioOverview.styled"
import { PortfolioStats } from "@/modules/portfolio/overview/PortfolioStats"
import { LooperRewardsClaim } from "@/modules/strategies/looper/components/Rewards/LooperRewardsClaim"
import { LooperHealthFactor } from "@/modules/strategies/looper/components/Shared/LooperHealthFactor"
import { useLooperRewards } from "@/modules/strategies/looper/hooks/useLooperRewards"
import { type LooperPositionsSummaryFigures } from "@/modules/strategies/looper/utils/positions"

type PortfolioLooperSummaryProps = {
  readonly summary: LooperPositionsSummaryFigures
}

export const PortfolioLooperSummary: FC<PortfolioLooperSummaryProps> = ({
  summary: { netValueUsd, exposureUsd, lowestHealthFactor },
}) => {
  const { t } = useTranslation(["wallet", "strategies", "common"])
  const { positions: rewarded, earning, prime } = useLooperRewards()
  const hasRewards = rewarded.length > 0 || (!!prime && earning.length > 0)

  return (
    <PortfolioStats count={hasRewards ? 4 : 3}>
      <SPortfolioOverviewStat>
        <ValueStats
          wrap
          size="small"
          label={t("strategies:looper.positions.netValue")}
          value={t("common:currency", { value: netValueUsd })}
        />
      </SPortfolioOverviewStat>
      <SPortfolioOverviewStat>
        <ValueStats
          wrap
          size="small"
          label={t("strategies:looper.positions.exposure")}
          value={t("common:currency", { value: exposureUsd })}
        />
      </SPortfolioOverviewStat>
      <SPortfolioOverviewStat>
        <ValueStats
          wrap
          size="small"
          label={t("looper.lowestHealthFactor")}
          customValue={
            <ValueStatsValue size="small">
              {lowestHealthFactor === null ? (
                t("common:notAvailable")
              ) : (
                <LooperHealthFactor value={lowestHealthFactor} />
              )}
            </ValueStatsValue>
          }
        />
      </SPortfolioOverviewStat>
      {hasRewards && (
        <SPortfolioOverviewStat>
          <LooperRewardsClaim variant="stat" />
        </SPortfolioOverviewStat>
      )}
    </PortfolioStats>
  )
}
