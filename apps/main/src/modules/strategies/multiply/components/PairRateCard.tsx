import { Flex, Stack, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { type ApyRate } from "@/modules/money-market/apy/effectiveApy"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { apyColor } from "@/modules/strategies/multiply/utils/apy"

type PairRateCardProps = {
  assetId: string
  rate: ApyRate | undefined
  side: "supply" | "borrow"
  fallback: number | null
}

export const PairRateCard: React.FC<PairRateCardProps> = ({
  assetId,
  rate,
  side,
  fallback,
}) => {
  const { t } = useTranslation(["common", "strategies"])
  const asset = useResolveAssetDisplay()(assetId)
  const total = rate?.status === "known" ? Number(rate.total) : fallback
  const parts = rate?.status === "known" ? rate.parts : []

  return (
    <Stack gap="base" p="l" justify="flex-start">
      <Flex align="center" gap="s">
        <AssetLogo id={asset.logoId} size="small" />
        <Text fs="p4" fw={500} color={getToken("text.high")}>
          {asset.symbol}
        </Text>
      </Flex>
      <Stack gap="xs">
        <Text fs="p6" color={getToken("text.medium")}>
          {t(side === "supply" ? "supplyApy" : "borrowApy")}
        </Text>
        <Text
          font="primary"
          fs="h5"
          fw={500}
          lh={1}
          color={
            // a borrow rate is a cost to the loop
            apyColor(side === "borrow" && total !== null ? -total : total)
          }
        >
          {total === null
            ? t("notAvailable")
            : t("percent", { value: total * 100 })}
        </Text>
      </Stack>
      {parts.length > 1 && (
        <Text fs="p6" color={getToken("text.high")}>
          {parts
            .map((part) =>
              t("strategies:multiply.pairDetails.apyPartValue", {
                value: Number(part.rate) * 100,
                label: t(
                  `strategies:multiply.pairDetails.apyPart.${part.kind === "base" ? side : part.kind}`,
                ),
              }),
            )
            .join(" + ")}
        </Text>
      )}
    </Stack>
  )
}
