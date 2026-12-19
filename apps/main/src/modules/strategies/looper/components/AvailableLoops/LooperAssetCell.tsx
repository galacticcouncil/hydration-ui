import { AssetLabel } from "@galacticcouncil/ui/components"

import { AssetLabelFullContainer } from "@/components/AssetLabelFull"
import { AssetLogo } from "@/components/AssetLogo"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"

type LooperAssetCellProps = {
  id: string
  collapsed?: boolean
}

export const LooperAssetCell: React.FC<LooperAssetCellProps> = ({
  id,
  collapsed,
}) => {
  const asset = useResolveAssetDisplay()(id)
  return (
    <AssetLabelFullContainer>
      <AssetLogo id={asset.logoId} collapsed={collapsed} />
      <AssetLabel symbol={asset.symbol} />
    </AssetLabelFullContainer>
  )
}
