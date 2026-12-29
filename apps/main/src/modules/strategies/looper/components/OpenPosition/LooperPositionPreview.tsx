import {
  Separator,
  Summary,
  SummaryRow,
  type SummaryRowProps,
  SummaryRowValue,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { pxToRem } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { HealthFactorNumber } from "@/modules/money-market/health-factor/HealthFactorNumber"
import {
  type Asset,
  NetApyBreakdown,
} from "@/modules/strategies/looper/components/Shared/NetApyBreakdown"
import { PairRiskIndicator } from "@/modules/strategies/looper/components/Shared/PairRiskIndicator"
import { type PairRisk } from "@/modules/strategies/looper/hooks/usePairRiskLevels"
import { apyColor } from "@/modules/strategies/looper/utils/apy"
import { type projectLooperPosition } from "@/modules/strategies/looper/utils/projection"
import {
  getShownLeverage,
  getTradeSide,
} from "@/modules/strategies/looper/utils/trade"

type LooperPositionPreviewProps = {
  leverage: number
  collateral: Asset
  debt: Asset
  supplyApy: number
  borrowApy: number
  projection: ReturnType<typeof projectLooperPosition>
  risk: PairRisk | null
  eModeLabel: string | null
  isLoading?: boolean
  rows?: SummaryRowProps[]
}

export const LooperPositionPreview: React.FC<LooperPositionPreviewProps> = ({
  leverage,
  collateral,
  debt,
  supplyApy,
  borrowApy,
  projection,
  risk,
  eModeLabel,
  isLoading = false,
  rows = [],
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
      {rows.map((row, i) => (
        <SummaryRow key={i} {...row} />
      ))}
      <SummaryRow
        label={t("looper.open.netApy")}
        loading={isLoading}
        content={
          <Tooltip
            text={netApyBreakdown}
            side="left"
            maxWidth={pxToRem(288)}
            asChild
          >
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
        <SummaryRow label={t("looper.custom.eMode")} content={eModeLabel} />
      )}
      <SummaryRow
        label={t("looper.risk.column")}
        content={
          <PairRiskIndicator
            risk={isLoading ? null : risk}
            collateral={collateral.symbol}
            debt={debt.symbol}
            hf={projection.healthFactor}
            isShort={
              getTradeSide({
                collateralAssetId: collateral.id,
                debtAssetId: debt.id,
              }) === "short"
            }
            leverage={getShownLeverage(
              { collateralAssetId: collateral.id, debtAssetId: debt.id },
              leverage,
            )}
            withLabel
          />
        }
      />
    </Summary>
  )
}
