import {
  AnimatedValue,
  Grid,
  ValueStats,
  ValueStatsValue,
} from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { SFigureCells } from "@/modules/strategies/looper/components/Positions/LooperPnlFigures.styled"
import { BreakdownValue } from "@/modules/strategies/looper/components/Shared/BreakdownValue"
import { type pnlColor } from "@/modules/strategies/looper/utils/pnl"
import { type CostUnit } from "@/modules/strategies/looper/utils/pnlHistory"

const VALUE_ANIMATION_MS = 250

// `value` is in the cost unit, `amount` in the collateral
type Figure = { value: number; amount: number }

export type LooperPnlView = {
  label: string
  result: {
    value: number
    color: ReturnType<typeof pnlColor>
    format: (value: number) => string
    bottom: string
    breakdown?: React.ReactNode
  } | null
  netValue: Figure | null
  costBasis: Figure | null
  format: (value: number) => string
}

type LooperPnlFiguresProps = {
  view: LooperPnlView
  mode: CostUnit
  collateralSymbol: string
  isCostLoading: boolean
  isNetValueLoading?: boolean
  isSectioned?: boolean
}

export const LooperPnlFigures: React.FC<LooperPnlFiguresProps> = ({
  view,
  mode,
  collateralSymbol,
  isCostLoading,
  isNetValueLoading,
  isSectioned = false,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const { result } = view
  const figures = [
    {
      label: t("looper.positions.netValue"),
      figure: view.netValue,
      isLoading: isNetValueLoading,
    },
    {
      label: t("looper.pnlHistory.costBasis"),
      figure: view.costBasis,
      isLoading: isCostLoading,
    },
  ]

  const size = isSectioned ? "small" : "medium"
  const columns = mode === "debt" ? [2, 3] : 3
  const stats = (
    <>
      <ValueStats
        wrap
        size={size}
        label={view.label}
        isLoading={isCostLoading}
        value={t("common:notAvailable")}
        customValue={
          result && (
            <ValueStatsValue size={size} sx={{ color: result.color }}>
              <BreakdownValue font="primary" breakdown={result.breakdown}>
                <AnimatedValue
                  key={mode}
                  value={result.value}
                  format={result.format}
                  duration={VALUE_ANIMATION_MS}
                />
              </BreakdownValue>
            </ValueStatsValue>
          )
        }
        bottomLabel={result?.bottom}
      />
      {figures.map(({ label, figure, isLoading }) => (
        <ValueStats
          key={label}
          wrap
          size={size}
          label={label}
          isLoading={isLoading}
          value={t("common:notAvailable")}
          customValue={
            figure && (
              <ValueStatsValue size={size}>
                <AnimatedValue
                  key={mode}
                  value={Math.abs(figure.value)}
                  format={view.format}
                  duration={VALUE_ANIMATION_MS}
                />
              </ValueStatsValue>
            )
          }
          bottomLabel={
            figure
              ? t("common:currency", {
                  value: Math.abs(figure.amount),
                  symbol: collateralSymbol,
                })
              : undefined
          }
        />
      ))}
    </>
  )

  if (isSectioned) {
    return (
      <SFigureCells>
        <Grid columns={columns}>{stats}</Grid>
      </SFigureCells>
    )
  }

  return (
    <Grid columns={columns} columnGap="m" rowGap="l">
      {stats}
    </Grid>
  )
}
