import { Flex, Text, Tooltip } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

export const LooperRealizedPnlLabel: React.FC = () => {
  const { t } = useTranslation("strategies")
  return (
    <Flex as="span" gap="xs" align="center">
      {t("looper.positions.realizedPnl")}
      <Tooltip
        preventDefault
        text={
          <Text fw={500} fs="p5">
            {t("looper.positions.realizedPnlTooltip")}
          </Text>
        }
      />
    </Flex>
  )
}
