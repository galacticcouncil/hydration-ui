import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  MenuItemIcon,
  MenuItemLabel,
  MenuSelectionItem,
} from "@galacticcouncil/ui/components"
import { ComponentProps, FC, ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { type PortfolioLooperMenuAction } from "@/modules/portfolio/looper/PortfolioLooperActions.utils"
import { SMenuLabelText } from "@/modules/strategies/looper/components/Shared/MenuLabelText.styled"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type PortfolioLooperActionsMenuProps = {
  readonly row: LooperPositionRow
  readonly onAction: (modal: {
    action: PortfolioLooperMenuAction["action"]
    position: LooperPosition
  }) => void
  readonly actions: ReadonlyArray<PortfolioLooperMenuAction>
  readonly size?: ComponentProps<typeof DropdownMenuContent>["size"]
  readonly children: ReactNode
}

export const PortfolioLooperActionsMenu: FC<
  PortfolioLooperActionsMenuProps
> = ({ row, actions, onAction, size = "small", children }) => {
  const { t } = useTranslation(["common", "strategies"])

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        size={size}
        sx={{ minWidth: "var(--radix-dropdown-menu-trigger-width)" }}
      >
        {actions.map(({ action, labelKey, icon }) => (
          <DropdownMenuItem key={action} asChild>
            <MenuSelectionItem
              variant="filterLink"
              onClick={() => onAction({ action, position: row.position })}
            >
              <MenuItemIcon component={icon} />
              <MenuItemLabel>
                <SMenuLabelText>{t(labelKey)}</SMenuLabelText>
              </MenuItemLabel>
            </MenuSelectionItem>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
