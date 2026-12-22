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

/** A row's PnL, or realized PnL, in its own unit. */
export const useFormatRowPnl = () => {
  const { t } = useTranslation("common")
  const formatPnl = useFormatPnl()
  return (pnl: PnlAmount & { isApprox?: boolean }) => {
    if (pnl.unit === "usd")
      return pnl.usd === null ? null : formatPnl(pnl.usd, "usd", pnl.isApprox)
    // by the amount's size, not to the cent
    const shown = toShownPnlAmount(pnl)
    return t("currency", {
      ...shown,
      prefix: `${pnl.isApprox ? t("approx.short") : ""}${shown.prefix}`,
      symbol: pnl.symbol,
    })
  }
}
