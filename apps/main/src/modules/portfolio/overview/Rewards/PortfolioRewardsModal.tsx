import {
  LoadingButton,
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

import { AuthorizedAction } from "@/components/AuthorizedAction/AuthorizedAction"
import {
  BreakdownRow,
  WalletRewardsBreakdown,
} from "@/modules/portfolio/overview/Rewards/WalletRewardsBreakdown"
import { LooperRewardsModalContent } from "@/modules/strategies/looper/components/Rewards/LooperRewardsModalContent"
import {
  NothingClaimableError,
  type useLooperRewardsClaim,
} from "@/modules/strategies/looper/hooks/useLooperRewards"

export type PortfolioRewardsTab = "overview" | "looper"

type PortfolioRewardsModalProps = {
  tab: PortfolioRewardsTab | null
  onTabChange: (tab: PortfolioRewardsTab | null) => void
  claimAll: {
    isEmpty: boolean
    isLoading: boolean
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

  const claimLooper = () => {
    if (!looper) return

    onTabChange(null)
    looper.claim({
      onError: (error) => {
        if (error instanceof NothingClaimableError) onTabChange("looper")
      },
    })
  }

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
            <Stack gap="l">
              <Stack gap="s">
                <WalletRewardsBreakdown />
                {looper && (
                  <BreakdownRow
                    label={t("rewards.looper")}
                    value={t("common:currency", {
                      value: looper.claimableUsd,
                    })}
                    onClick={() => onTabChange("looper")}
                  />
                )}
              </Stack>
              <AuthorizedAction size="large" width="100%">
                <LoadingButton
                  width="100%"
                  size="large"
                  isLoading={claimAll.isClaiming}
                  disabled={claimAll.isEmpty || claimAll.isClaiming}
                  onClick={() => {
                    onTabChange(null)
                    claimAll.claim()
                  }}
                >
                  {claimAll.isEmpty && !claimAll.isLoading
                    ? t("rewards.claim.empty")
                    : t("rewards.claim")}
                </LoadingButton>
              </AuthorizedAction>
              {looper && (
                <Text fs="p6" color={getToken("text.medium")}>
                  {t("rewards.claim.looperSeparately")}
                </Text>
              )}
            </Stack>
          )}
        </Stack>
      </ModalBody>
    </Modal>
  )
}
