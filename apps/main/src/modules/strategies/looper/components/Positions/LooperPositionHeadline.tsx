import { Flex, Separator } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { LooperDetailStat } from "@/modules/strategies/looper/components/Shared/LooperDetailStat"
import { LooperPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperPnlBreakdown"
import { useFormatPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import { pnlColor } from "@/modules/strategies/looper/utils/pnl"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperPositionHeadlineProps = {
  row: LooperPositionRow
}

export const LooperPositionHeadline: React.FC<LooperPositionHeadlineProps> = ({
  row,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const formatPnl = useFormatPnl()
  const { pnl, nav, navUsd, collateral } = row

  return (
    <Flex gap="xxxl">
      <LooperDetailStat
        label={t("looper.positions.pnl")}
        value={
          pnl ? (
            <BreakdownValue
              color={pnlColor(pnl.usd)}
              breakdown={<LooperPnlBreakdown row={row} pnl={pnl} />}
            >
              {formatPnl(pnl.usd, "usd", pnl.isApprox)}
            </BreakdownValue>
          ) : (
            t("common:notAvailable")
          )
        }
        bottom={pnl && formatPnl(pnl.percent, "percent", pnl.isApprox)}
        isLoading={row.isPnlLoading}
      />
      <Separator orientation="vertical" />
      <LooperDetailStat
        label={t("looper.positions.netValue")}
        value={
          navUsd === null
            ? t("common:notAvailable")
            : t("common:currency", { value: navUsd })
        }
        bottom={t("common:currency", { value: nav, symbol: collateral.symbol })}
      />
    </Flex>
  )
}
