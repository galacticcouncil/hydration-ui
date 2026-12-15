import { HOLLAR_ASSET_ID, HYDRATION_CHAIN_KEY } from "@galacticcouncil/utils"

import { NATIVE_ASSET_ID } from "@/utils/consts"

export const XC_SWAP_CONFIG = {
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
