import { ChevronDown } from "@galacticcouncil/ui/assets/icons"
import {
  AnimatedValue,
  Button,
  Flex,
  Grid,
  Paper,
  Skeleton,
  Stack,
  Text,
  ValueStats,
} from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC, ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { PerpsCoinLogo } from "@/modules/perps/components/PerpsCoinLogo"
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

  // Until the market loads, the same layout renders with skeletons, so the
  // cards below don't shift when it arrives.
  const isLoading = !market
  const mark = Number(market?.markPx ?? 0)
  const change = market ? dayChangePct(market) : 0
  // Hyperliquid quotes funding hourly; the header shows the 8h rate.
  const funding8h = Number(market?.funding ?? 0) * 8 * 100
  // Keep the mark's own tick precision (75,849.0, not 75,849).
  const priceDecimals = market?.markPx.split(".")[1]?.length ?? 0

  const compactUsd = (value: number) =>
    value ? t("common:currency.compact", { value }) : t("common:notAvailable")

  const stats: ReactNode[] = [
    <ValueStats
      key="volume"
      wrap
      size="small"
      label={t("header.volume")}
      customValue={
        <Text fs="p4" fw={500} lh={1}>
          {isLoading ? (
            <Skeleton width="5em" />
          ) : (
            compactUsd(Number(market?.dayNtlVlm ?? 0))
          )}
        </Text>
      }
    />,
    ...(isSpot
      ? []
      : [
          <ValueStats
            key="openInterest"
            wrap
            size="small"
            label={t("header.openInterest")}
            customValue={
              <Text fs="p4" fw={500} lh={1}>
                {isLoading ? (
                  <Skeleton width="5em" />
                ) : (
                  compactUsd(Number(market?.openInterest ?? 0) * mark)
                )}
              </Text>
            }
          />,
          <ValueStats
            key="funding"
            wrap
            size="small"
            label={t("header.funding")}
            customValue={
              <Text fs="p4" fw={500} lh={1} color={signColor(funding8h)}>
                {isLoading ? (
                  <Skeleton width="5em" />
                ) : (
                  t("common:percent", { value: funding8h })
                )}
              </Text>
            }
          />,
        ]),
  ]

  const pairButton = (
    <Button
      variant="tertiary"
      outline
      iconEnd={ChevronDown}
      flexShrink={0}
      aria-haspopup="dialog"
      aria-expanded={isSelectOpen}
      disabled={isLoading}
      onClick={onToggleSelect}
      sx={{ px: "base" }}
    >
      {market ? (
        <>
          <PerpsCoinLogo coin={market.symbol} isSpot={isSpot} size="small" />
          <Text
            fs="p3"
            color={getToken("text.high")}
            fw={600}
            whiteSpace="nowrap"
          >
            {t("pair", getMarketPair(market.symbol))}
          </Text>
        </>
      ) : (
        <Text fs="p3">
          <Skeleton width="7em" />
        </Text>
      )}
    </Button>
  )

  const price = !market ? (
    <Stack gap="xs">
      <Text fs="p2" lh={1}>
        <Skeleton width="6em" />
      </Text>
      <Text fs="p6" lh={1}>
        <Skeleton width="3em" />
      </Text>
    </Stack>
  ) : (
    <Stack gap="xs">
      <Text fs="p2" lh={1} fw={600} whiteSpace="nowrap">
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
      <Text fs="p6" lh={1} color={signColor(change)}>
        {t("common:percent", { value: change, signDisplay: "exceptZero" })}
      </Text>
    </Stack>
  )

  if (!gte("md")) {
    return (
      <Paper p="m">
        <Stack gap="m">
          <Flex gap="xl" align="center">
            {pairButton}
            {price}
          </Flex>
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
        {pairButton}
        <Flex flex={1} gap="xl" align="center" justify="space-between">
          {price}
          {stats}
        </Flex>
      </Flex>
    </Paper>
  )
}
