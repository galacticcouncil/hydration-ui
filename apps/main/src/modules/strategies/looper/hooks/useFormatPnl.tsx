import { useTranslation } from "react-i18next"

import {
  type PnlUnit,
  toShownAssetPnl,
  toShownPnl,
} from "@/modules/strategies/looper/utils/pnl"
import { type AssetPnl } from "@/modules/strategies/looper/utils/positions"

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

/** A result in an asset, by the amount's size rather than to the cent. */
export const useFormatAssetPnl = () => {
  const { t } = useTranslation("common")
  return (pnl: AssetPnl) => {
    const shown = toShownAssetPnl(pnl)
    return t("currency", {
      ...shown,
      prefix: `${pnl.isApprox ? t("approx.short") : ""}${shown.prefix}`,
      symbol: pnl.symbol,
    })
  }
}
