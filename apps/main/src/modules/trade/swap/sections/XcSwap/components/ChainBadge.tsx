import { Flex, FormLabel, Tooltip } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"

import { XcLogo } from "@/modules/trade/swap/sections/XcSwap/components/ChainAssetSelect/XcLogo"
import { XcChain } from "@/modules/trade/swap/sections/XcSwap/types"

export const ChainBadge: React.FC<{
  chain: XcChain | null | undefined
  tooltip: string
}> = ({ chain, tooltip }) =>
  chain ? (
    <Tooltip text={tooltip} asChild>
      <Flex as="span" inline align="center" gap="s" tabIndex={0}>
        <XcLogo src={chain.logo} size="extra-small" />
        <FormLabel fw={600} color={getToken("text.high")}>
          {chain.name}
        </FormLabel>
      </Flex>
    </Tooltip>
  ) : null
