import { Ellipsis } from "@galacticcouncil/ui/assets/icons"
import { Flex, TableRowAction } from "@galacticcouncil/ui/components"
import { Link } from "@tanstack/react-router"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { getPortfolioLooperActions } from "@/modules/portfolio/looper/PortfolioLooperActions.utils"
import { PortfolioLooperActionsMenu } from "@/modules/portfolio/looper/PortfolioLooperActionsMenu"
import { type LooperPositionAction } from "@/modules/strategies/looper/components/ManagePosition/LooperPositionModals"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

export type PortfolioLooperActionsProps = {
  readonly row: LooperPositionRow
  readonly isExiting: boolean
  readonly onAction: (modal: {
    action: LooperPositionAction
    position: LooperPosition
  }) => void
}

export const PortfolioLooperActions: FC<PortfolioLooperActionsProps> = ({
  row,
  isExiting,
  onAction,
}) => {
  const { t } = useTranslation("common")
  const actions = getPortfolioLooperActions(row)

  return (
    <Flex
      gap="base"
      justify="flex-end"
      // menu clicks bubble through the portal to the clickable row
      onClick={(e) => e.stopPropagation()}
    >
      <TableRowAction asChild>
        <Link
          to="/strategies/looper/positions/$id"
          params={{ id: row.position.id.toString() }}
        >
          {t("manage")}
        </Link>
      </TableRowAction>
      {actions.length > 0 && (
        <PortfolioLooperActionsMenu
          row={row}
          actions={actions}
          onAction={onAction}
        >
          <TableRowAction
            icon={Ellipsis}
            aria-label={t("actions")}
            disabled={isExiting}
          />
        </PortfolioLooperActionsMenu>
      )}
    </Flex>
  )
}
