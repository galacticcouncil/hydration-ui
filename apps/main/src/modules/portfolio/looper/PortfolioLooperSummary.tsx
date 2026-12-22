import { Flex, ValueStats } from "@galacticcouncil/ui/components"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { LooperTotalPnl } from "@/modules/strategies/looper/components/Shared/LooperTotalPnl"
import { type TotalPnl } from "@/modules/strategies/looper/utils/totalPnl"

type PortfolioLooperSummaryProps = {
  // null when a position couldn't be read
  readonly netValueUsd: number | null
  readonly totalPnl: TotalPnl
}

export const PortfolioLooperSummary: FC<PortfolioLooperSummaryProps> = ({
  netValueUsd,
  totalPnl,
}) => {
  const { t } = useTranslation(["strategies", "common"])

  return (
    <Flex gap="xxl" px="primary" py="m">
      <ValueStats
        wrap
        size="small"
        label={t("looper.positions.netValue")}
        value={
          netValueUsd === null
            ? t("common:notAvailable")
            : t("common:currency", { value: netValueUsd })
        }
      />
      <LooperTotalPnl total={totalPnl} />
    </Flex>
  )
}
