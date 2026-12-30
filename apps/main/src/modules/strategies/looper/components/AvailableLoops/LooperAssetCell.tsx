import { AssetLabel } from "@galacticcouncil/ui/components"

import { AssetLabelFullContainer } from "@/components/AssetLabelFull"
import { AssetLogo } from "@/components/AssetLogo"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"

type LooperAssetCellProps = {
  id: string
}

export const LooperAssetCell: React.FC<LooperAssetCellProps> = ({ id }) => {
  const asset = useResolveAssetDisplay()(id)
  return (
    <AssetLabelFullContainer>
      <AssetLogo id={asset.logoId} hideChain collapsed />
      <AssetLabel symbol={asset.symbol} />
    </AssetLabelFullContainer>
  )
}
