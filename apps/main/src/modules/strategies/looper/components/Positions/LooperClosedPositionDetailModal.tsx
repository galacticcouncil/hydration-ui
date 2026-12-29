import { Chip } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { LooperClosedPnlHistory } from "@/modules/strategies/looper/components/Positions/LooperClosedPnlHistory"
import { LooperClosedPositionDetails } from "@/modules/strategies/looper/components/Positions/LooperClosedPositionDetails"
import { LooperPositionModalLayout } from "@/modules/strategies/looper/components/Positions/LooperPositionModalLayout"
import { type ClosedLooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperClosedPositionDetailModalProps = {
  row: ClosedLooperPositionRow
  onClose: () => void
}

export const LooperClosedPositionDetailModal: React.FC<
  LooperClosedPositionDetailModalProps
> = ({ row, onClose }) => {
  const { t } = useTranslation("strategies")

  return (
    <LooperPositionModalLayout
      row={row}
      onClose={onClose}
      renderChips={(size) => (
        <>
          {row.side && (
            <Chip
              variant={row.side === "long" ? "green" : "red"}
              rounded
              size={size}
            >
              {t(`looper.group.${row.side}`)}
            </Chip>
          )}
          <Chip variant="slate" rounded size={size}>
            {t("looper.positions.closed")}
          </Chip>
        </>
      )}
      renderChart={(isReady) => (
        <LooperClosedPnlHistory row={row} isReady={isReady} isSectioned />
      )}
      details={<LooperClosedPositionDetails row={row} />}
    />
  )
}
