import {
  Flex,
  Grid,
  Separator,
  Stack,
  Summary,
  SummaryRow,
  SummaryRowValue,
  Text,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { Fragment } from "react"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { HealthFactorNumber } from "@/modules/money-market/health-factor/HealthFactorNumber"
import { apyColor } from "@/modules/strategies/multiply/components/MultiplyStat"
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
          <Tooltip text={netApyBreakdown} side="left" asChild>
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

const NetApyBreakdown = ({
  leverage,
  collateral,
  debt,
  supplyApy,
  borrowApy,
  netApy,
}: {
  leverage: number
  collateral: Asset
  debt: Asset
  supplyApy: number
  borrowApy: number
  netApy: number
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const percent = (value: number) => t("common:percent", { value: value * 100 })
  const multiplier = (value: number) =>
    t("common:number", { value, maximumFractionDigits: 2 })
  const rows = [
    {
      asset: collateral,
      label: t("multiply.open.netApyTooltip.supply"),
      apy: supplyApy,
      multiplier: leverage,
      value: leverage * supplyApy,
    },
    {
      asset: debt,
      label: t("multiply.open.netApyTooltip.borrow"),
      apy: -borrowApy,
      multiplier: leverage - 1,
      value: -(leverage - 1) * borrowApy,
    },
  ]

  return (
    <Stack gap="s">
      <Grid
        columnTemplate="auto 1fr auto auto auto auto auto"
        gap="s"
        align="center"
        color={getToken("text.medium")}
        sx={{
          fontSize: "p6",
          fontVariantNumeric: "tabular-nums",
          textAlign: "end",
        }}
      >
        {rows.map((row) => (
          <Fragment key={row.asset.id}>
            <AssetLogo id={row.asset.logoId} size="small" />
            <Text fs="p6" color={getToken("text.high")} align="start">
              {row.label}
            </Text>
            <span>{percent(row.apy)}</span>
            <span>×</span>
            <span>{multiplier(row.multiplier)}</span>
            <span>=</span>
            <Text fs="p6" fw={600} color={apyColor(row.value)}>
              {percent(row.value)}
            </Text>
          </Fragment>
        ))}
      </Grid>
      <Separator />
      <Flex justify="space-between" gap="l">
        <Text fs="p6" fw={600}>
          {t("multiply.open.netApy")}
        </Text>
        <Text fs="p6" fw={600} color={apyColor(netApy)}>
          {percent(netApy)}
        </Text>
      </Flex>
      <Text fs="p6" color={getToken("text.medium")}>
        {t("multiply.open.netApyTooltip.description")}
      </Text>
    </Stack>
  )
}
