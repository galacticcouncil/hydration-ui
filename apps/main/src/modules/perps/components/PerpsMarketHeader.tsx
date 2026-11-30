import { ChevronDown } from "@galacticcouncil/ui/assets/icons"
import {
  AnimatedValue,
  Flex,
  Grid,
  Icon,
  Paper,
  Stack,
  Text,
  ValueStats,
  ValueStatsGroup,
  ValueStatsValue,
} from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { FC, ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { PerpsCoinLogo } from "@/modules/perps/components/PerpsCoinLogo"
import { SMarketButton } from "@/modules/perps/components/PerpsMarketHeader.styled"
import { PerpsMarket } from "@/modules/perps/PerpsPage.data"
import { dayChangePct } from "@/modules/perps/utils/marketFilters"
import { getMarketPair } from "@/modules/perps/utils/pair"
import { signColor } from "@/modules/perps/utils/signColor"

type Props = {
  market: PerpsMarket | undefined
  isSpot: boolean
  isSelectOpen: boolean
  onToggleSelect: () => void
}

export const PerpsMarketHeader: FC<Props> = ({
  market,
  isSpot,
  isSelectOpen,
  onToggleSelect,
}) => {
  const { t } = useTranslation(["perps", "common"])
  const { gte } = useBreakpoints()

  if (!market) return null

  const mark = Number(market.markPx)
  const change = dayChangePct(market)
  // Hyperliquid quotes funding hourly; the header shows the 8h rate.
  const funding8h = Number(market.funding) * 8 * 100
  // Keep the mark's own tick precision (75,849.0, not 75,849).
  const priceDecimals = market.markPx.split(".")[1]?.length ?? 0

  const compactUsd = (value: number) =>
    value ? t("common:currency.compact", { value }) : t("common:notAvailable")

  const stats: ReactNode[] = [
    <ValueStats
      key="volume"
      wrap
      size="small"
      label={t("header.volume")}
      value={compactUsd(Number(market.dayNtlVlm))}
    />,
    ...(isSpot
      ? []
      : [
          <ValueStats
            key="openInterest"
            wrap
            size="small"
            label={t("header.openInterest")}
            value={compactUsd(Number(market.openInterest) * mark)}
          />,
          <ValueStats
            key="funding"
            wrap
            size="small"
            label={t("header.funding")}
            customValue={
              <ValueStatsValue
                size="small"
                sx={{ color: signColor(funding8h) }}
              >
                {t("common:percent", {
                  value: funding8h,
                  minimumFractionDigits: 4,
                  maximumFractionDigits: 4,
                })}
              </ValueStatsValue>
            }
          />,
        ]),
  ]

  const pairAndPrice = (
    <Flex gap="xl" align="center" flexShrink={0}>
      <SMarketButton
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isSelectOpen}
        onClick={onToggleSelect}
      >
        <PerpsCoinLogo coin={market.symbol} isSpot={isSpot} size="small" />
        <Text fs="p3" fw={600} whiteSpace="nowrap">
          {t("pair", getMarketPair(market.symbol))}
        </Text>
        <Icon component={ChevronDown} size="s" />
      </SMarketButton>

      <Stack gap="xs">
        <Text
          fs="h7"
          fw={600}
          whiteSpace="nowrap"
          fontVariantNumeric="tabular-nums"
        >
          <AnimatedValue
            key={market.symbol}
            value={mark}
            valueFlash
            format={(value) =>
              t("common:number", {
                value,
                minimumFractionDigits: priceDecimals,
                maximumFractionDigits: priceDecimals,
              })
            }
          />
        </Text>
        <Text
          fs="p6"
          fontVariantNumeric="tabular-nums"
          color={signColor(change)}
        >
          {t("common:percent", { value: change, signDisplay: "exceptZero" })}
        </Text>
      </Stack>
    </Flex>
  )

  if (!gte("md")) {
    return (
      <Paper p="m">
        <Stack gap="m">
          {pairAndPrice}
          <Grid columns="repeat(3, minmax(0, 1fr))" gap="m">
            {stats}
          </Grid>
        </Stack>
      </Paper>
    )
  }

  return (
    <Paper p="l">
      <Flex gap="xxxl" align="center">
        {pairAndPrice}
        <ValueStatsGroup fullWidth columnGap="xl" sx={{ flex: 1 }}>
          {stats}
        </ValueStatsGroup>
      </Flex>
    </Paper>
  )
}
