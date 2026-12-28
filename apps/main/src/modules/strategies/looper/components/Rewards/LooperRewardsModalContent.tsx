import {
  Flex,
  LoadingButton,
  ModalContentDivider,
  Stack,
  Text,
  ToggleGroup,
  ToggleGroupItem,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import Big from "big.js"
import { FC, useState } from "react"
import { useTranslation } from "react-i18next"

import { AuthorizedAction } from "@/components/AuthorizedAction/AuthorizedAction"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { RewardsModalAccrued } from "@/modules/money-market/rewards/RewardsModalAccrued"
import { RewardsModalRow } from "@/modules/money-market/rewards/RewardsModalRow"
import { type useLooperRewards } from "@/modules/strategies/looper/hooks/useLooperRewards"
import { type ClaimableRow } from "@/modules/strategies/looper/utils/rewards"
import { scaleHuman } from "@/utils/formatting"

export type EarningPosition = ReturnType<
  typeof useLooperRewards
>["earning"][number]

export type LooperRewardsModalContentProps = {
  claimable: ClaimableRow[]
  claimableUsd: number
  isClaiming: boolean
  onClaim: () => void
  positions: EarningPosition[]
  prime: { symbol: string; decimals: number } | undefined
  priceUsd: string | undefined
  hasBlockedPrime: boolean
}

type Tab = "claimable" | "overview"

export const LooperRewardsModalContent: FC<LooperRewardsModalContentProps> = ({
  claimable,
  claimableUsd,
  isClaiming,
  onClaim,
  positions,
  prime,
  priceUsd,
  hasBlockedPrime,
}) => {
  const { t } = useTranslation(["strategies", "common", "borrow"])
  const display = useResolveAssetDisplay()

  const isClaimable = claimable.length > 0
  const hasOverview = !!prime && positions.length > 0
  const [tab, setTab] = useState<Tab>(isClaimable ? "claimable" : "overview")

  const human = (raw: bigint) => (prime ? scaleHuman(raw, prime.decimals) : "0")
  const usd = (raw: bigint) =>
    priceUsd ? Big(human(raw)).times(priceUsd).toFixed() : "0"
  const daily = positions.reduce(
    (sum, p) => sum + (p.prime?.accruingToday ?? 0n),
    0n,
  )

  return (
    <Stack separated separator={<ModalContentDivider />} gap="l">
      {hasOverview && (
        <ToggleGroup<Tab>
          type="single"
          fullWidth
          value={tab}
          onValueChange={(value) => value && setTab(value)}
        >
          <ToggleGroupItem value="claimable">
            {t("common:claimable")}
          </ToggleGroupItem>
          <ToggleGroupItem value="overview">
            {t("looper.tab.overview")}
          </ToggleGroupItem>
        </ToggleGroup>
      )}
      {hasOverview && tab === "overview" ? (
        <Stack separated separator={<ModalContentDivider />} gap="l">
          <Flex justify="space-between" gap="m">
            <Text fs="p6" fw={500} color={getToken("text.low")}>
              {t("common:position")}
            </Text>
            <Text fs="p6" fw={500} color={getToken("text.low")}>
              {t("looper.rewards.earning.perDayHead")}
            </Text>
          </Flex>
          {positions.map(
            ({
              id,
              address,
              collateralAssetId,
              debtAssetId,
              prime: earned,
            }) => {
              const collateral = display(collateralAssetId)
              const debt = display(debtAssetId)
              const accruing = earned?.accruingToday ?? 0n
              return (
                <Stack key={address} gap="s">
                  <RewardsModalRow
                    assetId={[collateral.logoId, debt.logoId]}
                    label={`${collateral.symbol}/${debt.symbol} #${id}`}
                    symbol={prime.symbol}
                    amount={human(accruing)}
                    amountUsd={usd(accruing)}
                  />
                  <RewardsModalAccrued
                    symbol={prime.symbol}
                    stages={(earned?.pendingAfterEpoch ?? []).map(
                      ({ stage, amount, claimableAt }) => ({
                        stage,
                        amount: human(amount),
                        claimableAt:
                          claimableAt === undefined
                            ? undefined
                            : new Date(claimableAt),
                      }),
                    )}
                  />
                </Stack>
              )
            },
          )}
          <Flex justify="space-between" align="center" gap="m">
            <Text fs="p3" color={getToken("text.medium")}>
              {t("looper.rewards.earning.totalPerDay")}
            </Text>
            <Text fs="p3" fw={600}>
              {t("common:currency", {
                value: usd(daily),
                maximumFractionDigits: 2,
              })}
            </Text>
          </Flex>
        </Stack>
      ) : isClaimable ? (
        <Stack separated separator={<ModalContentDivider />} gap="l">
          <Flex justify="space-between" gap="m">
            <Text fs="p6" fw={500} color={getToken("text.low")}>
              {t("common:asset")}
            </Text>
            <Text fs="p6" fw={500} color={getToken("text.low")}>
              {t("common:balance")}
            </Text>
          </Flex>
          {claimable.map((row) => (
            <RewardsModalRow key={row.assetId} label={row.symbol} {...row} />
          ))}
          <Flex justify="space-between" align="center" gap="m">
            <Text fs="p3" color={getToken("text.medium")}>
              {t("borrow:summary.totalWorth")}
            </Text>
            <Text fs="p3" fw={600}>
              {t("common:currency", {
                value: claimableUsd,
                maximumFractionDigits: 2,
              })}
            </Text>
          </Flex>
          <AuthorizedAction size="large" width="100%">
            <LoadingButton
              width="100%"
              size="large"
              isLoading={isClaiming}
              disabled={isClaiming}
              onClick={onClaim}
            >
              {t("common:claim")}
            </LoadingButton>
          </AuthorizedAction>
        </Stack>
      ) : (
        !hasBlockedPrime && (
          <Text fs="p6" color={getToken("text.medium")}>
            {t("looper.rewards.nothingClaimable")}
          </Text>
        )
      )}
      {prime && hasBlockedPrime && (
        <Text fs="p6" color={getToken("text.medium")}>
          {t("looper.rewards.prime.blocked", { symbol: prime.symbol })}
        </Text>
      )}
    </Stack>
  )
}
