import { useRpcProvider } from "@/providers/rpcProvider"

const portfolioOverviewTabs = [
  "all",
  "assets",
  "liquidity",
  "looper",
  "bonds",
] as const

type PortfolioOverviewTab = (typeof portfolioOverviewTabs)[number]

export const usePortfolioOverviewTabs = () => {
  const { featureFlags } = useRpcProvider()

  return portfolioOverviewTabs.filter(
    (category) => category !== "looper" || featureFlags.looperEnabled,
  )
}

export const getVisiblePortfolioOverviewTab = (
  category: PortfolioOverviewTab,
  tabs: ReadonlyArray<PortfolioOverviewTab>,
): PortfolioOverviewTab => (tabs.includes(category) ? category : "assets")
