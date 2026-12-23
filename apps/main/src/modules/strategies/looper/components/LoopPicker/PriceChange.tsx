import { Flex, Skeleton, Text } from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { useWeekPrice } from "@/modules/strategies/looper/hooks/useWeekPrice"
import { priceChangeToken } from "@/modules/strategies/looper/utils/sparkline"

type PriceChangeProps = {
  assetId: string
}

export const PriceChange: React.FC<PriceChangeProps> = ({ assetId }) => {
  const { t } = useTranslation("common")
  const { week, isLoading } = useWeekPrice(assetId)

  if (isLoading)
    return (
      <Flex justify="flex-end">
        <Skeleton width={pxToRem(40)} height="1em" />
      </Flex>
    )

  return (
    <Text
      fs="p5"
      fw={500}
      align="right"
      color={getToken(week ? priceChangeToken(week.change) : "text.medium")}
    >
      {week
        ? t("percent", { value: week.change * 100, signDisplay: "exceptZero" })
        : t("notAvailable")}
    </Text>
  )
}
