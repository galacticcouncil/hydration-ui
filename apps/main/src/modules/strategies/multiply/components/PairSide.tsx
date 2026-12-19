import { Flex, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"

import { AssetLogo } from "@/components/AssetLogo"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"

type PairSideProps = {
  assetId: string
  label: string
}

export const PairSide: React.FC<PairSideProps> = ({ assetId, label }) => {
  const asset = useResolveAssetDisplay()(assetId)
  return (
    <Flex align="center" gap="s">
      <AssetLogo id={asset.logoId} size="small" />
      <Text fs="p4" fw={500} color={getToken("text.high")}>
        {label}
      </Text>
    </Flex>
  )
}
