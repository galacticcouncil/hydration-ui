import { Ellipsis } from "@galacticcouncil/ui/assets/icons"
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  Flex,
  Icon,
} from "@galacticcouncil/ui/components"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import {
  LiquidityPositionAction,
  StableswapPositionMoreActions,
} from "./LiquidityPositionMoreActions"

type Props = {
  readonly onAction: (
    action: LiquidityPositionAction.Remove | LiquidityPositionAction.Add,
  ) => void
}

export const StableswapPositionActions: FC<Props> = ({ onAction }) => {
  const { t } = useTranslation(["common", "liquidity"])

  return (
    <Flex align="center" gap="base">
      <Button
        variant="secondary"
        onClick={() => onAction(LiquidityPositionAction.Add)}
      >
        {t("liquidity:moveToOmnipool")}
      </Button>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="tertiary" outline>
            {t("actions")}
            <Icon component={Ellipsis} size="m" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <StableswapPositionMoreActions onAction={onAction} />
        </DropdownMenuContent>
      </DropdownMenu>
    </Flex>
  )
}
