import { getAssetIdFromAddress, PRIME_ASSET_ID } from "@galacticcouncil/utils"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import { useActivityLink } from "@/modules/strategies/looper/hooks/useActivityLink"
import { type PositionActivityRow } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import { type ClosedLooperPositionRow } from "@/modules/strategies/looper/utils/positions"
import { stallKey } from "@/modules/strategies/looper/utils/status"
import { getShownLeverage } from "@/modules/strategies/looper/utils/trade"
import { useAssets } from "@/providers/assetsProvider"

type Token = { symbol: string; decimals: number }

export type ActivityPosition = Pick<
  ClosedLooperPositionRow,
  "collateral" | "debt"
> & {
  position: Pick<ClosedLooperPositionRow["position"], "address" | "pair">
}

export const useActivityDescription = (
  activity: PositionActivityRow,
  { position, collateral, debt }: ActivityPosition,
) => {
  const { t } = useTranslation(["strategies", "common"])
  const { getAssetWithFallback } = useAssets()
  const { amount, usd } = activity
  const link = useActivityLink(position.address, activity)

  const formatAmount = (value: bigint, { symbol, decimals }: Token) =>
    t("common:currency", {
      value: Number(formatUnits(value, decimals)),
      symbol,
    })

  const getDetail = () => {
    switch (activity.type) {
      case "Opened":
      case "Added":
      case "Re-opened":
        if (activity.building) return t("looper.action.building")
        return activity.leverage === undefined
          ? null
          : t("looper.activity.leverageBuilt", {
              value: getShownLeverage(
                position.pair,
                Number(formatUnits(activity.leverage, WAD_DECIMALS)),
              ),
            })
      case "Withdrawn":
        if (activity.paid === undefined) return t("looper.action.withdrawing")
        return activity.paid === activity.requested
          ? null
          : t("looper.activity.withdrawal", {
              requested: formatAmount(activity.requested, collateral),
              paid: formatAmount(activity.paid, collateral),
            })
      case "Closed": {
        if (activity.pending) return t("looper.action.closing")
        if (!activity.payout) return null
        const { payout } = activity
        const others = [
          { amount: payout.debt, token: debt },
          ...payout.refunds.map(({ token, amount }) => ({
            amount,
            token: getAssetWithFallback(getAssetIdFromAddress(token)),
          })),
        ].filter(({ amount }) => amount > 0n)
        if (!others.length) return null
        return t("looper.activity.payout", {
          amounts: others
            .map(({ amount, token }) => formatAmount(amount, token))
            .join(" + "),
        })
      }
      case "Paused":
        return t(`looper.stall.${stallKey(activity.reason)}`)
      case "Liquidated":
        return t("looper.activity.liquidation", {
          amount: formatAmount(activity.repaid, debt),
        })
      case "Cancelled":
      case "Resumed":
      case "PrimeClaimed":
        return null
    }
  }

  const isPrimeClaim = activity.type === "PrimeClaimed"
  const token = isPrimeClaim ? getAssetWithFallback(PRIME_ASSET_ID) : collateral

  return {
    amount: amount === null ? null : formatAmount(amount, token),
    usd: usd === null ? null : t("common:currency", { value: usd }),
    logoId: isPrimeClaim ? PRIME_ASSET_ID : collateral.logoId,
    detail: getDetail(),
    link,
  }
}
