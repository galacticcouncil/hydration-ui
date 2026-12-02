import { HOLLAR_ASSET_ID, HYDRATION_CHAIN_KEY } from "@galacticcouncil/utils"

import { NATIVE_ASSET_ID } from "@/utils/consts"

export const XC_SWAP_CONFIG = {
  receiver: "0x2173f6ece25768e7efc5199f70f8783d88ba63c8",
  defaults: {
    source: {
      chainKey: HYDRATION_CHAIN_KEY,
      assetId: HOLLAR_ASSET_ID,
    },
    destination: {
      chainKey: HYDRATION_CHAIN_KEY,
      assetId: NATIVE_ASSET_ID,
    },
  },
} as const
