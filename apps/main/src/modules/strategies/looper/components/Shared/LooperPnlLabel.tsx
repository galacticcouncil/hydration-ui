import { Flex, Text, Tooltip } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

type LooperPnlLabelProps = {
  hasPercent?: boolean
}

export const LooperPnlLabel: React.FC<LooperPnlLabelProps> = ({
  hasPercent = false,
}) => {
  const { t } = useTranslation("strategies")
  return (
    <Flex as="span" gap="xs" align="center">
      {hasPercent
        ? t("looper.positions.pnlWithPercent")
        : t("looper.positions.pnl")}
      <Tooltip
        preventDefault
        text={
          <Text fw={500} fs="p5">
            {t("looper.positions.pnlTooltip")}
          </Text>
        }
      />
    </Flex>
  )
}
