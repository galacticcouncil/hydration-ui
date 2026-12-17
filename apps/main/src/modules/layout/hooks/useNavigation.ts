import { useMemo } from "react"

import { NAVIGATION, NavigationItem } from "@/config/navigation"
import { useRpcProvider } from "@/providers/rpcProvider"

export const useNavigation = (): NavigationItem[] => {
  const { featureFlags } = useRpcProvider()

  return useMemo(
    () =>
      NAVIGATION.filter((item) => item.enabled !== false).map((item) => {
        if (item.key === "strategies") {
          return {
            ...item,
            children: item.children?.filter((child) => {
              if (child.key === "strategiesHodlar") {
                return featureFlags.hodlarEnabled
              }
              if (child.key === "strategiesBil") {
                return featureFlags.bilEnabled
              }
              if (child.key === "strategiesJuicer") {
                return featureFlags.juicerEnabled
              }
              if (child.key === "strategiesHollarBonds") {
                return featureFlags.hollarBondsEnabled
              }
              return true
            }),
          }
        }

        return item
      }),
    [
      featureFlags.bilEnabled,
      featureFlags.hodlarEnabled,
      featureFlags.hollarBondsEnabled,
      featureFlags.juicerEnabled,
    ],
  )
}
