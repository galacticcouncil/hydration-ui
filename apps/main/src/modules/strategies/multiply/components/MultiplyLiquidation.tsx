import { Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { type LiquidationDisplay } from "@/modules/strategies/multiply/utils/projection"

type Props = {
  liquidation: LiquidationDisplay
  collateral: string
  debt: string
}

// "tBTC ≤ $60,000 (−33.33%)": the move from today in medium; the caller sets the size
export const MultiplyLiquidation: React.FC<Props> = ({
  liquidation,
  collateral,
  debt,
}) => {
  const { t } = useTranslation(["strategies", "common"])

  if (liquidation.kind === "depeg")
    return t("multiply.open.liquidation.depeg", {
      collateral,
      debt,
      percent: liquidation.percent,
    })

  return (
    <>
      {t(`multiply.open.liquidation.${liquidation.kind}`, {
        collateral,
        debt,
        price: liquidation.price,
      })}{" "}
      <Text as="span" color={getToken("text.medium")}>
        (
        {t("common:percent", {
          prefix: liquidation.percent > 0 ? "+" : "",
          value: liquidation.percent,
        })}
        )
      </Text>
    </>
  )
}
