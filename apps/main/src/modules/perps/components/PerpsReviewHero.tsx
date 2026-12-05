import { Flex, Icon, Stack, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { TrendingDown, TrendingUp } from "lucide-react"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { PerpsCoinLogo } from "@/modules/perps/components/PerpsCoinLogo"

const USDC_DIGITS = { minimumFractionDigits: 2, maximumFractionDigits: 2 }

type Props = {
  /** Already composed, e.g. "Long · Market"; shown uppercase. */
  label: string
  /** Colours the label green and rising, or red and falling. */
  isLong: boolean
  /** A perp coin or a spot pair; the amount is in its base asset. */
  coin: string
  isSpot?: boolean
  amount: number
  /** The amount's worth in USDC. */
  value: number
}

/** The headline of every review step: what is being traded and its worth. */
export const PerpsReviewHero: FC<Props> = ({
  label,
  isLong,
  coin,
  isSpot,
  amount,
  value,
}) => {
  const { t } = useTranslation(["perps", "common"])
  const color = getToken(
    isLong ? "details.values.positive" : "details.values.negative",
  )
  const base = coin.split("/")[0] ?? coin

  return (
    <Stack gap="s" align="center" py="m">
      <Flex gap="s" align="center" color={color}>
        <Icon component={isLong ? TrendingUp : TrendingDown} size="m" />
        <Text fs="p4" transform="uppercase" color={color}>
          {label}
        </Text>
      </Flex>
      <Flex gap="s" align="center" justify="center" wrap>
        <PerpsCoinLogo coin={coin} isSpot={isSpot} size="large" />
        <Text fs="h4" font="primary" align="center">
          {t("common:currency", { value: amount, symbol: base })}
        </Text>
      </Flex>
      <Text fs="p4" color={getToken("text.medium")}>
        {`${t("common:approx.short")} ${t("common:currency", {
          value,
          symbol: "USDC",
          ...USDC_DIGITS,
        })}`}
      </Text>
    </Stack>
  )
}
