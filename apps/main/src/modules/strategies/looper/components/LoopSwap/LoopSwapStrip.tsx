import { Button, Stack, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { type AssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { SLoopSwapStrip } from "@/modules/strategies/looper/components/LoopSwap/LoopSwapStrip.styled"

type LoopSwapStripProps = {
  collateral: AssetDisplay
  onSwap: () => void
}

export const LoopSwapStrip: React.FC<LoopSwapStripProps> = ({
  collateral,
  onSwap,
}) => {
  const { t } = useTranslation("strategies")

  return (
    <SLoopSwapStrip align="center" gap="base" p="base" borderRadius="m">
      <AssetLogo id={collateral.logoId} hideChain />
      <Stack gap="xs" minWidth={0}>
        <Text fs="p5" fw={600} lh={1.2} color={getToken("text.high")} truncate>
          {t("looper.swap.offer.title", { symbol: collateral.symbol })}
        </Text>
        <Text fs="p6" lh={1.2} color={getToken("text.medium")}>
          {t("looper.swap.offer.description")}
        </Text>
      </Stack>
      <Button
        type="button"
        size="micro"
        variant="accent"
        outline
        ml="auto"
        onClick={onSwap}
      >
        {t("looper.swap.offer.cta", { symbol: collateral.symbol })}
      </Button>
    </SLoopSwapStrip>
  )
}
