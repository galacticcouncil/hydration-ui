import { Ellipsis } from "@galacticcouncil/ui/assets/icons"
import { Button, Flex, LoadingButton } from "@galacticcouncil/ui/components"
import { pxToRem } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { getPortfolioLooperActions } from "@/modules/portfolio/looper/PortfolioLooperActions.utils"
import { PortfolioLooperActionsMenu } from "@/modules/portfolio/looper/PortfolioLooperActionsMenu"
import { type LooperPositionAction } from "@/modules/strategies/looper/components/ManagePosition/LooperPositionModals"
import { FROM_MEDIUM } from "@/modules/strategies/looper/components/Positions/LooperPositionsTable.styled"
import { LooperRowDetailsButton } from "@/modules/strategies/looper/components/Positions/LooperRowDetailsButton"
import { LooperPositionStatus } from "@/modules/strategies/looper/components/Shared/LooperPositionStatus"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

const ACTION_BUTTONS_WIDTH = pxToRem(104)

export type LooperPositionTableRow = LooperPositionRow & {
  isExiting: boolean
  isResuming: boolean
}

export type LooperPositionRowActionsProps = {
  row: LooperPositionTableRow
  onAction: (modal: {
    action: LooperPositionAction | "detail"
    position: LooperPosition
  }) => void
  onResume: (position: LooperPosition) => void
}

export const LooperPositionRowActions: React.FC<
  LooperPositionRowActionsProps
> = ({ row, onAction, onResume }) => {
  const { t } = useTranslation(["strategies", "common"])
  const { position, status } = row
  const isPaused = status === "paused"
  const isBusy = status !== "active" && !isPaused
  const menuActions = getPortfolioLooperActions({
    canDeposit: isPaused && row.canDeposit,
    canExit: row.canExit,
  })

  return (
    <Flex align="center" justify="flex-end" gap="base">
      {isBusy ? (
        <Flex
          className={FROM_MEDIUM}
          justify="flex-end"
          width={ACTION_BUTTONS_WIDTH}
        >
          <LooperPositionStatus row={row} />
        </Flex>
      ) : (
        <Flex
          className={FROM_MEDIUM}
          align="center"
          gap="s"
          // menu clicks bubble through the portal to the clickable row
          onClick={(e) => e.stopPropagation()}
        >
          {isPaused && (
            <LoadingButton
              size="small"
              isLoading={row.isResuming}
              onClick={() => onResume(position)}
            >
              {t("looper.action.resume")}
            </LoadingButton>
          )}
          {!isPaused && row.canDeposit && (
            <Button
              variant="secondary"
              size="small"
              onClick={() => onAction({ action: "deposit", position })}
            >
              {t("common:add")}
            </Button>
          )}
          {menuActions.length > 0 && (
            <PortfolioLooperActionsMenu
              row={row}
              actions={menuActions}
              onAction={onAction}
            >
              <Button
                variant="tertiary"
                outline
                size="small"
                icon={Ellipsis}
                aria-label={t("common:actions")}
                disabled={row.isExiting}
              />
            </PortfolioLooperActionsMenu>
          )}
        </Flex>
      )}
      <LooperRowDetailsButton
        onClick={() => onAction({ action: "detail", position })}
      />
    </Flex>
  )
}
