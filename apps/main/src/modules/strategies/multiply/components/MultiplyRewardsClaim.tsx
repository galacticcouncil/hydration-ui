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
import { MultiplyRewardsEarning } from "@/modules/strategies/multiply/components/MultiplyRewardsEarning"
import {
  MultiplyRewardsFrame,
  type MultiplyRewardsVariant,
} from "@/modules/strategies/multiply/components/MultiplyRewardsFrame"
import { MultiplyRewardsModal } from "@/modules/strategies/multiply/components/MultiplyRewardsModal"
import { type ClaimableRow } from "@/modules/strategies/multiply/components/MultiplyRewardsModalContent"
import {
  NothingClaimableError,
  useClaimMultiplyRewards,
  useMultiplyRewards,
} from "@/modules/strategies/multiply/hooks/useMultiplyRewards"
import { mergeRewards } from "@/modules/strategies/multiply/utils/rewards"
import { scaleHuman } from "@/utils/formatting"

type MultiplyRewardsClaimProps = {
  variant?: MultiplyRewardsVariant
}

// The rewards of open and closed positions alike, claimed together.
export const MultiplyRewardsClaim: React.FC<MultiplyRewardsClaimProps> = ({
  variant = "inline",
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const { positions, earning, prime, primePriceUsd, primeClaim } =
    useMultiplyRewards()
  const { market } = useMoneyMarket()
  // here and not in the modal, which closes on a claim
  const claim = useClaimMultiplyRewards()
  const [isOpen, setIsOpen] = useState(false)

  // listed with PRIME on its way only, such a position has nothing to claim yet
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
    <MultiplyRewardsModal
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
      {t("multiply.rewards.notClaimable")}
    </Text>
  )

  if (prime && earning.length) {
    return (
      <MultiplyRewardsEarning
        variant={variant}
        positions={earning}
        prime={prime}
        priceUsd={primePriceUsd}
        action={action}
      >
        {claimError}
        {modal}
      </MultiplyRewardsEarning>
    )
  }
  if (!positions.length) return null

  return (
    <MultiplyRewardsFrame variant={variant}>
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
              label={t("multiply.rewards.title")}
              value={t("common:currency", { value: totalUsd })}
              bottomLabel={pendingText}
            />
          ) : (
            <Stack gap="s" align={isSection ? "flex-start" : "flex-end"}>
              <Text fs="p6" lh={1} color={getToken("text.medium")}>
                {t("multiply.rewards.title")}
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
            {t("multiply.rewards.nothingClaimable")}
          </Text>
        )}
        {claimError}
        {modal}
      </Stack>
    </MultiplyRewardsFrame>
  )
}
