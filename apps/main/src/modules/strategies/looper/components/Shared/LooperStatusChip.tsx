import { Chip, type ChipProps, Tooltip } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { Stall } from "@/modules/strategies/looper/config/abi"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import {
  isRungExpired,
  type LooperPositionStatus,
} from "@/modules/strategies/looper/utils/status"

const statusVariant: Record<LooperPositionStatus, ChipProps["variant"]> = {
  active: "green",
  building: "blue",
  withdrawing: "cyan",
  closing: "amber",
  paused: "orange",
}

const stallKey = (stall: Stall) => {
  const name = Stall[stall]
  return `${name.charAt(0).toLowerCase()}${name.slice(1)}` as
    | "aaveRefused"
    | "intentRejected"
    | "intentTooSmall"
    | "insufficientHeadroom"
    | "tailUnfunded"
    | "returned"
    | "cancelled"
    | "feeBudgetLow"
}

type LooperStatusChipProps = {
  status: LooperPositionStatus
  position: LooperPosition
}

export const LooperStatusChip: React.FC<LooperStatusChipProps> = ({
  status,
  position,
}) => {
  const { t } = useTranslation("strategies")

  return (
    <Chip variant={statusVariant[status]} rounded size="small">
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
