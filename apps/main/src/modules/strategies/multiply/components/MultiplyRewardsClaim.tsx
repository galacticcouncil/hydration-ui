import { useMoneyMarket } from "@galacticcouncil/money-market/react"
import {
  Button,
  Flex,
  LoadingButton,
  Paper,
  Stack,
  Text,
  ValueStats,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import Big from "big.js"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { reserveAssetId } from "@/modules/money-market/reserves/reserves"
import { MultiplyRewardsModal } from "@/modules/strategies/multiply/components/MultiplyRewardsModal"
import {
  type ClaimableRow,
  type EarningPosition,
} from "@/modules/strategies/multiply/components/MultiplyRewardsModalContent"
import {
  NothingClaimableError,
  useClaimMultiplyRewards,
  useMultiplyRewards,
} from "@/modules/strategies/multiply/hooks/useMultiplyRewards"
import { mergeRewards } from "@/modules/strategies/multiply/utils/rewards"
import { scaleHuman } from "@/utils/formatting"

type Props = {
  variant?: "inline" | "section" | "stat"
}

// The rewards of open and closed positions alike, claimed together.
export const MultiplyRewardsClaim: React.FC<Props> = ({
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
      {t("multiply.rewards.earning.details")}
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

  const content = (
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
  )

  return wrap(variant, content)
}

const wrap = (variant: Props["variant"], content: React.ReactElement) => {
  if (variant === "section") return <Paper p="l">{content}</Paper>
  // its own grid cell, so the summary has no empty one without rewards
  if (variant === "stat") return <div>{content}</div>
  return content
}

type EarningProps = Props & {
  action: React.ReactNode
  children?: React.ReactNode
  positions: EarningPosition[]
  prime: { symbol: string; decimals: number }
  priceUsd: string | undefined
}

// What the positions earn a day, each one in the modal.
const MultiplyRewardsEarning: React.FC<EarningProps> = ({
  variant = "inline",
  action,
  children,
  positions,
  prime,
  priceUsd,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const isLeft = variant === "section" || variant === "stat"

  const daily = positions.reduce(
    (sum, p) => sum + (p.prime?.accruingToday ?? 0n),
    0n,
  )
  const dailyHuman = scaleHuman(daily, prime.decimals)
  const value =
    daily === 0n
      ? t("multiply.rewards.earning.pending")
      : priceUsd
        ? t("multiply.rewards.earning.usdPerDay", {
            value: Big(dailyHuman).times(priceUsd).toFixed(),
          })
        : t("multiply.rewards.prime.perDay", {
            value: dailyHuman,
            symbol: prime.symbol,
          })

  return wrap(
    variant,
    <Stack gap="s">
      <Flex
        align="center"
        justify={isLeft ? "space-between" : "flex-end"}
        gap="m"
      >
        {variant === "stat" ? (
          <ValueStats
            wrap
            size="small"
            label={t("multiply.rewards.earning.title")}
            value={value}
            customValue={
              daily === 0n ? (
                <Text fs="p6" lh={1} color={getToken("text.medium")}>
                  {value}
                </Text>
              ) : undefined
            }
          />
        ) : (
          <Stack gap="s" align={isLeft ? "flex-start" : "flex-end"}>
            <Text fs="p6" lh={1} color={getToken("text.medium")}>
              {t("multiply.rewards.earning.title")}
            </Text>
            <Text fs="p4" lh={1} fw={500}>
              {value}
            </Text>
          </Stack>
        )}
        {action}
      </Flex>
      {children}
    </Stack>,
  )
}
