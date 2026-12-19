import {
  Flex,
  Grid,
  Separator,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { Fragment } from "react"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { type Asset } from "@/modules/strategies/multiply/components/MultiplyPositionPreview"
import { apyColor } from "@/modules/strategies/multiply/utils/apy"
import { getShownLeverage } from "@/modules/strategies/multiply/utils/trade"

export type NetApyBreakdownProps = {
  leverage: number
  collateral: Asset
  debt: Asset
  supplyApy: number
  borrowApy: number
  netApy: number
}

export const NetApyBreakdown: React.FC<NetApyBreakdownProps> = ({
  leverage,
  collateral,
  debt,
  supplyApy,
  borrowApy,
  netApy,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const percent = (value: number) => t("common:percent", { value: value * 100 })
  const multiplier = (value: number) =>
    t("common:number", { value, maximumFractionDigits: 2 })
  const rows = [
    {
      asset: collateral,
      label: t("common:supplyApy"),
      apy: supplyApy,
      multiplier: leverage,
      value: leverage * supplyApy,
    },
    {
      asset: debt,
      label: t("common:borrowApy"),
      apy: -borrowApy,
      multiplier: leverage - 1,
      value: -(leverage - 1) * borrowApy,
    },
  ]

  return (
    <Stack gap="s">
      <Text fs="p6" fw={600}>
        {t("multiply.open.netApyTooltip.atLeverage", {
          value: getShownLeverage(
            { collateralAssetId: collateral.id, debtAssetId: debt.id },
            leverage,
          ),
        })}
      </Text>
      <Grid
        columnTemplate="auto 1fr auto auto auto auto auto"
        gap="s"
        align="center"
        color={getToken("text.medium")}
        sx={{ textAlign: "end" }}
      >
        {rows.map((row) => (
          <Fragment key={row.asset.id}>
            <AssetLogo id={row.asset.logoId} size="small" collapsed />
            <Text fs="p6" color={getToken("text.high")} align="start">
              {row.label}
            </Text>
            <Text as="span" fs="p6" fontVariantNumeric="tabular-nums">
              {percent(row.apy)}
            </Text>
            <Text as="span" fs="p6">
              ×
            </Text>
            <Text as="span" fs="p6" fontVariantNumeric="tabular-nums">
              {multiplier(row.multiplier)}
            </Text>
            <Text as="span" fs="p6">
              =
            </Text>
            <Text
              fs="p6"
              fw={600}
              fontVariantNumeric="tabular-nums"
              color={apyColor(row.value)}
            >
              {percent(row.value)}
            </Text>
          </Fragment>
        ))}
      </Grid>
      <Separator />
      <Flex justify="space-between" gap="l">
        <Text fs="p6" fw={600}>
          {t("multiply.open.netApy")}
        </Text>
        <Text
          fs="p6"
          fw={600}
          fontVariantNumeric="tabular-nums"
          color={apyColor(netApy)}
        >
          {percent(netApy)}
        </Text>
      </Flex>
      <Text fs="p6" color={getToken("text.medium")}>
        {t("multiply.open.netApyTooltip.description")}
      </Text>
    </Stack>
  )
}
