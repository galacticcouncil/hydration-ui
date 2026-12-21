import {
  Button,
  Flex,
  LoadingButton,
  Stack,
  Text,
  ValueStats,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { LooperRewardsEarning } from "@/modules/strategies/looper/components/Rewards/LooperRewardsEarning"
import {
  LooperRewardsFrame,
  type LooperRewardsVariant,
} from "@/modules/strategies/looper/components/Rewards/LooperRewardsFrame"
import { LooperRewardsModal } from "@/modules/strategies/looper/components/Rewards/LooperRewardsModal"
import {
  NothingClaimableError,
  useLooperRewardsClaim,
} from "@/modules/strategies/looper/hooks/useLooperRewards"
import { scaleHuman } from "@/utils/formatting"

type LooperRewardsClaimProps = {
  variant?: LooperRewardsVariant
}

export const LooperRewardsClaim: React.FC<LooperRewardsClaimProps> = ({
  variant = "inline",
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const {
    positions,
    earning,
    prime,
    primePriceUsd,
    claimable,
    rows,
    claimableUsd,
    primePending,
    isClaiming,
    isNothingClaimable,
    claim,
  } = useLooperRewardsClaim()
  const [isOpen, setIsOpen] = useState(false)

  const isSection = variant === "section"
  const isStat = variant === "stat"

  const pendingText =
    prime && primePending > 0n
      ? t("common:distributorRewards.accrued.pendingAmount", {
          value: scaleHuman(primePending, prime.decimals),
          symbol: prime.symbol,
        })
      : undefined

  const action = claimable.length ? (
    <LoadingButton
      size="small"
      isLoading={isClaiming}
      disabled={isClaiming}
      onClick={() => setIsOpen(true)}
    >
      {t("common:claim")}
    </LoadingButton>
  ) : (
    <Button size="small" variant="secondary" onClick={() => setIsOpen(true)}>
      {t("common:details")}
    </Button>
  )
  const modal = (
    <LooperRewardsModal
      open={isOpen}
      onOpenChange={setIsOpen}
      claimable={rows}
      claimableUsd={claimableUsd}
      isClaiming={isClaiming}
      onClaim={() =>
        claim({
          onSuccess: () => setIsOpen(false),
          onError: (error) => {
            if (error instanceof NothingClaimableError) setIsOpen(false)
          },
        })
      }
      positions={earning}
      prime={prime}
      priceUsd={primePriceUsd}
    />
  )
  const claimError = isNothingClaimable && (
    <Text
      role="alert"
      fs="p6"
      align={isSection || isStat ? "left" : "right"}
      color={getToken("accents.alertAlt.primary")}
    >
      {t("looper.rewards.notClaimable")}
    </Text>
  )

  if (prime && earning.length) {
    return (
      <LooperRewardsEarning
        variant={variant}
        positions={earning}
        prime={prime}
        priceUsd={primePriceUsd}
        action={action}
      >
        {claimError}
        {modal}
      </LooperRewardsEarning>
    )
  }
  if (!positions.length) return null

  return (
    <LooperRewardsFrame variant={variant}>
      <Stack gap="s">
        <Flex
          align="center"
          justify={isSection || isStat ? "space-between" : "flex-end"}
          gap="m"
        >
          {isStat ? (
            <ValueStats
              wrap
              size="small"
              label={t("looper.rewards.title")}
              value={t("common:currency", { value: claimableUsd })}
              bottomLabel={pendingText}
            />
          ) : (
            <Stack gap="s" align={isSection ? "flex-start" : "flex-end"}>
              <Text fs="p6" lh={1} color={getToken("text.medium")}>
                {t("looper.rewards.title")}
              </Text>
              <Text fs="p4" lh={1} fw={500}>
                {t("common:currency", { value: claimableUsd })}
              </Text>
              {pendingText && (
                <Text fs="p6" lh={1} color={getToken("text.low")}>
                  {pendingText}
                </Text>
              )}
            </Stack>
          )}
          {action}
        </Flex>
        {!claimable.length && (
          <Text
            fs="p6"
            align={isSection || isStat ? "left" : "right"}
            color={getToken("text.medium")}
          >
            {t("looper.rewards.nothingClaimable")}
          </Text>
        )}
        {claimError}
        {modal}
      </Stack>
    </LooperRewardsFrame>
  )
}
