import { Box, Flex, Spinner } from "@galacticcouncil/ui/components"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { TransactionStatusText } from "@/components/TransactionStatus"
import { type AssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"

type LoopSwapPendingProps = {
  collateral: AssetDisplay
}

/**
 * The multi-transaction flow's pending screen, with the collateral coming in
 * inside the spinner.
 */
export const LoopSwapPending: React.FC<LoopSwapPendingProps> = ({
  collateral,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  return (
    <Flex direction="column" justify="center" align="center" gap="base" p="xl">
      <Box position="relative">
        <Spinner size="3xl" />
        <Flex
          position="absolute"
          top={0}
          right={0}
          bottom={0}
          left={0}
          align="center"
          justify="center"
        >
          <AssetLogo
            id={collateral.logoId}
            size="extra-large"
            hideChain
            collapsed
          />
        </Flex>
      </Box>
      <TransactionStatusText
        title={t("multiply.swap.pending.title", { symbol: collateral.symbol })}
        description={t("multiply.swap.pending.description")}
      />
    </Flex>
  )
}
