import { AssetLogo, AssetLogoProps } from "@galacticcouncil/ui/components"
import { FC } from "react"

/** Accepts a spot pair (`PURR/USDC`) too; its icon is the base token's. */
const getCoinLogoSrc = (coin: string, isSpot = false) => {
  const base = coin.split("/")[0]
  return `https://app.hyperliquid.xyz/coins/${base}${isSpot ? "_spot" : ""}.svg`
}

type Props = Omit<AssetLogoProps, "src" | "alt"> & {
  coin: string
  isSpot?: boolean
}

/** Hyperliquid's own coin icon; a coin without one shows Logo's "?" fallback. */
export const PerpsCoinLogo: FC<Props> = ({ coin, isSpot, ...props }) => (
  // Keyed so a failed icon doesn't keep the fallback after the coin changes.
  <AssetLogo
    key={`${coin}-${isSpot}`}
    src={getCoinLogoSrc(coin, isSpot)}
    alt={coin}
    {...props}
  />
)
