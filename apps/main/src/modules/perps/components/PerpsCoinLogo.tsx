import { AssetLogo, AssetLogoProps } from "@galacticcouncil/ui/components"
import { css, styled } from "@galacticcouncil/ui/utils"
import { FC } from "react"

type IconBg = "white" | "surface" | `#${string}`

// Copied from app.hyperliquid.xyz: icons that need a backdrop to read, keyed
// by icon name. "surface" is the theme's background.
// ponytail: hand-kept like theirs; re-copy when a new icon looks off.
const ICON_BG: Record<string, IconBg> = {
  "2Z": "white",
  "2Z_spot": "white",
  ETC: "white",
  ETH_spot: "white",
  ETH: "white",
  UNIBOT: "white",
  BIGTIME: "white",
  NEAR: "white",
  ADA: "white",
  FET: "#202944",
  ZEN: "#031841",
  ONDO: "white",
  DYM: "white",
  AR: "white",
  ATEHUN_spot: "white",
  DEPIN_spot: "white",
  XRP: "white",
  WLD: "white",
  CFX: "white",
  GALA: "white",
  XLM: "white",
  HWTR_spot: "white",
  FUND_spot: "white",
  MEGA: "white",
  "xyz:AMZN": "white",
  "hyna:XRP": "white",
  "hyna:ETH": "white",
  "io:ANTH": "white",
  AXL_spot: "surface",
  GAS: "surface",
  IO: "surface",
  LAUNCH_spot: "surface",
  LIQD_spot: "surface",
  NTRN: "surface",
  PIP_spot: "surface",
  QUANT_spot: "surface",
  S: "surface",
  SAGA: "surface",
  SOPH: "surface",
  STABLE: "surface",
  STABLE_spot: "surface",
  STAR_spot: "surface",
  XPL: "surface",
  XPL_spot: "surface",
}

const SAssetLogo = styled(AssetLogo, {
  shouldForwardProp: (prop) => prop !== "bg",
})<{ bg?: IconBg }>(
  ({ theme, bg }) =>
    bg &&
    css`
      img {
        background: ${bg === "white"
          ? theme.colors.basePalette.white
          : bg === "surface"
            ? theme.surfaces.themeBasePalette.background
            : bg};
      }
    `,
)

/** Accepts a spot pair (`PURR/USDC`) too; its icon is the base token's. */
const getCoinIconName = (coin: string, isSpot = false) =>
  `${coin.split("/")[0]}${isSpot ? "_spot" : ""}`

type Props = Omit<AssetLogoProps, "src" | "alt"> & {
  coin: string
  isSpot?: boolean
}

/** Hyperliquid's own coin icon; a coin without one shows Logo's "?" fallback. */
export const PerpsCoinLogo: FC<Props> = ({ coin, isSpot, ...props }) => {
  const name = getCoinIconName(coin, isSpot)

  return (
    // Keyed so a failed icon doesn't keep the fallback after the coin changes.
    <SAssetLogo
      key={name}
      src={`https://app.hyperliquid.xyz/coins/${name}.svg`}
      alt={coin}
      bg={ICON_BG[name]}
      {...props}
    />
  )
}
