import { Stack, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { type ApyRate } from "@/modules/money-market/apy/effectiveApy"
import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { PairSide } from "@/modules/strategies/looper/components/PairDetails/PairSide"
import { apyColor } from "@/modules/strategies/looper/utils/apy"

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
      <PairSide
        assetId={assetId}
        label={t(
          side === "supply"
            ? "strategies:looper.pairDetails.collateralLabel"
            : "strategies:looper.pairDetails.debtLabel",
          { symbol: asset.symbol },
        )}
      />
      <Stack gap="xs">
        <Text fs="p6" color={getToken("text.medium")}>
          {t(side === "supply" ? "supplyApy" : "borrowApy")}
        </Text>
        <Text
          fs="p3"
          fw={500}
          lh={1}
          color={apyColor(side === "borrow" && total !== null ? -total : total)}
        >
          {total === null
            ? t("notAvailable")
            : t("percent", { value: total * 100 })}
        </Text>
      </Stack>
      {parts.length > 1 && (
        <Text fs="p6" color={getToken("text.medium")}>
          {parts
            .map((part) =>
              t("strategies:looper.pairDetails.apyPartValue", {
                value: Number(part.rate) * 100,
                label: t(
                  `strategies:looper.pairDetails.apyPart.${part.kind === "base" ? side : part.kind}`,
                ),
              }),
            )
            .join(" + ")}
        </Text>
      )}
    </Stack>
  )
}
