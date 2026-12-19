import { LogoStack, LogoStackProps } from "@galacticcouncil/ui/components"
import { FC } from "react"

import { AssetLogo } from "@/components/AssetLogo"

type AssetLogoStackProps = Omit<LogoStackProps, "items" | "renderLogo"> & {
  assets: ReadonlyArray<{ logoId: string; symbol: string; name: string }>
}

export const AssetLogoStack: FC<AssetLogoStackProps> = ({
  assets,
  ...props
}) => (
  <LogoStack
    items={assets.map(({ logoId, symbol, name }) => ({
      id: logoId,
      label: symbol,
      description: name,
    }))}
    renderLogo={(id, size) => <AssetLogo id={id} size={size} collapsed />}
    {...props}
  />
)
