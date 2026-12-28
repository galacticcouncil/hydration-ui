import { Chip, type ChipProps, Tooltip } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import {
  isRungExpired,
  type LooperPositionStatus,
  stallKey,
} from "@/modules/strategies/looper/utils/status"

const statusVariant: Record<LooperPositionStatus, ChipProps["variant"]> = {
  active: "green",
  building: "blue",
  withdrawing: "cyan",
  closing: "amber",
  paused: "orange",
}

type LooperStatusChipProps = {
  status: LooperPositionStatus
  position: LooperPosition
  size?: ChipProps["size"]
}

export const LooperStatusChip: React.FC<LooperStatusChipProps> = ({
  status,
  position,
  size = "small",
}) => {
  const { t } = useTranslation("strategies")

  return (
    <Chip variant={statusVariant[status]} rounded size={size}>
      {t(`looper.status.${status}`)}
      {status === "paused" && (
        <Tooltip
          text={
            isRungExpired(position, Date.now())
              ? t("looper.stall.expired")
              : t(`looper.stall.${stallKey(position.stalled)}`)
          }
          preventDefault
          iconColor="currentColor"
        />
      )}
    </Chip>
  )
}
