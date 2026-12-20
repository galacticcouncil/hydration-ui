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
              if (child.key === "strategiesBil") {
                return featureFlags.bilEnabled
              }
              if (child.key === "strategiesJuicer") {
                return featureFlags.juicerEnabled
              }
              if (child.key === "strategiesHollarBonds") {
                return featureFlags.hollarBondsEnabled
              }
              if (child.key === "strategiesLooper") {
                return featureFlags.looperEnabled
              }
              return true
            }),
          }
        }

        if (item.key === "portfolio") {
          return {
            ...item,
            children: item.children?.filter(
              (child) =>
                child.key !== "portfolioLooper" || featureFlags.looperEnabled,
            ),
          }
        }

        return item
      }),
    [
      featureFlags.bilEnabled,
      featureFlags.hollarBondsEnabled,
      featureFlags.juicerEnabled,
      featureFlags.looperEnabled,
    ],
  )
}
