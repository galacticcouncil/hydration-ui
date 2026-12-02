import { TAssetData } from "@/api/assets"
import { TradeType } from "@/api/trade"
import { XcPlatform } from "@/utils/trade"

export type XcAsset = {
  key: string
  symbol: string
  decimals: number
  chain: string
  /** Hydration runtime asset id (Hydration assets only). */
  id?: number
  /** ERC-20 precompile address on Hydration EVM (Hydration assets only). */
  address?: `0x${string}`
  /** Destination asset id (e.g. `nep141:wrap.near`). */
  oneClickId?: string
  name: string
  logo: string
  balance?: string
  balanceUsd?: string
  /** Destination without a live price; listed but not selectable */
  isUnavailable?: boolean
}

export type XcChain = {
  key: string
  name: string
  platform: XcPlatform
  logo: string
  addressValidator: (addr: string) => boolean
}

export type XcChainAssetPair = {
  chain: XcChain
  asset: XcAsset
}

export type SwapSubmitValues = {
  sellAsset: TAssetData | null
  sellAmount: string
  buyAsset: TAssetData | null
  buyAmount: string
  type: TradeType
  isSingleTrade: boolean
}
