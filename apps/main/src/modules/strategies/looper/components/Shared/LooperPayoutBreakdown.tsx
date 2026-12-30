import { Flex, Stack, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { type getPayouts } from "@/modules/strategies/looper/utils/positions"

type LooperPayoutBreakdownProps = {
  payouts: ReturnType<typeof getPayouts>
}

export const LooperPayoutBreakdown: React.FC<LooperPayoutBreakdownProps> = ({
  payouts,
}) => {
  const { t } = useTranslation("common")

  return (
    <Stack gap="s">
      {payouts.map(({ amount, usd, symbol, logoId }) => (
        <Flex key={symbol} justify="space-between" align="center" gap="l">
          <Flex align="center" gap="s">
            <AssetLogo id={logoId} size="extra-small" hideChain collapsed />
            <Text fs="p6" fw={600} color={getToken("text.high")}>
              {t("currency", { value: amount, symbol })}
            </Text>
          </Flex>
          <Text fs="p6" color={getToken("text.medium")}>
            {t("currency", { value: usd })}
          </Text>
        </Flex>
      ))}
    </Stack>
  )
}
