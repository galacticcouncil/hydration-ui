import { Text, TextButton } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { LooperRewardsClaimModal } from "@/modules/strategies/looper/components/Rewards/LooperRewardsClaimModal"
import { useLooperRewardsClaim } from "@/modules/strategies/looper/hooks/useLooperRewards"

export const LooperRewardsClaimLink: React.FC = () => {
  const { t } = useTranslation(["strategies", "common"])
  const rewards = useLooperRewardsClaim()
  const [isOpen, setIsOpen] = useState(false)

  if (!rewards.claimable.length && !rewards.earning.length) return null

  return (
    <>
      <TextButton variant="underline" onClick={() => setIsOpen(true)}>
        {rewards.claimable.length ? t("common:claim") : t("common:details")}
      </TextButton>
      {rewards.isNothingClaimable && (
        <Text role="alert" fs="p6" color={getToken("accents.alertAlt.primary")}>
          {t("looper.rewards.notClaimable")}
        </Text>
      )}
      <LooperRewardsClaimModal
        rewards={rewards}
        open={isOpen}
        onOpenChange={setIsOpen}
      />
    </>
  )
}
