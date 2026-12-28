import {
  Modal,
  ModalBody,
  ModalContentDivider,
  ModalHeader,
  Stack,
  Text,
  ToggleGroup,
  ToggleGroupItem,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { PortfolioRewardsOverview } from "@/modules/portfolio/overview/Rewards/PortfolioRewardsOverview"
import { LooperRewardsModalContent } from "@/modules/strategies/looper/components/Rewards/LooperRewardsModalContent"
import { type useLooperRewardsClaim } from "@/modules/strategies/looper/hooks/useLooperRewards"

export type PortfolioRewardsTab = "overview" | "looper"

type PortfolioRewardsModalProps = {
  tab: PortfolioRewardsTab | null
  onTabChange: (tab: PortfolioRewardsTab | null) => void
  claimAll: {
    isClaiming: boolean
    claim: () => void
  }
  looper?: ReturnType<typeof useLooperRewardsClaim>
}

export const PortfolioRewardsModal: FC<PortfolioRewardsModalProps> = ({
  tab,
  onTabChange,
  claimAll,
  looper,
}) => {
  const { t } = useTranslation(["wallet", "common", "strategies"])

  const activeTab = looper ? tab : "overview"

  const claimLooper = () =>
    looper?.claim({ onSuccess: () => onTabChange(null) })

  return (
    <Modal
      open={tab !== null}
      onOpenChange={(open) => !open && onTabChange(null)}
    >
      <ModalHeader title={t("rewards.title")} />
      <ModalBody>
        <Stack separated separator={<ModalContentDivider />} gap="l">
          {looper && (
            <ToggleGroup<PortfolioRewardsTab>
              type="single"
              fullWidth
              value={activeTab ?? "overview"}
              onValueChange={(value) => value && onTabChange(value)}
            >
              <ToggleGroupItem value="overview">
                {t("rewards.modal.tab.overview")}
              </ToggleGroupItem>
              <ToggleGroupItem value="looper">
                {t("rewards.modal.tab.looper")}
              </ToggleGroupItem>
            </ToggleGroup>
          )}
          {looper && activeTab === "looper" ? (
            <Stack gap="l">
              <LooperRewardsModalContent
                claimable={looper.rows}
                claimableUsd={looper.claimableUsd}
                isClaiming={looper.isClaiming}
                onClaim={claimLooper}
                positions={looper.earning}
                prime={looper.prime}
                priceUsd={looper.primePriceUsd}
                hasBlockedPrime={looper.hasBlockedPrime}
              />
              {looper.isNothingClaimable && (
                <Text
                  role="alert"
                  fs="p6"
                  color={getToken("accents.alertAlt.primary")}
                >
                  {t("strategies:looper.rewards.notClaimable")}
                </Text>
              )}
            </Stack>
          ) : (
            <PortfolioRewardsOverview
              isClaiming={claimAll.isClaiming}
              onClaim={claimAll.claim}
            />
          )}
        </Stack>
      </ModalBody>
    </Modal>
  )
}
