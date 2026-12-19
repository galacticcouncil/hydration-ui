import { Flex, Stack, Text, ValueStats } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import Big from "big.js"
import { useTranslation } from "react-i18next"

import {
  MultiplyRewardsFrame,
  type MultiplyRewardsVariant,
} from "@/modules/strategies/multiply/components/MultiplyRewardsFrame"
import { type EarningPosition } from "@/modules/strategies/multiply/components/MultiplyRewardsModalContent"
import { scaleHuman } from "@/utils/formatting"

type MultiplyRewardsEarningProps = {
  variant?: MultiplyRewardsVariant
  action: React.ReactNode
  children?: React.ReactNode
  positions: EarningPosition[]
  prime: { symbol: string; decimals: number }
  priceUsd: string | undefined
}

// What the positions earn a day, each one in the modal.
export const MultiplyRewardsEarning: React.FC<MultiplyRewardsEarningProps> = ({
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
      : t(
          "multiply.rewards.prime.perDay",
          priceUsd
            ? { value: Big(dailyHuman).times(priceUsd).toFixed() }
            : { value: dailyHuman, symbol: prime.symbol },
        )

  return (
    <MultiplyRewardsFrame variant={variant}>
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
      </Stack>
    </MultiplyRewardsFrame>
  )
}
