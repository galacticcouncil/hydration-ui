import { Box, Flex, Spinner } from "@galacticcouncil/ui/components"

import { AssetLogo } from "@/components/AssetLogo"
import { TransactionStatusText } from "@/components/TransactionStatus"

type InlineSwapPendingProps = {
  assetOutId: string
  title: string
  description: string
}

export const InlineSwapPending: React.FC<InlineSwapPendingProps> = ({
  assetOutId,
  title,
  description,
}) => (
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
        <AssetLogo id={assetOutId} size="extra-large" hideChain collapsed />
      </Flex>
    </Box>
    <TransactionStatusText title={title} description={description} />
  </Flex>
)
