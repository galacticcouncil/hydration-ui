import { useMoneyMarket } from "@galacticcouncil/money-market/react"
import { getAddressFromAssetId, PRIME_ASSET_ID } from "@galacticcouncil/utils"
import { useQuery } from "@tanstack/react-query"
import { type Hex } from "viem"

import { ENV } from "@/config/env"
import { positionActivityQuery } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import {
  type ClosedLooperPositionRow,
  type LooperPositionRow,
} from "@/modules/strategies/looper/utils/positions"
import { useAssets } from "@/providers/assetsProvider"
import { useRpcProvider } from "@/providers/rpcProvider"

const PRIME_ADDRESS = getAddressFromAssetId(PRIME_ASSET_ID) as Hex

export const usePositionActivity = (
  row: LooperPositionRow | ClosedLooperPositionRow,
  enabled = true,
) => {
  const { evm, isReady } = useRpcProvider()
  const { market } = useMoneyMarket()
  const { getAssetWithFallback } = useAssets()
  const distributor = ENV.VITE_REWARDS_DISTRIBUTOR_ADDRESS
  const isRowLoading = "isPnlLoading" in row ? row.isPnlLoading : row.isLoading

  const { data, isPending, isLoadingError, refetch } = useQuery({
    ...positionActivityQuery(
      evm,
      row.position,
      market.addresses,
      row.collateral.decimals,
      distributor
        ? {
            distributor,
            prime: PRIME_ADDRESS,
            decimals: getAssetWithFallback(PRIME_ASSET_ID).decimals,
          }
        : null,
    ),
    enabled: enabled && isReady && !isRowLoading,
  })

  return {
    data,
    // unlike TanStack's isLoading, isPending is also true while the query is disabled
    isLoading: isPending,
    // a refetch that fails keeps the rows
    isError: isLoadingError,
    refetch,
  }
}
