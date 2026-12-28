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
  const received = Number(formatUnits(position.debtAssetBalance, debt.decimals))
  const amount = getStallTopUp({
    debtAmount,
    healthFactor,
    minIntentDebt: Number(formatUnits(position.minIntentDebt, debt.decimals)),
    minIntentAToken: Number(
      formatUnits(position.minIntentAToken, collateral.decimals),
    ),
    collateralPriceUsd: row.collateralPriceUsd,
    debtPriceUsd: row.debtPriceUsd,
    received,
  })
  const { symbol } = debt
  const isReceived = amount === 0
  const remainingDebt = debtAmount - received

  return (
    <LooperTopUpAlert
      variant={isReceived ? "success" : "warning"}
      title={
        isReceived
          ? t("looper.stalledDebt.receivedTitle", { amount: received, symbol })
          : t(
              closing
                ? "looper.stalledDebt.title"
                : "looper.stalledDebt.withdrawTitle",
              { amount, symbol },
            )
      }
      asset={debt}
      steps={
        isReceived
          ? t("looper.stalledDebt.receivedSteps")
          : t("looper.stalledDebt.steps", { symbol })
      }
      address={isReceived ? undefined : position.address}
      notes={[
        closing &&
          !isReceived &&
          amount < remainingDebt &&
          t("looper.stalledDebt.closeAtOnce", {
            amount: remainingDebt,
            symbol,
          }),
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
