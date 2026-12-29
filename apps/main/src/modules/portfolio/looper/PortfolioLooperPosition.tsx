import { Chip, Flex, Stack, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { LooperStatusChip } from "@/modules/strategies/looper/components/Shared/LooperStatusChip"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type PortfolioLooperPositionProps = {
  readonly row: LooperPositionRow
}

export const PortfolioLooperPosition: FC<PortfolioLooperPositionProps> = ({
  row: { position, side, collateral, debt, shownSize, shownLeverage, status },
}) => {
  const { t } = useTranslation(["looper", "strategies", "common"])

  return (
    <Flex align="center" gap="base">
      <AssetLogo
        id={[collateral.logoId, debt.logoId]}
        size="medium"
        collapsed
      />
      <Stack gap="xs">
        <Flex align="center" gap="s" wrap>
          <Text fs="p4" fw={500} lh={1} color={getToken("text.high")}>
            {shownSize.amount === null
              ? t("common:notAvailable")
              : t("common:currency", {
                  value: shownSize.amount,
                  symbol: shownSize.symbol,
                })}
          </Text>
          {side && (
            <Chip
              variant={side === "long" ? "green" : "red"}
              rounded
              size="extra-small"
            >
              {t(`group.${side}`)}
            </Chip>
          )}
          {status !== "active" && (
            <LooperStatusChip status={status} position={position} />
          )}
        </Flex>
        <Text fs="p6" lh={1} color={getToken("text.low")}>
          {collateral.symbol}/{debt.symbol} ·{" "}
          {t("strategies:cards.looper.leverage", { value: shownLeverage })}
        </Text>
      </Stack>
    </Flex>
  )
}
