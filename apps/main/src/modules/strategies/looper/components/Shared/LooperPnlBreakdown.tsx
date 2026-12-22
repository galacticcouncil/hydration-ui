import { Icon } from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { ArrowLeftRight } from "lucide-react"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { PnlBreakdownList } from "@/modules/strategies/looper/components/Shared/PnlBreakdownList"
import { useFormatRowPnl } from "@/modules/strategies/looper/hooks/useFormatPnl"
import { usePositionPrincipalChanges } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import {
  pnlAmountColor,
  toShownPnlAmount,
} from "@/modules/strategies/looper/utils/pnl"
import {
  getPnlBreakdown,
  type PnlPart,
} from "@/modules/strategies/looper/utils/pnlBreakdown"
import {
  type LooperPnl,
  type LooperPositionRow,
} from "@/modules/strategies/looper/utils/positions"

type LooperPnlBreakdownProps = {
  row: LooperPositionRow
  pnl: LooperPnl
}

/** Reads the position's history once mounted, so when its tooltip first opens. */
export const LooperPnlBreakdown: React.FC<LooperPnlBreakdownProps> = ({
  row,
  pnl,
}) => {
  const { t } = useTranslation("strategies")
  const formatRowPnl = useFormatRowPnl()
  // mid-swap, prices and interest can't be told from what the swaps cost
  const isActive = row.status === "active"
  const changes = usePositionPrincipalChanges(row.position, isActive)
  const { collateral, debt } = row

  const labelOf = (part: PnlPart, isGain: boolean) => {
    switch (part) {
      case "collateralPrice":
        return row.costUnit === "debt"
          ? t("looper.pnlBreakdown.yield", { symbol: collateral.symbol })
          : t("looper.pnlBreakdown.price", { symbol: collateral.symbol })
      case "debtPrice":
        return t("looper.pnlBreakdown.price", { symbol: debt.symbol })
      case "supplyInterest":
        return t("looper.pnlBreakdown.supplyInterest")
      case "borrowInterest":
        return t("looper.pnlBreakdown.borrowInterest")
      case "entry":
        return isGain ? t("looper.open.entryGain") : t("looper.open.entryCost")
      case "withdrawal":
        return isGain
          ? t("looper.pnlBreakdown.withdrawalGain")
          : t("looper.pnlBreakdown.withdrawalCost")
      case "exit":
        return isGain
          ? t("looper.withdraw.exitGain")
          : t("looper.withdraw.exitCost")
    }
  }
  const iconOf = (part: PnlPart) => {
    switch (part) {
      case "collateralPrice":
      case "supplyInterest":
        return <AssetLogo id={collateral.logoId} size="extra-small" collapsed />
      case "debtPrice":
      case "borrowInterest":
        return <AssetLogo id={debt.logoId} size="extra-small" collapsed />
      default:
        return (
          <Icon
            component={ArrowLeftRight}
            size={pxToRem(12)}
            color={getToken("text.medium")}
          />
        )
    }
  }

  const rows =
    isActive && changes.data ? getPnlBreakdown(row, changes.data) : []

  return (
    <PnlBreakdownList
      rows={rows.map(({ part, amount }) => ({
        key: part,
        icon: iconOf(part),
        label: labelOf(part, toShownPnlAmount(amount).value > 0),
        value: formatRowPnl(amount),
        color: pnlAmountColor(amount),
      }))}
      isLoading={changes.isLoading}
      totalLabel={t("looper.positions.pnl")}
      total={pnl}
      notes={[
        t("looper.positions.pnlTooltip"),
        ...(pnl.isApprox ? [t("looper.positions.pnlApproxTooltip")] : []),
        ...(isActive ? [] : [t("looper.pnlBreakdown.inactive")]),
      ]}
    />
  )
}
