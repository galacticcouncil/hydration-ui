import { Flex, Text, Tooltip } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

type LooperPnlLabelProps = {
  hasPercent?: boolean
}

export const LooperPnlLabel: React.FC<LooperPnlLabelProps> = ({
  hasPercent = false,
}) => {
  const { t } = useTranslation("looper")
  return (
    <Flex as="span" gap="xs" align="center">
      {hasPercent ? t("positions.pnlWithPercent") : t("positions.pnl")}
      <Tooltip
        preventDefault
        text={
          <Text fw={500} fs="p5">
            {t("positions.pnlTooltip")}
          </Text>
        }
      />
    </Flex>
  )
}
