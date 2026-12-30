import { Ellipsis } from "@galacticcouncil/ui/assets/icons"
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  Icon,
} from "@galacticcouncil/ui/components"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { Farm } from "@/api/farms"

import {
  LiquidityPositionAction,
  XYKSharesPositionMoreActions,
} from "./LiquidityPositionMoreActions"

type Props = {
  readonly farmsToJoin: Farm[]
  readonly onAction: (
    action: LiquidityPositionAction.Remove | LiquidityPositionAction.Join,
  ) => void
}

export const XYKSharesPositionActions: FC<Props> = ({
  farmsToJoin,
  onAction,
}) => {
  const { t } = useTranslation("common")

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="tertiary" outline>
          {t("actions")}
          <Icon component={Ellipsis} size="m" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <XYKSharesPositionMoreActions
          farmsToJoin={farmsToJoin}
          onAction={onAction}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
