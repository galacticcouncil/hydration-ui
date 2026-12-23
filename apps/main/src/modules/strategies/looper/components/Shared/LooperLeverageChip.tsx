import { Chip } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperLeverageChipProps = {
  row: Pick<LooperPositionRow, "side" | "shownLeverage">
}

export const LooperLeverageChip: React.FC<LooperLeverageChipProps> = ({
  row: { side, shownLeverage },
}) => {
  const { t } = useTranslation("strategies")
  const leverage = t("cards.looper.leverage", { value: shownLeverage })

  return (
    <Chip
      variant={!side ? "slate" : side === "short" ? "red" : "green"}
      rounded
      size="extra-small"
    >
      {side
        ? t("looper.positions.leverageSide", {
            leverage,
            side: t(`looper.group.${side}`),
          })
        : leverage}
    </Chip>
  )
}
