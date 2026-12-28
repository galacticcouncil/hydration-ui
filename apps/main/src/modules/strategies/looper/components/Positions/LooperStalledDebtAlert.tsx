import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { LooperTopUpAlert } from "@/modules/strategies/looper/components/Positions/LooperTopUpAlert"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"
import { getStallTopUp } from "@/modules/strategies/looper/utils/stalledDebt"

const LOW_HEALTH_FACTOR = 1.1

type LooperStalledDebtAlertProps = {
  row: LooperPositionRow
}

export const LooperStalledDebtAlert: React.FC<LooperStalledDebtAlertProps> = ({
  row,
}) => {
  const { t } = useTranslation("strategies")
  const { position, collateral, debt, debtAmount, healthFactor } = row
  const { closing } = position
  const amount = getStallTopUp({
    debtAmount,
    healthFactor,
    minIntentDebt: Number(formatUnits(position.minIntentDebt, debt.decimals)),
    minIntentAToken: Number(
      formatUnits(position.minIntentAToken, collateral.decimals),
    ),
    collateralPriceUsd: row.collateralPriceUsd,
    debtPriceUsd: row.debtPriceUsd,
  })
  const { symbol } = debt

  return (
    <LooperTopUpAlert
      title={t(
        closing
          ? "looper.stalledDebt.title"
          : "looper.stalledDebt.withdrawTitle",
        { amount, symbol },
      )}
      asset={debt}
      steps={t("looper.stalledDebt.steps", { symbol })}
      address={position.address}
      notes={[
        closing &&
          amount < debtAmount &&
          t("looper.stalledDebt.closeAtOnce", { amount: debtAmount, symbol }),
        t(
          closing
            ? "looper.stalledDebt.leftover"
            : "looper.stalledDebt.withdrawLeftover",
        ),
        healthFactor < LOW_HEALTH_FACTOR && t("looper.stalledDebt.liquidation"),
      ]}
    />
  )
}
