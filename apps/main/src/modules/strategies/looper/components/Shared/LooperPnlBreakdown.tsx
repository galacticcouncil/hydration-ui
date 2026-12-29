import { Icon } from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { ArrowLeftRight } from "lucide-react"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { PnlBreakdownList } from "@/modules/strategies/looper/components/Shared/PnlBreakdownList"
import {
  useFormatAssetPnl,
  useFormatPnl,
} from "@/modules/strategies/looper/hooks/useFormatPnl"
import { usePositionPrincipalChanges } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import { assetPnlColor, pnlColor } from "@/modules/strategies/looper/utils/pnl"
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
  hideDefinition?: boolean
}

export const LooperPnlBreakdown: React.FC<LooperPnlBreakdownProps> = ({
  row,
  pnl,
  hideDefinition = false,
}) => {
  const { t } = useTranslation("strategies")
  const formatPnl = useFormatPnl()
  const formatAssetPnl = useFormatAssetPnl()
  // mid-swap, prices and interest can't be told from what the swaps cost
  const isActive = row.status === "active"
  const changes = usePositionPrincipalChanges(row.position, isActive)
  const { collateral, debt, vsHolding } = row

  const labelOf = (part: PnlPart, isGain: boolean) => {
    switch (part) {
      case "collateralPrice":
        return row.kind === "yield"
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
      case "liquidation":
        return t("looper.pnlBreakdown.liquidation")
      case "repayment":
        return t("looper.pnlBreakdown.repayment")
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
        return (
          <AssetLogo
            id={collateral.logoId}
            size="extra-small"
            hideChain
            collapsed
          />
        )
      case "debtPrice":
      case "borrowInterest":
        return (
          <AssetLogo id={debt.logoId} size="extra-small" hideChain collapsed />
        )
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
      rows={rows.map(({ part, usd }) => ({
        key: part,
        icon: iconOf(part),
        label: labelOf(part, usd > 0),
        value: formatPnl(usd, "usd"),
        color: pnlColor(usd),
      }))}
      isLoading={changes.isLoading}
      totalLabel={t("looper.positions.pnl")}
      total={pnl}
      belowTotal={
        vsHolding
          ? {
              key: "vsHolding",
              label: t("looper.positions.vsHolding", { symbol: debt.symbol }),
              value: formatAssetPnl(vsHolding),
              color: assetPnlColor(vsHolding),
            }
          : undefined
      }
      notes={[
        ...(hideDefinition ? [] : [t("looper.positions.pnlTooltip")]),
        ...(pnl.isApprox ? [t("looper.positions.pnlApproxTooltip")] : []),
        ...(isActive ? [] : [t("looper.pnlBreakdown.inactive")]),
      ]}
    />
  )
}
