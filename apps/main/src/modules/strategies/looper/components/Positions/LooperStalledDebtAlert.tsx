import { Alert, Flex, Stack, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { AddressTag } from "@/components/AddressTag"
import { AssetLogo } from "@/components/AssetLogo"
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
    <Alert
      variant="warning"
      title={t(
        closing
          ? "looper.stalledDebt.title"
          : "looper.stalledDebt.withdrawTitle",
        { amount, symbol },
      )}
      description={
        <Stack gap="base">
          <Flex align="center" gap="s">
            <AssetLogo id={debt.logoId} size="small" />
            <Text fs="p4" fw={500} lh={1.3} color={getToken("text.high")}>
              {debt.name}
            </Text>
          </Flex>
          <Text fs="p4" fw={500} lh={1.3} color={getToken("text.high")}>
            {t("looper.stalledDebt.steps", { symbol })}
          </Text>
          <AddressTag
            label={t("looper.stalledDebt.address")}
            address={position.address}
            fs="p4"
          />
          {closing && amount < debtAmount && (
            <Text fs="p4" fw={500} lh={1.3} color={getToken("text.high")}>
              {t("looper.stalledDebt.closeAtOnce", {
                amount: debtAmount,
                symbol,
              })}
            </Text>
          )}
          <Text fs="p4" fw={500} lh={1.3} color={getToken("text.high")}>
            {t(
              closing
                ? "looper.stalledDebt.leftover"
                : "looper.stalledDebt.withdrawLeftover",
            )}
          </Text>
          {healthFactor < LOW_HEALTH_FACTOR && (
            <Text fs="p4" fw={500} lh={1.3} color={getToken("text.high")}>
              {t("looper.stalledDebt.liquidation")}
            </Text>
          )}
        </Stack>
      }
    />
  )
}
