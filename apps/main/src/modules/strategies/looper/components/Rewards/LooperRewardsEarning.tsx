import { Flex, Stack, Text, ValueStats } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import Big from "big.js"
import { useTranslation } from "react-i18next"

import {
  LooperRewardsFrame,
  type LooperRewardsVariant,
} from "@/modules/strategies/looper/components/Rewards/LooperRewardsFrame"
import { type EarningPosition } from "@/modules/strategies/looper/components/Rewards/LooperRewardsModalContent"
import { scaleHuman } from "@/utils/formatting"

type LooperRewardsEarningProps = {
  variant?: LooperRewardsVariant
  action: React.ReactNode
  children?: React.ReactNode
  positions: EarningPosition[]
  prime: { symbol: string; decimals: number }
  priceUsd: string | undefined
}

export const LooperRewardsEarning: React.FC<LooperRewardsEarningProps> = ({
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
      ? t("looper.rewards.earning.pending")
      : t(
          "looper.rewards.prime.perDay",
          priceUsd
            ? { value: Big(dailyHuman).times(priceUsd).toFixed() }
            : { value: dailyHuman, symbol: prime.symbol },
        )

  return (
    <LooperRewardsFrame variant={variant}>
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
              label={t("looper.rewards.earning.title")}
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
                {t("looper.rewards.earning.title")}
              </Text>
              <Text fs="p4" lh={1} fw={500}>
                {value}
              </Text>
            </Stack>
          )}
          {action}
        </Flex>
        {children}
      </Stack>
    </LooperRewardsFrame>
  )
}
