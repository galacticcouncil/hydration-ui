import {
  Flex,
  Grid,
  Separator,
  Stack,
  Text,
  type TextProps,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { Fragment } from "react"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { type Asset } from "@/modules/strategies/multiply/components/MultiplyPositionPreview"
import { apyColor } from "@/modules/strategies/multiply/components/MultiplyStat"
import { getShownLeverage } from "@/modules/strategies/multiply/utils/trade"

export const NetApyBreakdown = ({
  leverage,
  collateral,
  debt,
  supplyApy,
  borrowApy,
  netApy,
}: {
  leverage: number
  collateral: Asset
  debt: Asset
  supplyApy: number
  borrowApy: number
  netApy: number
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const percent = (value: number) => t("common:percent", { value: value * 100 })
  const multiplier = (value: number) =>
    t("common:number", { value, maximumFractionDigits: 2 })
  const rows = [
    {
      asset: collateral,
      label: t("multiply.open.netApyTooltip.supply"),
      apy: supplyApy,
      multiplier: leverage,
      value: leverage * supplyApy,
    },
    {
      asset: debt,
      label: t("multiply.open.netApyTooltip.borrow"),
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
        sx={{
          fontSize: "p6",
          fontVariantNumeric: "tabular-nums",
          textAlign: "end",
        }}
      >
        {rows.map((row) => (
          <Fragment key={row.asset.id}>
            <AssetLogo id={row.asset.logoId} size="small" collapsed />
            <Text fs="p6" color={getToken("text.high")} align="start">
              {row.label}
            </Text>
            <span>{percent(row.apy)}</span>
            <span>×</span>
            <span>{multiplier(row.multiplier)}</span>
            <span>=</span>
            <Text fs="p6" fw={600} color={apyColor(row.value)}>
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
        <Text fs="p6" fw={600} color={apyColor(netApy)}>
          {percent(netApy)}
        </Text>
      </Flex>
      <Text fs="p6" color={getToken("text.medium")}>
        {t("multiply.open.netApyTooltip.description")}
      </Text>
    </Stack>
  )
}

/** The net APY, underlined, with its breakdown at `leverage` on hover. */
export const NetApyValue = ({
  leverage,
  collateral,
  debt,
  supplyApy,
  borrowApy,
  netApy,
  ...props
}: React.ComponentProps<typeof NetApyBreakdown> & TextProps) => {
  const { t } = useTranslation(["strategies", "common"])
  return (
    <Tooltip
      side="left"
      maxWidth="18rem"
      text={
        <NetApyBreakdown
          leverage={leverage}
          collateral={collateral}
          debt={debt}
          supplyApy={supplyApy}
          borrowApy={borrowApy}
          netApy={netApy}
        />
      }
      asChild
    >
      <Text
        as="span"
        color={apyColor(netApy)}
        decoration={(theme) =>
          `underline dotted color-mix(in srgb, ${getToken("text.low")(theme)} 75%, transparent) 1px`
        }
        style={{ textUnderlineOffset: 3, cursor: "help" }}
        {...props}
      >
        {t("common:percent", { value: netApy * 100 })}
      </Text>
    </Tooltip>
  )
}
