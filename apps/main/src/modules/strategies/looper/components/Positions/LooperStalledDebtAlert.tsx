import { Alert, Flex, Stack, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { AddressTag } from "@/components/AddressTag"
import { AssetLogo } from "@/components/AssetLogo"
import { Stall } from "@/modules/strategies/looper/config/abi"
import { usePositionActivity } from "@/modules/strategies/looper/hooks/usePositionActivity"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

const LOW_HEALTH_FACTOR = 1.1

type LooperStalledDebtAlertProps = {
  row: LooperPositionRow
}

export const LooperStalledDebtAlert: React.FC<LooperStalledDebtAlertProps> = ({
  row,
}) => {
  const { t } = useTranslation("strategies")
  const { position, debt, debtAmount, healthFactor } = row
  const { closing } = position
  const { data: activity } = usePositionActivity(row, !closing)
  // anything newer than a stop means the activity hasn't caught up with this one
  const latest = activity?.find(({ type }) => type !== "PrimeClaimed")
  const withdrawNeeds =
    latest?.type === "Paused" && latest.reason === Stall.TailUnfunded
      ? Number(formatUnits(latest.remainder, debt.decimals))
      : 0
  const amount = closing ? debtAmount : withdrawNeeds
  const isAtRisk = healthFactor < LOW_HEALTH_FACTOR

  return (
    <Alert
      variant="warning"
      title={
        amount > 0
          ? t(
              closing
                ? "looper.stalledDebt.title"
                : "looper.stalledDebt.withdrawTitle",
              { amount, symbol: debt.symbol },
            )
          : t("looper.stall.tailUnfunded")
      }
      description={
        (amount > 0 || isAtRisk) && (
          <Stack gap="base">
            {amount > 0 && (
              <>
                <Flex align="center" gap="s">
                  <AssetLogo id={debt.logoId} size="small" />
                  <Text fs="p4" fw={500} lh={1.3} color={getToken("text.high")}>
                    {debt.name}
                  </Text>
                </Flex>
                <Text fs="p4" fw={500} lh={1.3} color={getToken("text.high")}>
                  {t("looper.stalledDebt.steps", { symbol: debt.symbol })}
                </Text>
                <AddressTag
                  label={t("looper.stalledDebt.address")}
                  address={position.address}
                  fs="p4"
                />
                <Text fs="p4" fw={500} lh={1.3} color={getToken("text.high")}>
                  {t(
                    closing
                      ? "looper.stalledDebt.leftover"
                      : "looper.stalledDebt.withdrawLeftover",
                  )}
                </Text>
              </>
            )}
            {isAtRisk && (
              <Text fs="p4" fw={500} lh={1.3} color={getToken("text.high")}>
                {t("looper.stalledDebt.liquidation")}
              </Text>
            )}
          </Stack>
        )
      }
    />
  )
}
