import { Ellipsis } from "@galacticcouncil/ui/assets/icons"
import {
  Box,
  Button,
  Flex,
  LoadingButton,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Separator,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { Link } from "@tanstack/react-router"
import { Plus } from "lucide-react"
import { useCallback, useState } from "react"
import { useTranslation } from "react-i18next"

import { getPortfolioLooperActions } from "@/modules/portfolio/looper/PortfolioLooperActions.utils"
import { PortfolioLooperActionsMenu } from "@/modules/portfolio/looper/PortfolioLooperActionsMenu"
import {
  type LooperPositionAction,
  LooperPositionModals,
} from "@/modules/strategies/looper/components/ManagePosition/LooperPositionModals"
import { LooperPnlHistory } from "@/modules/strategies/looper/components/Positions/LooperPnlHistory"
import { LooperPositionDetails } from "@/modules/strategies/looper/components/Positions/LooperPositionDetails"
import { LooperPositionStatus } from "@/modules/strategies/looper/components/Shared/LooperPositionStatus"
import { LooperPositionTitle } from "@/modules/strategies/looper/components/Shared/LooperPositionTitle"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { type LooperPositionWrites } from "@/modules/strategies/looper/hooks/useLooperPositionWrites"
import { type PnlUnit } from "@/modules/strategies/looper/utils/pnl"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperPositionDetailModalProps = {
  row: LooperPositionRow
  writes: LooperPositionWrites
  pnlUnit: PnlUnit
  onClose: () => void
}

export const LooperPositionDetailModal: React.FC<
  LooperPositionDetailModalProps
> = ({ row, writes, pnlUnit, onClose }) => {
  const { t } = useTranslation(["strategies", "common"])
  const [action, setAction] = useState<{
    kind: LooperPositionAction
    position: LooperPosition
  } | null>(null)

  // the chart measures itself once, so wait until the modal has scaled in
  const [isModalOpen, setIsModalOpen] = useState(false)
  const modalRef = useCallback((modal: HTMLDivElement | null) => {
    if (!modal) return
    Promise.allSettled(
      modal.getAnimations().map(({ finished }) => finished),
    ).then(() => setIsModalOpen(true))
  }, [])

  const { position, status, collateral, debt } = row
  const isPaused = status === "paused"
  const isBusy = status !== "active" && !isPaused
  const isExiting = writes.withdraw.isPending || writes.close.isPending
  const openAction = (kind: LooperPositionAction) =>
    setAction({ kind, position })
  const menuActions = getPortfolioLooperActions({
    canDeposit: isPaused && row.canDeposit,
    canExit: row.canExit,
  })

  return (
    <>
      <Modal ref={modalRef} open onOpenChange={onClose} centered>
        <ModalHeader
          title={`${collateral.symbol}/${debt.symbol}`}
          customTitle={
            <LooperPositionTitle
              row={row}
              title={`${collateral.symbol}/${debt.symbol}`}
            >
              {status !== "active" && <LooperPositionStatus row={row} />}
            </LooperPositionTitle>
          }
        />
        <ModalBody noPadding>
          <Box p="var(--modal-content-padding)">
            <LooperPnlHistory
              row={row}
              unit={pnlUnit}
              isReady={isModalOpen}
              figuresSize="small"
            />
          </Box>
          <Separator />
          <LooperPositionDetails
            row={row}
            variant="modal"
            onEditTradeLimit={() => openAction("tradeLimit")}
          />
          <Separator />
          <Flex justify="center" p="l">
            <Text
              fs="p5"
              fw={500}
              color={getToken("textButtons.small.rest")}
              decoration="underline"
              asChild
            >
              <Link
                to="/strategies/looper/positions/$id"
                params={{ id: position.id.toString() }}
                onClick={onClose}
              >
                {t("looper.positions.viewDetails")}
              </Link>
            </Text>
          </Flex>
        </ModalBody>
        {!isBusy && (
          <ModalFooter>
            <Flex gap="base" justify="flex-end" sx={{ flex: 1 }}>
              {isPaused ? (
                <LoadingButton
                  size="large"
                  sx={{ flex: 1 }}
                  isLoading={writes.resume.isPending}
                  onClick={() => writes.resume.mutate(position)}
                >
                  {t("looper.action.resume")}
                </LoadingButton>
              ) : (
                row.canDeposit && (
                  <Button
                    variant="secondary"
                    size="large"
                    sx={{ flex: 1 }}
                    iconStart={Plus}
                    onClick={() => openAction("deposit")}
                  >
                    {t("common:add")}
                  </Button>
                )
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
                    size="large"
                    icon={Ellipsis}
                    aria-label={t("common:actions")}
                    disabled={isExiting}
                  />
                </PortfolioLooperActionsMenu>
              )}
            </Flex>
          </ModalFooter>
        )}
      </Modal>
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
