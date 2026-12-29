import { CircleMinus } from "@galacticcouncil/ui/assets/icons"
import { Button, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { LiquidityPositionsTable } from "@/modules/portfolio/overview/MyLiquidity/LiquidityPositionsTable"
import { VaultLiquidityByPool } from "@/modules/portfolio/overview/MyLiquidity/MyVaultLiquidity.data"

type Props = {
  readonly detail: VaultLiquidityByPool
  readonly onRemoveLiquidity: () => void
}

export const VaultLiquidityDetailExpanded: FC<Props> = ({
  detail,
  onRemoveLiquidity,
}) => {
  const { t } = useTranslation(["wallet", "common", "liquidity"])
  const { shareSymbol, currentValueHuman, currentTotalDisplay } = detail

  return (
    <LiquidityPositionsTable
      rows={[
        {
          name: (
            <Text fs="p4" fw={500} color={getToken("text.tint.secondary")}>
              {t("liquidity:liquidity.positions.label.vault")}
            </Text>
          ),
          current: {
            value: t("common:currency", {
              value: currentValueHuman,
              symbol: shareSymbol,
            }),
            displayValue: t("common:currency", { value: currentTotalDisplay }),
          },
          actions: (
            <Button variant="tertiary" outline onClick={onRemoveLiquidity}>
              <CircleMinus />
              {t("liquidity:removeLiquidity")}
            </Button>
          ),
        },
      ]}
    />
  )
}
