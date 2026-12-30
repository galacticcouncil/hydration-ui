import { Flex, Stack, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"

import { AssetLogo } from "@/components/AssetLogo"
import { LooperLeverageChip } from "@/modules/strategies/looper/components/Shared/LooperLeverageChip"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperPositionCellProps = {
  row: Pick<LooperPositionRow, "side" | "shownLeverage" | "collateral" | "debt">
  warning?: React.ReactNode
  children?: React.ReactNode
}

export const LooperPositionCell: React.FC<LooperPositionCellProps> = ({
  row,
  warning,
  children,
}) => {
  const { collateral, debt } = row

  return (
    <Flex align="center" gap="base">
      <AssetLogo
        id={[collateral.logoId, debt.logoId]}
        size="medium"
        collapsed
      />
      <Stack gap="xs">
        <Flex align="center" gap="s">
          <Text fs="p4" fw={500} lh={1} color={getToken("text.high")}>
            {collateral.symbol}/{debt.symbol}
          </Text>
          {warning}
        </Flex>
        <Flex align="center" gap="s" wrap>
          <LooperLeverageChip row={row} />
          {children}
        </Flex>
      </Stack>
    </Flex>
  )
}
