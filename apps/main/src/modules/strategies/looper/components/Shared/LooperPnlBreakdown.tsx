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
  const { t } = useTranslation("looper")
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
          ? t("pnlBreakdown.yield", { symbol: collateral.symbol })
          : t("pnlBreakdown.price", { symbol: collateral.symbol })
      case "debtPrice":
        return t("pnlBreakdown.price", { symbol: debt.symbol })
      case "supplyInterest":
        return t("pnlBreakdown.supplyInterest")
      case "borrowInterest":
        return t("pnlBreakdown.borrowInterest")
      case "entry":
        return isGain ? t("open.entryGain") : t("open.entryCost")
      case "withdrawal":
        return isGain
          ? t("pnlBreakdown.withdrawalGain")
          : t("pnlBreakdown.withdrawalCost")
      case "liquidation":
        return t("pnlBreakdown.liquidation")
      case "repayment":
        return t("pnlBreakdown.repayment")
      case "exit":
        return isGain ? t("withdraw.exitGain") : t("withdraw.exitCost")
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
      totalLabel={t("positions.pnl")}
      total={pnl}
      belowTotal={
        vsHolding
          ? {
              key: "vsHolding",
              label: t("positions.vsHolding", { symbol: debt.symbol }),
              value: formatAssetPnl(vsHolding),
              color: assetPnlColor(vsHolding),
            }
          : undefined
      }
      notes={[
        ...(hideDefinition ? [] : [t("positions.pnlTooltip")]),
        ...(pnl.isApprox ? [t("positions.pnlApproxTooltip")] : []),
        ...(isActive ? [] : [t("pnlBreakdown.inactive")]),
      ]}
    />
  )
}
