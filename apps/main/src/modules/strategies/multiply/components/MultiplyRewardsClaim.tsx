import {
  Button,
  Flex,
  LoadingButton,
  Paper,
  Stack,
  Text,
  Tooltip,
  ValueStats,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { shortenAccountAddress } from "@galacticcouncil/utils"
import Big from "big.js"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { AuthorizedAction } from "@/components/AuthorizedAction/AuthorizedAction"
import { DistributorAccruedRewards } from "@/components/DistributorAccruedRewards/DistributorAccruedRewards"
import {
  type EarningPosition,
  MultiplyRewardsEarningModal,
} from "@/modules/strategies/multiply/components/MultiplyRewardsEarningModal"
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
  const claim = useClaimMultiplyRewards()

  // listed with PRIME on its way only, such a position has nothing to claim yet
  const claimable = positions.filter(({ isClaimable }) => isClaimable)

  const rewards = mergeRewards(claimable.flatMap((p) => p.rewards))
  const isSection = variant === "section"
  const isStat = variant === "stat"
  const total = t("common:currency", {
    value: claimable.reduce((sum, { usd }) => sum + usd, 0),
  })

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
  const tokenRows = [
    ...rewards.map((reward) => ({
      key: reward.rewardTokenAddress,
      amount: t("common:currency", {
        value: reward.amount,
        symbol: reward.rewardTokenSymbol,
      }),
      usd: reward.amountUsd,
    })),
    ...(prime && primeForward > 0n
      ? [
          {
            key: prime.id,
            amount: t("common:currency", {
              value: primeHuman(primeForward),
              symbol: prime.symbol,
            }),
            usd: primeForwardUsd,
          },
        ]
      : []),
  ]
  // each position's PRIME by its address, which the rewards files key it by
  const primePositions = prime
    ? positions.filter(({ prime }) => prime?.forward || prime?.pending)
    : []

  const claimButton = (
    <AuthorizedAction size="small">
      {/* small: the other sizes open a drawer on a mobile tap */}
      <Tooltip
        asChild
        size="small"
        delayDuration={0}
        side="bottom"
        text={
          <Stack gap="s">
            {tokenRows.map(({ key, amount, usd }) => (
              <Flex key={key} justify="space-between" gap="l">
                <Text fs="p6" fw={500}>
                  {amount}
                </Text>
                <Text fs="p6" color={getToken("text.medium")}>
                  {t("common:currency", { value: usd })}
                </Text>
              </Flex>
            ))}
            {prime &&
              primePositions.map(({ address, prime: positionPrime }) => (
                <Stack key={address} gap="xs">
                  <Text fs="p6" color={getToken("text.medium")}>
                    {t("multiply.rewards.position", {
                      address: shortenAccountAddress(address),
                    })}
                  </Text>
                  {!!positionPrime?.forward && (
                    <Text fs="p6" fw={500}>
                      {t("common:currency", {
                        value: primeHuman(positionPrime.forward),
                        symbol: prime.symbol,
                      })}
                    </Text>
                  )}
                  <DistributorAccruedRewards
                    symbol={prime.symbol}
                    stages={(positionPrime?.pendingAfterEpoch ?? []).map(
                      ({ stage, amount, claimableAt }) => ({
                        stage,
                        amount: primeHuman(amount),
                        claimableAt:
                          claimableAt === undefined
                            ? undefined
                            : new Date(claimableAt),
                      }),
                    )}
                  />
                </Stack>
              ))}
          </Stack>
        }
      >
        <LoadingButton
          size="small"
          isLoading={claim.isPending}
          disabled={claim.isPending || !claimable.length}
          onClick={() => claim.mutate({ positions: claimable, primeClaim })}
        >
          {t("common:claim")}
        </LoadingButton>
      </Tooltip>
    </AuthorizedAction>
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
        action={claimable.length ? claimButton : undefined}
      >
        {claimError}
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
            value={total}
            bottomLabel={pendingText}
          />
        ) : (
          <Stack gap="s" align={isSection ? "flex-start" : "flex-end"}>
            <Text fs="p6" lh={1} color={getToken("text.medium")}>
              {t("multiply.rewards.title")}
            </Text>
            <Text fs="p4" lh={1} fw={500}>
              {total}
            </Text>
            {pendingText && (
              <Text fs="p6" lh={1} color={getToken("text.low")}>
                {pendingText}
              </Text>
            )}
          </Stack>
        )}
        {claimButton}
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
  // shown in place of the details, the claim once there is something to claim
  action?: React.ReactNode
  children?: React.ReactNode
  positions: EarningPosition[]
  prime: { symbol: string; decimals: number }
  priceUsd: string | undefined
}

// What the positions earn a day, each one in the details.
const MultiplyRewardsEarning: React.FC<EarningProps> = ({
  variant = "inline",
  action,
  children,
  positions,
  prime,
  priceUsd,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const [isOpen, setIsOpen] = useState(false)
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
        {action ?? (
          <Button
            size="small"
            variant="secondary"
            onClick={() => setIsOpen(true)}
          >
            {t("multiply.rewards.earning.details")}
          </Button>
        )}
      </Flex>
      {children}
      <MultiplyRewardsEarningModal
        open={isOpen}
        onOpenChange={setIsOpen}
        positions={positions}
        prime={prime}
        priceUsd={priceUsd}
      />
    </Stack>,
  )
}
