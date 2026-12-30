import { ChevronRight } from "@galacticcouncil/ui/assets/icons"
import {
  Flex,
  Icon,
  Skeleton,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC, ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { useRewardsDistributorAccrued } from "@/api/rewardsDistributor"
import { useDisplayAssetPrice } from "@/components/AssetPrice"
import { DistributorAccruedRewards } from "@/components/DistributorAccruedRewards/DistributorAccruedRewards"
import { SBreakdownRowButton } from "@/modules/portfolio/overview/Rewards/WalletRewardsBreakdown.styled"
import { useWalletRewardsSectionData } from "@/modules/portfolio/overview/Rewards/WalletRewardsSection.data"

type BreakdownRowProps = {
  label: string
  value: ReactNode
  isLoading?: boolean
  onClick?: () => void
}

export const BreakdownRow: FC<BreakdownRowProps> = ({
  label,
  value,
  isLoading,
  onClick,
}) => {
  const row = (
    <Flex justify="space-between" align="center" gap="l">
      <Text fs="p6" fw={500} lh={1.4} color={getToken("text.medium")}>
        {label}
      </Text>
      {isLoading ? (
        <Skeleton width="4rem" height="1em" />
      ) : (
        <Flex align="center" gap="xs">
          <Text fs="p6" fw={600} lh={1.4} color={getToken("text.high")}>
            {value}
          </Text>
          {onClick && (
            <Icon
              size="xs"
              component={ChevronRight}
              color={getToken("text.medium")}
            />
          )}
        </Flex>
      )}
    </Flex>
  )

  return onClick ? (
    <SBreakdownRowButton type="button" onClick={onClick}>
      {row}
    </SBreakdownRowButton>
  ) : (
    row
  )
}

export const WalletRewardsBreakdown: FC = () => {
  const { t } = useTranslation("wallet")

  const { incentives, farming, referral } = useWalletRewardsSectionData()
  const distributorAccrued = useRewardsDistributorAccrued()

  const [incentivesDisplay, { isLoading: incentivesLoading }] =
    useDisplayAssetPrice(incentives.assetId, incentives.value)

  const [farmingDisplay, { isLoading: farmingLoading }] = useDisplayAssetPrice(
    farming.assetId,
    farming.value,
  )

  const [referralsDisplay, { isLoading: referralLoading }] =
    useDisplayAssetPrice(referral.assetId, referral.value)

  return (
    <Stack gap="s">
      <BreakdownRow
        label={t("rewards.incentives")}
        value={incentivesDisplay}
        isLoading={incentives.loading || incentivesLoading}
      />
      {/* not claimable yet, so not in the value above; colored as the labels */}
      <DistributorAccruedRewards
        stages={distributorAccrued.stages}
        symbol={distributorAccrued.symbol}
        color={getToken("text.medium")}
      />
      <BreakdownRow
        label={t("rewards.farmingRewards")}
        value={farmingDisplay}
        isLoading={farming.loading || farmingLoading}
      />
      <BreakdownRow
        label={t("rewards.referrals")}
        value={referralsDisplay}
        isLoading={referral.loading || referralLoading}
      />
    </Stack>
  )
}
