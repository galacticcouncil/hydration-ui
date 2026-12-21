import {
  Flex,
  LoadingButton,
  ModalContentDivider,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import Big from "big.js"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { useRewardsDistributorAccrued } from "@/api/rewardsDistributor"
import { useDisplayAssetPrice } from "@/components/AssetPrice"
import { AuthorizedAction } from "@/components/AuthorizedAction/AuthorizedAction"
import { RewardsModalAccrued } from "@/modules/money-market/rewards/RewardsModalAccrued"
import { RewardsModalRow } from "@/modules/money-market/rewards/RewardsModalRow"
import { useWalletRewardsClaimSources } from "@/modules/portfolio/overview/Rewards/WalletRewardsSection.claim"
import { useWalletRewardsSectionData } from "@/modules/portfolio/overview/Rewards/WalletRewardsSection.data"
import { useAssets } from "@/providers/assetsProvider"

type PortfolioRewardsOverviewProps = {
  isClaiming: boolean
  onClaim: () => void
}

/** What the wallet's claim collects, one row a source, as the money market's rewards window lists them. */
export const PortfolioRewardsOverview: FC<PortfolioRewardsOverviewProps> = ({
  isClaiming,
  onClaim,
}) => {
  const { t } = useTranslation(["wallet", "common", "borrow"])
  const { native } = useAssets()
  const { incentives, farming, referral, isEmpty, isLoading } =
    useWalletRewardsSectionData()
  const accrued = useRewardsDistributorAccrued()
  const sources = useWalletRewardsClaimSources()
  const [, { price: referralUsd }] = useDisplayAssetPrice(
    referral.assetId,
    referral.value,
  )

  const showIncentives = !incentives.isEmpty || accrued.stages.length > 0

  const totalUsd = Big(incentives.isEmpty ? 0 : incentives.value)
    .plus(farming.isEmpty ? 0 : farming.value)
    .plus(referral.isEmpty ? 0 : referralUsd || 0)

  return (
    <Stack separated separator={<ModalContentDivider />} gap="l">
      {!isEmpty && (
        <Flex justify="space-between" gap="m">
          <Text fs="p6" fw={500} color={getToken("text.low")}>
            {t("common:source")}
          </Text>
          <Text fs="p6" fw={500} color={getToken("text.low")}>
            {t("common:balance")}
          </Text>
        </Flex>
      )}
      {showIncentives && (
        <Stack gap="s">
          <RewardsModalRow
            assetId={incentives.assetIds}
            label={t("rewards.incentives")}
            amount={String(incentives.isEmpty ? 0 : incentives.value)}
          />
          <RewardsModalAccrued
            stages={accrued.stages}
            symbol={accrued.symbol}
          />
        </Stack>
      )}
      {!farming.isEmpty && (
        <RewardsModalRow
          assetId={farming.assetIds}
          label={t("rewards.farmingRewards")}
          amount={farming.value}
        />
      )}
      {!referral.isEmpty && (
        <RewardsModalRow
          assetId={referral.assetId}
          label={t("rewards.referrals")}
          symbol={native.symbol}
          amount={referral.value}
          amountUsd={referralUsd}
        />
      )}
      {!isEmpty && (
        <Flex justify="space-between" align="center" gap="m">
          <Text fs="p3" color={getToken("text.medium")}>
            {t("borrow:summary.totalWorth")}
          </Text>
          <Text fs="p3" fw={600}>
            {t("common:currency", {
              value: totalUsd.toString(),
              maximumFractionDigits: 2,
            })}
          </Text>
        </Flex>
      )}
      <Stack gap="s">
        <AuthorizedAction size="large" width="100%">
          <LoadingButton
            width="100%"
            size="large"
            isLoading={isClaiming}
            disabled={isEmpty || isClaiming}
            onClick={onClaim}
          >
            {sources
              ? t("rewards.claim", { sources })
              : isLoading
                ? t("common:claim")
                : t("rewards.claim.empty")}
          </LoadingButton>
        </AuthorizedAction>
        <Text fs="p6" align="center" color={getToken("text.low")}>
          {t("rewards.claim.description")}
        </Text>
      </Stack>
    </Stack>
  )
}
