import { Flex, Stack, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { LooperLeverageChip } from "@/modules/strategies/looper/components/Shared/LooperLeverageChip"
import { LooperStatusChip } from "@/modules/strategies/looper/components/Shared/LooperStatusChip"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type PortfolioLooperPositionProps = {
  readonly row: LooperPositionRow
}

export const PortfolioLooperPosition: FC<PortfolioLooperPositionProps> = ({
  row,
}) => {
  const { t } = useTranslation("common")
  const { position, collateral, debt, shownSize, status } = row

  return (
    <Flex align="center" gap="base">
      <AssetLogo
        id={[collateral.logoId, debt.logoId]}
        size="medium"
        collapsed
      />
      <Stack gap="xs">
        <Text fs="p4" fw={500} lh={1} color={getToken("text.high")}>
          {shownSize.amount === null
            ? t("notAvailable")
            : t("currency", {
                value: shownSize.amount,
                symbol: shownSize.symbol,
              })}
        </Text>
        <Flex align="center" gap="s" wrap>
          <LooperLeverageChip row={row} />
          {status !== "active" && (
            <LooperStatusChip
              status={status}
              position={position}
              size="extra-small"
            />
          )}
        </Flex>
      </Stack>
    </Flex>
  )
}
