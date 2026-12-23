import { Ellipsis, Plus } from "@galacticcouncil/ui/assets/icons"
import { Button, LoadingButton } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { FixedActionsBar } from "@/components/FixedActionsBar"
import { getPortfolioLooperActions } from "@/modules/portfolio/looper/PortfolioLooperActions.utils"
import { PortfolioLooperActionsMenu } from "@/modules/portfolio/looper/PortfolioLooperActionsMenu"
import { type LooperPositionAction } from "@/modules/strategies/looper/components/ManagePosition/LooperPositionModals"
import { type LooperPositionWrites } from "@/modules/strategies/looper/hooks/useLooperPositionWrites"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperPositionActionsProps = {
  row: LooperPositionRow
  writes: LooperPositionWrites
  onAction: (action: LooperPositionAction) => void
}

export const LooperPositionActions: React.FC<LooperPositionActionsProps> = ({
  row,
  writes,
  onAction,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const { position, status } = row

  if (status !== "active" && status !== "paused") {
    return (
      <FixedActionsBar align="center" gap="base">
        <Button size="medium" width={["100%", "auto"]} disabled>
          {t(`looper.action.${status}`)}
        </Button>
      </FixedActionsBar>
    )
  }

  const isPaused = status === "paused"
  const menuActions = getPortfolioLooperActions({
    canDeposit: isPaused && row.canDeposit,
    canExit: row.canExit,
    canEditTradeLimit: !isPaused,
  })

  return (
    <FixedActionsBar align="center" gap="base">
      {isPaused ? (
        <LoadingButton
          size="medium"
          width={["100%", "auto"]}
          isLoading={writes.resume.isPending}
          onClick={() => writes.resume.mutate(position)}
        >
          {t("looper.action.resume")}
        </LoadingButton>
      ) : (
        <Button
          size="medium"
          width={["100%", "auto"]}
          iconStart={Plus}
          disabled={!row.canDeposit}
          onClick={() => onAction("deposit")}
        >
          {t("looper.action.add")}
        </Button>
      )}
      {menuActions.length > 0 && (
        <PortfolioLooperActionsMenu
          row={row}
          actions={menuActions}
          onAction={({ action }) => onAction(action)}
          size="medium"
        >
          <Button
            variant="tertiary"
            outline
            size="medium"
            icon={Ellipsis}
            aria-label={t("common:actions")}
            disabled={writes.withdraw.isPending || writes.close.isPending}
          />
        </PortfolioLooperActionsMenu>
      )}
    </FixedActionsBar>
  )
}
