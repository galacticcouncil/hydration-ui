import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { LooperProgress } from "@/modules/strategies/looper/components/Positions/LooperProgress"
import { LooperStatusChip } from "@/modules/strategies/looper/components/Shared/LooperStatusChip"
import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"
import {
  getLooperProgress,
  holdPeakProgress,
} from "@/modules/strategies/looper/utils/status"

/** A building, withdrawing or closing position's progress, or its status chip. */
export const LooperPositionStatus: React.FC<{ row: LooperPositionRow }> = ({
  row,
}) => {
  const { t } = useTranslation("strategies")
  const { position, status } = row
  const target = Number(formatUnits(position.targetLeverage, WAD_DECIMALS))
  const progress = holdPeakProgress(
    position.address,
    position.ladder,
    getLooperProgress(status, row.leverage, target),
  )

  return progress !== null ? (
    <LooperProgress
      key={status}
      label={t(`looper.status.${status}`)}
      progress={progress}
      leverage={row.shownLeverage}
    />
  ) : (
    <LooperStatusChip status={status} position={position} />
  )
}
