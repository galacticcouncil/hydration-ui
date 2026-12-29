import { Ellipsis, Plus } from "@galacticcouncil/ui/assets/icons"
import {
  Button,
  Flex,
  LoadingButton,
  ModalFooter,
} from "@galacticcouncil/ui/components"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { getPortfolioLooperActions } from "@/modules/portfolio/looper/PortfolioLooperActions.utils"
import { PortfolioLooperActionsMenu } from "@/modules/portfolio/looper/PortfolioLooperActionsMenu"
import {
  type LooperPositionAction,
  LooperPositionModals,
} from "@/modules/strategies/looper/components/ManagePosition/LooperPositionModals"
import { LooperPnlHistory } from "@/modules/strategies/looper/components/Positions/LooperPnlHistory"
import { LooperPositionBadges } from "@/modules/strategies/looper/components/Positions/LooperPositionBadges"
import { LooperPositionDetails } from "@/modules/strategies/looper/components/Positions/LooperPositionDetails"
import { LooperPositionModalLayout } from "@/modules/strategies/looper/components/Positions/LooperPositionModalLayout"
import { LooperStatusChip } from "@/modules/strategies/looper/components/Shared/LooperStatusChip"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { type LooperPositionWrites } from "@/modules/strategies/looper/hooks/useLooperPositionWrites"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperPositionDetailModalProps = {
  row: LooperPositionRow
  writes: LooperPositionWrites
  onClose: () => void
}

export const LooperPositionDetailModal: React.FC<
  LooperPositionDetailModalProps
> = ({ row, writes, onClose }) => {
  const { t } = useTranslation(["strategies", "common"])
  const [action, setAction] = useState<{
    kind: LooperPositionAction
    position: LooperPosition
  } | null>(null)

  const { position, status } = row
  const isPaused = status === "paused"
  const canAdd = status === "active" && row.canDeposit
  const openAction = (kind: LooperPositionAction) =>
    setAction({ kind, position })
  const menuActions =
    isPaused || status === "active"
      ? getPortfolioLooperActions({
          canDeposit: isPaused && row.canDeposit,
          canExit: row.canExit,
        })
      : []

  return (
    <>
      <LooperPositionModalLayout
        row={row}
        onClose={onClose}
        renderChips={(size) => (
          <>
            <LooperPositionBadges row={row} size={size} />
            {status !== "active" && (
              <LooperStatusChip
                status={status}
                position={position}
                size={size}
              />
            )}
          </>
        )}
        renderChart={(isReady) => (
          <LooperPnlHistory
            row={row}
            unit="usd"
            isReady={isReady}
            isSectioned
          />
        )}
        details={
          <LooperPositionDetails
            row={row}
            onEditTradeLimit={() => openAction("tradeLimit")}
          />
        }
        footer={
          (isPaused || canAdd || menuActions.length > 0) && (
            <ModalFooter>
              <Flex gap="base" justify="flex-end" flex={1}>
                {isPaused && (
                  <LoadingButton
                    size="medium"
                    sx={{ flex: 1 }}
                    isLoading={writes.resume.isPending}
                    onClick={() => writes.resume.mutate(position)}
                  >
                    {t("looper.action.resume")}
                  </LoadingButton>
                )}
                {canAdd && (
                  <Button
                    variant="secondary"
                    size="medium"
                    sx={{ flex: 1 }}
                    iconStart={Plus}
                    onClick={() => openAction("deposit")}
                  >
                    {t("common:add")}
                  </Button>
                )}
                {menuActions.length > 0 && (
                  <PortfolioLooperActionsMenu
                    row={row}
                    actions={menuActions}
                    onAction={({ action }) => openAction(action)}
                    size="medium"
                  >
                    <Button
                      variant="tertiary"
                      outline
                      size="medium"
                      icon={Ellipsis}
                      aria-label={t("common:actions")}
                      disabled={
                        writes.withdraw.isPending || writes.close.isPending
                      }
                    />
                  </PortfolioLooperActionsMenu>
                )}
              </Flex>
            </ModalFooter>
          )
        }
      />
      {action && (
        <LooperPositionModals
          action={action.kind}
          positionAtOpen={action.position}
          row={row}
          writes={writes}
          onClose={() => setAction(null)}
        />
      )}
    </>
  )
}
