import {
  Separator,
  Summary,
  SummaryRow,
  SummaryRowValue,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { HealthFactorNumber } from "@/modules/money-market/health-factor/HealthFactorNumber"
import { apyColor } from "@/modules/strategies/multiply/components/MultiplyStat"
import { NetApyBreakdown } from "@/modules/strategies/multiply/components/NetApyBreakdown"
import { PairRiskIndicator } from "@/modules/strategies/multiply/components/PairRiskIndicator"
import { type PairRisk } from "@/modules/strategies/multiply/hooks/usePairRiskLevels"
import { type projectMultiplyPosition } from "@/modules/strategies/multiply/utils/projection"

export type Asset = { id: string; symbol: string; logoId: string }

type MultiplyPositionPreviewProps = {
  leverage: number
  collateral: Asset
  debt: Asset
  supplyApy: number
  borrowApy: number
  projection: ReturnType<typeof projectMultiplyPosition>
  risk: PairRisk | null
  eModeLabel: string | null
  isLoading?: boolean
}

export const MultiplyPositionPreview: React.FC<
  MultiplyPositionPreviewProps
> = ({
  leverage,
  collateral,
  debt,
  supplyApy,
  borrowApy,
  projection,
  risk,
  eModeLabel,
  isLoading = false,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const netApyBreakdown = (
    <NetApyBreakdown
      leverage={leverage}
      collateral={collateral}
      debt={debt}
      supplyApy={supplyApy}
      borrowApy={borrowApy}
      netApy={projection.netApy}
    />
  )

  return (
    <Summary
      rowHeight="tight"
      withTrailingSeparator
      separator={<Separator mx="-primary" />}
    >
      <SummaryRow
        label={t("multiply.open.netApy")}
        loading={isLoading}
        content={
          <Tooltip text={netApyBreakdown} side="left" maxWidth="18rem" asChild>
            <SummaryRowValue
              color={apyColor(projection.netApy)}
              sx={{ cursor: "help" }}
            >
              {t("common:percent", { value: projection.netApy * 100 })}
            </SummaryRowValue>
          </Tooltip>
        }
      />
      <SummaryRow
        label={t("common:healthFactor")}
        loading={isLoading}
        content={
          <SummaryRowValue>
            <HealthFactorNumber value={projection.healthFactor.toString()} />
          </SummaryRowValue>
        }
      />
      {eModeLabel && (
        <SummaryRow label={t("multiply.custom.eMode")} content={eModeLabel} />
      )}
      {/* risk is null until its price history loads */}
      <SummaryRow
        label={t("multiply.risk.column")}
        content={
          <PairRiskIndicator
            risk={isLoading ? null : risk}
            collateral={collateral.symbol}
            debt={debt.symbol}
            hf={projection.healthFactor}
            leverage={leverage}
            withLabel
          />
        }
      />
    </Summary>
  )
}
