import { Button, Text } from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { type AssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { SLoopSwapStrip } from "@/modules/strategies/multiply/components/LoopSwapStrip.styled"

type LoopSwapStripProps = {
  collateral: AssetDisplay
  /** opens the swap step */
  onSwap: () => void
}

/** Above the collateral input: offers a swap into the collateral. */
export const LoopSwapStrip: React.FC<LoopSwapStripProps> = ({
  collateral,
  onSwap,
}) => {
  const { t } = useTranslation("strategies")

  return (
    <SLoopSwapStrip
      align="center"
      gap="base"
      px="base"
      py="xs"
      borderRadius="m"
      sx={{ minHeight: pxToRem(32) }}
    >
      <Text
        fs="p5"
        fw={500}
        lh={1.2}
        color={getToken("accents.info.onPrimary")}
        truncate
      >
        {t("multiply.swap.offer.title", { symbol: collateral.symbol })}
      </Text>
      <Button
        type="button"
        size="micro"
        uppercase
        variant="accent"
        outline
        ml="auto"
        onClick={onSwap}
      >
        {t("multiply.swap.offer.cta", { symbol: collateral.symbol })}
      </Button>
    </SLoopSwapStrip>
  )
}
