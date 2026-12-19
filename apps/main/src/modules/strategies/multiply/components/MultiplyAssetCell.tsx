import { AssetLabel } from "@galacticcouncil/ui/components"

import { AssetLabelFullContainer } from "@/components/AssetLabelFull"
import { AssetLogo } from "@/components/AssetLogo"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"

type MultiplyAssetCellProps = {
  id: string
  collapsed?: boolean
}

export const MultiplyAssetCell: React.FC<MultiplyAssetCellProps> = ({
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
