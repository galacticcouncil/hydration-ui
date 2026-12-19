import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { formatUnits } from "viem"

import { LOOPER_FACTORY_ABI } from "@/modules/strategies/looper/config/abi"
import { LOOPER_QUERY_KEY_PREFIX } from "@/modules/strategies/looper/config/constants"
import {
  LOOPER_FACTORY,
  type LooperPair,
} from "@/modules/strategies/looper/config/pairs"
import { getSliderMaxLeverage } from "@/modules/strategies/looper/utils/projection"
import { useRpcProvider } from "@/providers/rpcProvider"

// `open` reverts LeverageTooHigh above the factory's own cap.
export const useFactoryMaxLeverage = (pair: LooperPair) => {
  const { evm, isReady } = useRpcProvider()

  return useQuery({
    queryKey: [LOOPER_QUERY_KEY_PREFIX, "maxLeverage", pair.slug],
    queryFn: async () => {
      const wad = await evm.readContract({
        address: LOOPER_FACTORY,
        abi: LOOPER_FACTORY_ABI,
        functionName: "maxLeverage",
        args: [pair.collateral, pair.eMode, pair.minHf],
      })
      return getSliderMaxLeverage(Number(formatUnits(wad, 18)))
    },
    enabled: isReady,
    retry: false,
    placeholderData: keepPreviousData,
  })
}
