import {
  Separator,
  Stack,
  Text,
  ToggleGroup,
  ToggleGroupItem,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { LooperPnlChart } from "@/modules/strategies/looper/components/Positions/LooperPnlChart"
import {
  LooperPnlFigures,
  type LooperPnlView,
} from "@/modules/strategies/looper/components/Positions/LooperPnlFigures"
import { LooperPnlBreakdown } from "@/modules/strategies/looper/components/Shared/LooperPnlBreakdown"
import { LooperVsHoldingBreakdown } from "@/modules/strategies/looper/components/Shared/LooperVsHoldingBreakdown"
import {
  useFormatAssetPnl,
  useFormatPnl,
} from "@/modules/strategies/looper/hooks/useFormatPnl"
import {
  usePositionPnlHistory,
  usePositionPrincipalHistories,
} from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import {
  assetPnlColor,
  pnlColor,
  type PnlUnit,
} from "@/modules/strategies/looper/utils/pnl"
import {
  type CostUnit,
  getPnlFigures,
  getVsHoldingFigures,
  toCost,
  toCostSteps,
  toPnlChartSeries,
  toVsHoldingChartSeries,
} from "@/modules/strategies/looper/utils/pnlHistory"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

export type LooperPnlHistoryProps = {
  row: LooperPositionRow
  // "usd" is the amount: in the debt asset when that series is shown
  unit: PnlUnit
  isReady?: boolean
  isSectioned?: boolean
}

export const LooperPnlHistory: React.FC<LooperPnlHistoryProps> = ({
  row,
  unit,
  isReady = true,
  isSectioned = false,
}) => {
  const { position, collateral, debt, collateralPriceUsd, debtPriceUsd } = row
  const { t } = useTranslation(["strategies", "common"])
  const formatPnl = useFormatPnl()
  const formatAssetPnl = useFormatAssetPnl()
  const [chosenMode, setChosenMode] = useState<CostUnit>("debt")
  const hasVsHolding = row.vsHolding !== null || row.isVsHoldingLoading
  const mode = hasVsHolding ? chosenMode : "usd"
  // ms
  const [focusedTime, setFocusedTime] = useState<number | null>(null)
  const history = usePositionPnlHistory(position)

  const [principalHistory] = usePositionPrincipalHistories([position])
  const principalChanges = principalHistory?.data
  const costs = useMemo(
    () =>
      principalChanges &&
      toCostSteps(principalChanges, mode, {
        collateral: collateral.decimals,
        debt: debt.decimals,
      }),
    [principalChanges, mode, collateral.decimals, debt.decimals],
  )
  const isCostPending = !!principalHistory?.isPending

  const creation = history.data?.creationTimestamp
  const age = creation === undefined ? 0 : Date.now() - creation * 1000
  const { usdSeries, debtSeries } = useMemo(() => {
    if (!costs) return { usdSeries: [], debtSeries: [] }
    const input = {
      points: history.data?.points ?? [],
      changes: principalChanges,
      costs,
      decimals: collateral.decimals,
      now: Date.now(),
      live: {
        nav: position.nav,
        principal: position.principal,
        priceUsd: collateralPriceUsd,
        debtPriceUsd,
      },
    }
    return mode === "debt"
      ? { usdSeries: [], debtSeries: toVsHoldingChartSeries(input) }
      : { usdSeries: toPnlChartSeries(input), debtSeries: [] }
  }, [
    history.data,
    principalChanges,
    costs,
    mode,
    collateral.decimals,
    position.nav,
    position.principal,
    collateralPriceUsd,
    debtPriceUsd,
  ])

  const series = useMemo(
    () => [
      ...usdSeries.map((point) => ({ ...point, value: point[unit] })),
      ...debtSeries.map((point) => ({
        ...point,
        value: unit === "usd" ? point.amount : point.percent,
      })),
    ],
    [usdSeries, debtSeries, unit],
  )

  const isLoading = history.isPending || isCostPending
  const isError = history.isError || (!isCostPending && !principalChanges)

  const otherUnit = unit === "usd" ? "percent" : "usd"
  const principal = Number(formatUnits(position.principal, collateral.decimals))
  const cost = costs ? toCost(costs.at(-1), collateral.decimals) : null

  const getUsdView = (): LooperPnlView => {
    const { isPast, pnl, netValue, costBasis } = getPnlFigures({
      row,
      principal,
      costUsd: cost,
      focused: usdSeries.find(({ time }) => time === focusedTime),
    })
    return {
      label: t("looper.positions.pnl"),
      result: pnl && {
        value: pnl[unit],
        color: pnlColor(pnl[unit]),
        format: (value: number) => formatPnl(value, unit, pnl.isApprox),
        bottom: formatPnl(pnl[otherUnit], otherUnit, pnl.isApprox),
        breakdown: !isPast && <LooperPnlBreakdown row={row} pnl={pnl} />,
      },
      netValue: netValue && { ...netValue, value: netValue.usd },
      costBasis: costBasis && { ...costBasis, value: costBasis.usd },
      format: (value: number) => t("common:currency", { value }),
    }
  }

  const getDebtView = (): LooperPnlView => {
    const figures = getVsHoldingFigures({
      row,
      principal,
      cost,
      focused: debtSeries.find(({ time }) => time === focusedTime),
    })
    const { isPast, vsHolding, netValue, costBasis } = figures
    const formatIn = (unit: PnlUnit, value: number) =>
      vsHolding && unit === "usd"
        ? formatAssetPnl({
            ...vsHolding,
            amount: value,
            usd: value * debtPriceUsd,
          })
        : formatPnl(value, "percent", vsHolding?.isApprox)
    return {
      label: t("looper.positions.vsHolding", { symbol: debt.symbol }),
      result: vsHolding && {
        value: unit === "usd" ? vsHolding.amount : vsHolding.percent,
        color:
          unit === "usd"
            ? assetPnlColor(vsHolding)
            : pnlColor(vsHolding.percent),
        format: (value: number) => formatIn(unit, value),
        bottom: formatIn(
          otherUnit,
          otherUnit === "usd" ? vsHolding.amount : vsHolding.percent,
        ),
        breakdown: !isPast && (
          <LooperVsHoldingBreakdown
            figures={figures}
            vsHolding={vsHolding}
            debtPriceUsd={debtPriceUsd}
          />
        ),
      },
      netValue,
      costBasis,
      format: (value: number) =>
        t("common:currency", { value, symbol: debt.symbol }),
    }
  }

  const view = mode === "debt" ? getDebtView() : getUsdView()

  return (
    <Stack gap={isSectioned ? 0 : "xl"}>
      <LooperPnlFigures
        view={view}
        mode={mode}
        collateralSymbol={collateral.symbol}
        isCostLoading={isCostPending}
        isSectioned={isSectioned}
      />
      {isSectioned && <Separator />}
      <LooperPnlChart
        series={series}
        age={age}
        collateral={collateral}
        ariaLabel={
          mode === "debt"
            ? t("looper.pnlHistory.chartLabelVsHolding", {
                symbol: debt.symbol,
              })
            : t("looper.pnlHistory.chartLabel")
        }
        isLoading={isLoading || !isReady}
        isSectioned={isSectioned}
        isError={isError}
        isEmpty={!series.length || (history.data?.points.length ?? 0) < 2}
        emptyMessage={t("looper.pnlHistory.empty")}
        onFocusTime={setFocusedTime}
      >
        {hasVsHolding && (
          <ToggleGroup
            type="single"
            size="small"
            aria-label={t("looper.pnlHistory.series.label")}
            value={mode}
            onValueChange={(value) => value && setChosenMode(value)}
          >
            <ToggleGroupItem value="usd">
              {t("looper.pnlHistory.series.usd")}
            </ToggleGroupItem>
            <ToggleGroupItem value="debt">
              {t("looper.pnlHistory.series.debt", { symbol: debt.symbol })}
            </ToggleGroupItem>
          </ToggleGroup>
        )}
      </LooperPnlChart>
      <Text fs="p6" color={getToken("text.low")} p={isSectioned ? "l" : 0}>
        {mode === "debt"
          ? t("looper.pnlHistory.definitionVsHolding", { symbol: debt.symbol })
          : t("looper.pnlHistory.definition")}
      </Text>
    </Stack>
  )
}
