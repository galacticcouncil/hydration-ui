import {
  BtcAddr,
  NearAddr,
  toNearAccountId,
  ZecAddr,
} from "@galacticcouncil/utils"

import { XcPlatform } from "@/utils/trade"

export const addressValidatorForPlatform = (
  platform: XcPlatform,
): ((addr: string) => boolean) => {
  switch (platform) {
    case "near":
      return NearAddr.isValid
    case "zec":
      return ZecAddr.isValid
    case "btc":
      return BtcAddr.isValid
    case "hydration":
      return () => true
  }
}

export const normalizeAddressForPlatform = (
  platform: XcPlatform,
  addr: string,
): string => {
  switch (platform) {
    case "near":
      return toNearAccountId(addr)
    case "btc":
      // QR codes carry all-caps bech32, which the router refuses
      return /^\s*BC1[^a-z]*$/.test(addr) ? addr.toLowerCase() : addr
    default:
      return addr
  }
}
