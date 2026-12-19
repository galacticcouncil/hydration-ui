import { useMoneyMarket } from "@galacticcouncil/money-market/react"
import {
  Button,
  Flex,
  LoadingButton,
  Stack,
  Text,
  ValueStats,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import Big from "big.js"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { reserveAssetId } from "@/modules/money-market/reserves/reserves"
import { LooperRewardsEarning } from "@/modules/strategies/looper/components/Rewards/LooperRewardsEarning"
import {
  LooperRewardsFrame,
  type LooperRewardsVariant,
} from "@/modules/strategies/looper/components/Rewards/LooperRewardsFrame"
import { LooperRewardsModal } from "@/modules/strategies/looper/components/Rewards/LooperRewardsModal"
import { type ClaimableRow } from "@/modules/strategies/looper/components/Rewards/LooperRewardsModalContent"
import {
  NothingClaimableError,
  useClaimLooperRewards,
  useLooperRewards,
} from "@/modules/strategies/looper/hooks/useLooperRewards"
import { mergeRewards } from "@/modules/strategies/looper/utils/rewards"
import { scaleHuman } from "@/utils/formatting"

type LooperRewardsClaimProps = {
  variant?: LooperRewardsVariant
}

export const LooperRewardsClaim: React.FC<LooperRewardsClaimProps> = ({
  variant = "inline",
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const { positions, earning, prime, primePriceUsd, primeClaim } =
    useLooperRewards()
  const { market } = useMoneyMarket()
  const claim = useClaimLooperRewards()
  const [isOpen, setIsOpen] = useState(false)

  const claimable = positions.filter(({ isClaimable }) => isClaimable)

  const rewards = mergeRewards(claimable.flatMap((p) => p.rewards))
  const isSection = variant === "section"
  const isStat = variant === "stat"
  const totalUsd = claimable.reduce((sum, { usd }) => sum + usd, 0)

  const primeHuman = (amount: bigint) =>
    prime ? scaleHuman(amount, prime.decimals) : "0"
  const primeForward = claimable.reduce(
    (sum, p) => sum + (p.prime?.forward ?? 0n),
    0n,
  )
  const primeForwardUsd = claimable
    .reduce((sum, p) => sum.plus(p.prime?.forwardUsd ?? 0), Big(0))
    .toFixed()
  const primePending = positions.reduce(
    (sum, p) => sum + (p.prime?.pending ?? 0n),
    0n,
  )
  const pendingText =
    prime && primePending > 0n
      ? t("common:distributorRewards.accrued.pendingAmount", {
          value: primeHuman(primePending),
          symbol: prime.symbol,
        })
      : undefined
  const claimableRows: ClaimableRow[] = [
    ...rewards.map((reward) => ({
      assetId: reserveAssetId(reward.rewardTokenAddress, market),
      symbol: reward.rewardTokenSymbol,
      amount: reward.amount,
      amountUsd: reward.amountUsd,
    })),
    ...(prime && primeForward > 0n
      ? [
          {
            assetId: prime.id,
            symbol: prime.symbol,
            amount: primeHuman(primeForward),
            amountUsd: primeForwardUsd,
          },
        ]
      : []),
  ]

  const action = claimable.length ? (
    <LoadingButton
      size="small"
      isLoading={claim.isPending}
      disabled={claim.isPending}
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
      claimable={claimableRows}
      claimableUsd={totalUsd}
      isClaiming={claim.isPending}
      onClaim={() => {
        setIsOpen(false)
        claim.mutate({ positions: claimable, primeClaim })
      }}
      positions={earning}
      prime={prime}
      priceUsd={primePriceUsd}
    />
  )
  const claimError = claim.error instanceof NothingClaimableError && (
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
              value={t("common:currency", { value: totalUsd })}
              bottomLabel={pendingText}
            />
          ) : (
            <Stack gap="s" align={isSection ? "flex-start" : "flex-end"}>
              <Text fs="p6" lh={1} color={getToken("text.medium")}>
                {t("looper.rewards.title")}
              </Text>
              <Text fs="p4" lh={1} fw={500}>
                {t("common:currency", { value: totalUsd })}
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
