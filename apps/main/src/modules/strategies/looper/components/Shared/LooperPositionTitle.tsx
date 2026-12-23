import { Box, Flex, Text } from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"

import { AssetLogo } from "@/components/AssetLogo"
import { LooperLeverageChip } from "@/modules/strategies/looper/components/Shared/LooperLeverageChip"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperPositionTitleProps = {
  row: LooperPositionRow
  title: string
  children?: React.ReactNode
}

export const LooperPositionTitle: React.FC<LooperPositionTitleProps> = ({
  row,
  title,
  children,
}) => (
  <Flex align="center" gap="base" pr={pxToRem(40)}>
    <AssetLogo
      id={[row.collateral.logoId, row.debt.logoId]}
      size="medium"
      collapsed
    />
    {/* inline, so a long title wraps beside the logos with the chip after it */}
    <Box>
      <Text
        as="span"
        fs="h7"
        fw={500}
        font="primary"
        color={getToken("text.high")}
      >
        {title}
      </Text>{" "}
      <Flex
        display="inline-flex"
        align="center"
        gap="base"
        wrap
        sx={{ verticalAlign: "middle" }}
      >
        <LooperLeverageChip row={row} />
        {children}
      </Flex>
    </Box>
  </Flex>
)
