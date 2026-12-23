import { LogoStack, LogoStackProps } from "@galacticcouncil/ui/components"
import { FC } from "react"

import { AssetLogo } from "@/components/AssetLogo"

type AssetLogoStackProps = Omit<LogoStackProps, "items" | "renderLogo"> & {
  assets: ReadonlyArray<{ logoId: string; symbol: string; name: string }>
  hideChain?: boolean
}

export const AssetLogoStack: FC<AssetLogoStackProps> = ({
  assets,
  hideChain,
  ...props
}) => (
  <LogoStack
    items={assets.map(({ logoId, symbol, name }) => ({
      id: logoId,
      label: symbol,
      description: name,
    }))}
    renderLogo={(id, size) => (
      <AssetLogo id={id} size={size} hideChain={hideChain} collapsed />
    )}
    {...props}
  />
)
