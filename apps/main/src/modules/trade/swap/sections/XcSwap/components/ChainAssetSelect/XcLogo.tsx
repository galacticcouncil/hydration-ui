import { Logo, LogoProps } from "@galacticcouncil/ui/components/Logo"

import { AssetLogo } from "@/components/AssetLogo"
import { getXcSwapAssetLogoUrl } from "@/modules/trade/swap/sections/XcSwap/config/meta"
import { XcAsset } from "@/modules/trade/swap/sections/XcSwap/types"

export const XcLogo: React.FC<LogoProps> = ({ size = "medium", ...props }) => (
  <Logo size={size} {...props} />
)

export const XcAssetLogo: React.FC<{
  asset: XcAsset
  size?: LogoProps["size"]
  collapsed?: boolean
}> = ({ asset, size = "medium", collapsed }) => {
  const logoId = asset.id !== undefined ? String(asset.id) : undefined

  if (logoId) {
    return <AssetLogo id={logoId} size={size} collapsed={collapsed} />
  }

  const logo = getXcSwapAssetLogoUrl(asset.chain, asset.symbol) || asset.logo

  return <XcLogo src={logo} size={size} />
}
