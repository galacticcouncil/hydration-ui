import {
  Flex,
  Stack,
  Tooltip,
  ValueStats,
} from "@galacticcouncil/ui/components"
import { isMobileDevice } from "@galacticcouncil/utils"
import Big from "big.js"
import { FC, memo, ReactNode, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { useDisplayAssetPrice } from "@/components/AssetPrice"
import { useWalletBalancesSectionData } from "@/modules/portfolio/overview/Balances/WalletBalances.data"
import {
  SPortfolioClaimButton,
  SPortfolioOverviewStat,
} from "@/modules/portfolio/overview/PortfolioOverview.styled"
import { PortfolioStats } from "@/modules/portfolio/overview/PortfolioStats"
import {
  PortfolioRewardsModal,
  type PortfolioRewardsTab,
} from "@/modules/portfolio/overview/Rewards/PortfolioRewardsModal"
import {
  BreakdownRow,
  WalletRewardsBreakdown,
} from "@/modules/portfolio/overview/Rewards/WalletRewardsBreakdown"
import { useClaimAllWalletRewards } from "@/modules/portfolio/overview/Rewards/WalletRewardsSection.claim"
import { useWalletRewardsSectionData } from "@/modules/portfolio/overview/Rewards/WalletRewardsSection.data"
import { useLooperRewardsClaim } from "@/modules/strategies/looper/hooks/useLooperRewards"
import { useRpcProvider } from "@/providers/rpcProvider"

type MarketValues = { main: string; giga: string; bil: string }

const MarketBreakdownTooltipContent: FC<{ values: MarketValues }> = ({
  values,
}) => {
  const { t } = useTranslation(["wallet", "common"])

  return (
    <Stack gap="s">
      {(Object.keys(values) as Array<keyof MarketValues>)
        .filter((market) => Big(values[market]).gt(0))
        .map((market) => (
          <BreakdownRow
            key={market}
            label={t(`myAssets.market.${market}`)}
            value={t("common:currency", { value: values[market] })}
          />
        ))}
    </Stack>
  )
}

const getMarketBreakdownTooltip = (values: MarketValues) =>
  Object.values(values).filter((value) => Big(value).gt(0)).length > 1 ? (
    <MarketBreakdownTooltipContent values={values} />
  ) : undefined

export const PortfolioSummary: FC = memo(() => {
  const { t } = useTranslation(["wallet", "common"])

  const {
    netWorth,
    isNetWorthLoading,
    isNetWorthMissingLooper,
    looper,
    assets,
    isAssetsLoading,
    liquidity,
    isLiquidityLoading,
    borrow,
    isBorrowLoading,
    supply,
    borrowByMarket,
    supplyByMarket,
  } = useWalletBalancesSectionData()

  const { featureFlags } = useRpcProvider()
  const rewards = useWalletRewardsSectionData()
  const claimAll = useClaimAllWalletRewards()
  const looperRewards = useLooperRewardsClaim()
  const [rewardsTab, setRewardsTab] = useState<PortfolioRewardsTab | null>(null)

  const looperClaimableUsd = featureFlags.looperEnabled
    ? looperRewards.claimableUsd
    : 0
  const isLooperClaimable =
    featureFlags.looperEnabled && looperRewards.claimable.length > 0
  const hasLooperRewards =
    featureFlags.looperEnabled &&
    (looperRewards.positions.length > 0 ||
      (!!looperRewards.prime && looperRewards.earning.length > 0))

  const [, { price: referralUsd, isLoading: referralPriceLoading }] =
    useDisplayAssetPrice(rewards.referral.assetId, rewards.referral.value)

  const claimableRewards = useMemo(
    () =>
      Big(rewards.incentives.value || 0)
        .plus(rewards.farming.value || 0)
        .plus(referralUsd || 0)
        .plus(looperClaimableUsd)
        .toString(),
    [
      looperClaimableUsd,
      referralUsd,
      rewards.farming.value,
      rewards.incentives.value,
    ],
  )

  const isClaimableRewardsLoading = rewards.isLoading || referralPriceLoading
  const showBorrow = isBorrowLoading || (!!borrow && !Big(borrow).eq(0))
  const showSupply = isBorrowLoading || (!!supply && !Big(supply).eq(0))

  const showLooper =
    !looper.isLoading && (looper.hasPositions || looper.netValueUsd === null)

  const stats: Array<{
    label: string
    value: string
    bottomLabel?: string
    isLoading: boolean
    cta?: ReactNode
    tooltip?: ReactNode
  }> = [
    {
      label: t("balances.header.netWorth"),
      value: t("common:currency", { value: netWorth }),
      isLoading: isNetWorthLoading,
      ...(isNetWorthMissingLooper && {
        bottomLabel: t("balances.header.netWorth.looperMissing"),
        tooltip: t("balances.header.netWorth.looperMissing.description"),
      }),
    },
    {
      label: t("balances.header.assets"),
      value: t("common:currency", { value: assets }),
      isLoading: isAssetsLoading,
    },
    ...(showBorrow
      ? [
          {
            label: t("myAssets.totalBorrow"),
            value: t("common:currency", { value: borrow }),
            isLoading: isBorrowLoading,
            tooltip: getMarketBreakdownTooltip(borrowByMarket),
          },
        ]
      : []),
    ...(showSupply
      ? [
          {
            label: t("myAssets.totalSupply"),
            value: t("common:currency", { value: supply }),
            isLoading: isBorrowLoading,
            tooltip: getMarketBreakdownTooltip(supplyByMarket),
          },
        ]
      : []),
    {
      label: t("balances.header.liquidity"),
      value: t("common:currency", { value: liquidity }),
      isLoading: isLiquidityLoading,
    },
    ...(showLooper
      ? [
          {
            label: t("balances.header.looper"),
            value:
              looper.netValueUsd === null
                ? t("common:notAvailable")
                : t("common:currency", { value: looper.netValueUsd }),
            isLoading: false,
          },
        ]
      : []),
    {
      label: t("myAssets.claimableRewards"),
      value: t("common:currency", { value: claimableRewards }),
      isLoading: isClaimableRewardsLoading,
      tooltip: (
        <Stack gap="s">
          <WalletRewardsBreakdown />
          {featureFlags.looperEnabled && (
            <BreakdownRow
              label={t("rewards.looper")}
              value={t("common:currency", { value: looperClaimableUsd })}
            />
          )}
        </Stack>
      ),
      cta: (
        <SPortfolioClaimButton
          isLoading={claimAll.isPending || looperRewards.isClaiming}
          disabled={
            isClaimableRewardsLoading ||
            claimAll.isPending ||
            looperRewards.isClaiming ||
            (rewards.isEmpty && !isLooperClaimable)
          }
          onClick={() =>
            setRewardsTab(
              rewards.isEmpty && isLooperClaimable ? "looper" : "overview",
            )
          }
        >
          {t("myAssets.claim")}
        </SPortfolioClaimButton>
      ),
    },
  ]

  return (
    <>
      <PortfolioStats count={stats.length}>
        {stats.map(({ cta, tooltip, ...stat }, index) => {
          const isLast = index === stats.length - 1

          return (
            <Tooltip
              key={stat.label}
              asChild
              side="top"
              align="start"
              text={!isMobileDevice() && !stat.isLoading && tooltip}
            >
              <SPortfolioOverviewStat>
                {cta ? (
                  <Flex
                    align="center"
                    justify={isLast ? "flex-end" : "flex-start"}
                    gap="base"
                    width="100%"
                  >
                    <ValueStats
                      wrap
                      align={isLast ? "right" : "left"}
                      size="small"
                      label={stat.label}
                      value={stat.value}
                      isLoading={stat.isLoading}
                    />
                    {cta}
                  </Flex>
                ) : (
                  <ValueStats
                    wrap
                    size="small"
                    align={isLast ? "right" : "left"}
                    label={stat.label}
                    value={stat.value}
                    bottomLabel={stat.bottomLabel}
                    isLoading={stat.isLoading}
                  />
                )}
              </SPortfolioOverviewStat>
            </Tooltip>
          )
        })}
      </PortfolioStats>
      <PortfolioRewardsModal
        tab={rewardsTab}
        onTabChange={setRewardsTab}
        claimAll={{
          isClaiming: claimAll.isPending,
          claim: () =>
            claimAll.mutate(undefined, {
              onSuccess: () => setRewardsTab(null),
            }),
        }}
        looper={hasLooperRewards ? looperRewards : undefined}
      />
    </>
  )
})

PortfolioSummary.displayName = "PortfolioSummary"
