import { Flex, Stack, Text, Tooltip } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

type LooperPnlLabelProps = {
  // PnL is shown before the exit cost, its quote not yet in
  isApprox?: boolean
}

export const LooperPnlLabel: React.FC<LooperPnlLabelProps> = ({
  isApprox = false,
}) => {
  const { t } = useTranslation("strategies")
  return (
    <Flex as="span" gap="xs" align="center">
      {t("looper.positions.pnl")}
      <Tooltip
        preventDefault
        text={
          <Stack gap="base">
            <Text fw={500} fs="p5">
              {t("looper.positions.pnlTooltip")}
            </Text>
            {isApprox && (
              <Text fw={500} fs="p5">
                {t("looper.positions.pnlApproxTooltip")}
              </Text>
            )}
          </Stack>
        }
      />
    </Flex>
  )
}
