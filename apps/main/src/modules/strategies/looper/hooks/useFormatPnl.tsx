import { Tooltip } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import {
  type PnlUnit,
  toShownPnl,
  toShownPnlAmount,
} from "@/modules/strategies/looper/utils/pnl"
import { type PnlAmount } from "@/modules/strategies/looper/utils/positions"

/** "≈" marks PnL shown before the exit cost. */
export const useFormatPnl = () => {
  const { t } = useTranslation("common")
  return (value: number, unit: PnlUnit, isApprox = false) => {
    const shown = toShownPnl(value)
    return t(unit === "usd" ? "currency" : "percent", {
      ...shown,
      prefix: `${isApprox ? t("approx.short") : ""}${shown.prefix}`,
    })
  }
}

/** A row's PnL, or realized PnL, in its own unit, with an asset amount's USD value in a tooltip. */
export const useFormatRowPnl = () => {
  const { t } = useTranslation(["strategies", "common"])
  const formatPnl = useFormatPnl()
  return function formatRowPnl(pnl: PnlAmount & { isApprox?: boolean }) {
    if (pnl.unit === "usd")
      return pnl.usd === null ? null : formatPnl(pnl.usd, "usd", pnl.isApprox)
    // by the amount's size, not to the cent
    const shown = toShownPnlAmount(pnl)
    const amount = t("common:currency", {
      ...shown,
      prefix: `${pnl.isApprox ? t("common:approx.short") : ""}${shown.prefix}`,
      symbol: pnl.symbol,
    })
    if (pnl.usd === null) return amount
    return (
      <Tooltip size="small" text={formatPnl(pnl.usd, "usd")} asChild>
        <span>{amount}</span>
      </Tooltip>
    )
  }
}
