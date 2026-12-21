import { ChevronDown, Search } from "@galacticcouncil/ui/assets/icons"
import {
  Box,
  CollapsibleContent,
  CollapsibleRoot,
  CollapsibleTrigger,
  Flex,
  Icon,
  Input,
  Separator,
  Text,
  Toggle,
  ToggleLabel,
  ToggleRoot,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import {
  HYDRATION_PARACHAIN_ID,
  isAddressValidOnHydration,
} from "@galacticcouncil/utils"
import { useAccount } from "@galacticcouncil/web3-connect"
import { useSearch } from "@tanstack/react-router"
import { FC, Fragment, ReactNode, useState } from "react"
import { useTranslation } from "react-i18next"

import { useMultichainPortfolio } from "@/api/portfolio"
import { TabItem, TabMenu } from "@/components/TabMenu"
import { TabMenuItem } from "@/components/TabMenu/TabMenuItem"
import { SortingProps } from "@/hooks/useDataTableUrlSorting"
import { useWalletBalancesSectionData } from "@/modules/portfolio/overview/Balances/WalletBalances.data"
import { useMyAssetsTableData } from "@/modules/portfolio/overview/MyAssets/MyAssetsTable.data"
import { PortfolioAssets } from "@/modules/portfolio/overview/MyAssets/PortfolioAssets"
import { PortfolioChainHeader } from "@/modules/portfolio/overview/PortfolioChainHeader"
import { PortfolioChainSection } from "@/modules/portfolio/overview/PortfolioChainSection"
import {
  SPortfolioPaper,
  SPortfolioSubsectionHeaderButton,
  SPortfolioTableWrapper,
} from "@/modules/portfolio/overview/PortfolioOverview.styled"
import { PortfolioSummary } from "@/modules/portfolio/overview/PortfolioSummary"
import { useRpcProvider } from "@/providers/rpcProvider"

export const portfolioOverviewTabs = [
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

type Props = {
  readonly searchPhrase: string
  readonly onSearchPhraseChange: (searchPhrase: string) => void
  readonly sortingProps: SortingProps
  readonly liquidityContent: ReactNode
  readonly looperContent: ReactNode
  readonly bondsContent: ReactNode
}

export const PortfolioOverview: FC<Props> = ({
  searchPhrase,
  onSearchPhraseChange,
  sortingProps,
  liquidityContent,
  looperContent,
  bondsContent,
}) => {
  const { t } = useTranslation(["wallet", "common"])

  const [showAllAssets, setShowAllAssets] = useState(false)

  const { category } = useSearch({ from: "/portfolio/" })
  const tabs = usePortfolioOverviewTabs()
  const activeTab = getVisiblePortfolioOverviewTab(category, tabs)

  const { data, hasSmallBalances, isEmpty, isLoading } =
    useMyAssetsTableData(showAllAssets)
  const { netWorth, isNetWorthLoading } = useWalletBalancesSectionData()

  const { account } = useAccount()
  const isHydrationValid = account
    ? isAddressValidOnHydration(account.rawAddress)
    : false
  const showOtherChains =
    !isHydrationValid || activeTab === "assets" || activeTab === "all"
  const { byChain } = useMultichainPortfolio(
    account ? [account.rawAddress] : [],
  )

  const sections = [
    {
      category: "assets",
      content: (
        <PortfolioAssets
          data={data}
          isEmpty={isEmpty}
          isLoading={isLoading}
          searchPhrase={searchPhrase}
          sortingProps={sortingProps}
        />
      ),
    },
    { category: "liquidity", content: liquidityContent },
    { category: "looper", content: looperContent },
    { category: "bonds", content: bondsContent },
  ] as const

  return (
    <Flex direction="column" gap="l">
      <Flex
        align={["stretch", null, "center"]}
        justify="space-between"
        gap="base"
        direction={["column", null, "row"]}
      >
        <Text as="h2" font="primary" fs="h7" fw={500}>
          {t("myAssets.title")}
        </Text>
        <Flex
          align={["stretch", null, "center"]}
          gap="l"
          direction={["column-reverse", null, "row"]}
          width={["100%", null, "auto"]}
        >
          {hasSmallBalances && (
            <ToggleRoot
              width={["100%", null, "auto"]}
              justify={["space-between", null, "flex-start"]}
            >
              <ToggleLabel>{t("myAssets.showSmallBalances")}</ToggleLabel>
              <Toggle
                checked={showAllAssets}
                onCheckedChange={() =>
                  setShowAllAssets((showAllAssets) => !showAllAssets)
                }
              />
            </ToggleRoot>
          )}
          <Input
            value={searchPhrase}
            placeholder={t("common:search.placeholder.assets")}
            iconStart={Search}
            width={["100%", null, "4xl"]}
            onChange={(e) => onSearchPhraseChange(e.target.value)}
          />
        </Flex>
      </Flex>

      <SPortfolioPaper data-all={activeTab === "all" ? "" : undefined}>
        {isHydrationValid && (
          <CollapsibleRoot defaultOpen>
            <CollapsibleTrigger asChild>
              <PortfolioChainHeader
                isExpandable
                name="Hydration"
                chainId={HYDRATION_PARACHAIN_ID}
                totalDisplay={t("common:currency", { value: netWorth })}
                replaceLogoWhenLoading={false}
                isLoading={isNetWorthLoading}
              />
            </CollapsibleTrigger>
            <CollapsibleContent
              forceMount
              animationDurationMs={400}
              sx={{ overflow: activeTab === "all" ? "clip" : "hidden" }}
            >
              <Box sx={{ minHeight: 0 }}>
                <PortfolioSummary />
                <Separator />
                <TabMenu
                  gap="base"
                  p="m"
                  horizontalEdgeOffset="xl"
                  items={tabs.map<TabItem>((category) => ({
                    to: "/portfolio/",
                    title:
                      category === "all"
                        ? t("common:all")
                        : t(`myAssets.tabs.${category}`),
                    search: { category },
                    resetScroll: false,
                  }))}
                  renderItem={(item) => (
                    <TabMenuItem
                      size="small"
                      item={item}
                      variant="muted"
                      isActive={item.search?.category === activeTab}
                    />
                  )}
                />
                <Separator />
                <SPortfolioTableWrapper
                  data-all={activeTab === "all" ? "" : undefined}
                >
                  {sections
                    .filter(
                      ({ category }) =>
                        tabs.includes(category) &&
                        (activeTab === "all" || activeTab === category),
                    )
                    .map(({ category, content }, index) => (
                      <Fragment key={category}>
                        {activeTab === "all" ? (
                          <Box as="section">
                            {index > 0 && <Separator />}
                            <CollapsibleRoot defaultOpen>
                              <CollapsibleTrigger asChild>
                                <SPortfolioSubsectionHeaderButton
                                  type="button"
                                  isExpandable
                                >
                                  <Text
                                    fs="p6"
                                    fw={600}
                                    color={getToken("text.high")}
                                  >
                                    {t(`myAssets.tabs.${category}`)}
                                  </Text>
                                  <Icon
                                    size="s"
                                    component={ChevronDown}
                                    data-chevron
                                  />
                                </SPortfolioSubsectionHeaderButton>
                              </CollapsibleTrigger>
                              <CollapsibleContent
                                forceMount
                                animationDurationMs={400}
                                sx={{ overflow: "hidden" }}
                              >
                                <Box sx={{ minHeight: 0 }}>{content}</Box>
                              </CollapsibleContent>
                            </CollapsibleRoot>
                          </Box>
                        ) : (
                          content
                        )}
                      </Fragment>
                    ))}
                </SPortfolioTableWrapper>
              </Box>
            </CollapsibleContent>
          </CollapsibleRoot>
        )}
        {showOtherChains &&
          byChain.map(
            ({
              chainKey,
              chain,
              balances,
              total,
              isLoading,
              isError,
              refetch,
            }) => (
              <PortfolioChainSection
                key={chainKey}
                chain={chain}
                balances={balances}
                total={total}
                isLoading={isLoading}
                isError={isError}
                refetch={refetch}
                searchPhrase={searchPhrase}
                sortingProps={sortingProps}
              />
            ),
          )}
      </SPortfolioPaper>
    </Flex>
  )
}
