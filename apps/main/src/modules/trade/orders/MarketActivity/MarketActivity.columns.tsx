import {
  ArrowRightLong,
  SquareArrowOutUpRight,
} from "@galacticcouncil/ui/assets/icons"
import {
  Button,
  Chip,
  ExternalLink,
  Flex,
  Icon,
  Text,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { getToken } from "@galacticcouncil/ui/utils"
import { neckwork, shortenAccountAddress } from "@galacticcouncil/utils"
import { createColumnHelper } from "@tanstack/react-table"
import { FC, useMemo } from "react"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { DateText } from "@/components/RelativeDateText"
import { SwapAmount } from "@/modules/trade/orders/columns/SwapAmount"
import { MarketActivityRow } from "@/modules/trade/orders/MarketActivity/useMarketActivityData"

const columnHelper = createColumnHelper<MarketActivityRow>()

const ActivityBadges: FC<{ readonly row: MarketActivityRow }> = ({ row }) => {
  const { t } = useTranslation("trade")

  return (
    <Flex gap="xs" align="center" wrap>
      <Chip size="small" variant={row.badge.variant}>
        {t(row.badge.labelKey)}
      </Chip>
      {row.isPartial && (
        <Chip size="small" variant="tertiary">
          {t("trade.orders.marketActivity.partial")}
        </Chip>
      )}
    </Flex>
  )
}

const ActivityAmounts: FC<{
  readonly row: MarketActivityRow
  readonly showLogo?: boolean
}> = ({ row, showLogo }) => {
  const { t } = useTranslation()
  const { from, fromAmount, to, toAmount, destination } = row

  if (!from) return <Text fs="p6">—</Text>

  if (to) {
    return (
      <SwapAmount
        from={from}
        fromAmount={fromAmount}
        to={to}
        toAmount={toAmount}
        showLogo={showLogo}
      />
    )
  }

  // Cross-chain swap or failed DCA: only the Hydration side is an asset here
  return (
    <Flex gap="m" align="center">
      <Flex gap="s" align="center">
        {showLogo && <AssetLogo id={from.id} size="small" />}
        <Text fw={500} fs="p6" lh={1.4} color={getToken("text.high")}>
          {fromAmount && t("number", { value: fromAmount })}
        </Text>
        <Text fw={500} fs="p6" lh={1.4} color={getToken("text.medium")}>
          {from.symbol}
        </Text>
      </Flex>
      {destination?.symbol && (
        <>
          <Icon
            size="m"
            component={ArrowRightLong}
            color={getToken("icons.onContainer")}
          />
          <Text fw={500} fs="p6" lh={1.4} color={getToken("text.high")}>
            {destination.amount && t("number", { value: destination.amount })}{" "}
            <Text as="span" color={getToken("text.medium")}>
              {destination.symbol}
              {destination.chain && ` · ${destination.chain}`}
            </Text>
          </Text>
        </>
      )}
    </Flex>
  )
}

const ActivityAccount: FC<{ readonly row: MarketActivityRow }> = ({ row }) => {
  const { t } = useTranslation("trade")

  if (row.palletId) {
    return (
      <Tooltip text={row.palletId} size="small" asChild>
        <Text fw={500} fs="p6" lh="xs" color={getToken("text.medium")}>
          {t("trade.orders.marketActivity.protocol")}
        </Text>
      </Tooltip>
    )
  }

  if (!row.address) return <Text fs="p6">—</Text>

  return (
    // Stops the click from also opening the row's own explorer page
    <ExternalLink
      href={neckwork.account(row.address)}
      onClick={(e) => e.stopPropagation()}
    >
      <Text as="span" fw={500} fs="p6" lh="xs" color={getToken("text.high")}>
        {shortenAccountAddress(row.address)}
      </Text>
    </ExternalLink>
  )
}

export const useMarketActivityColumns = () => {
  const { t } = useTranslation(["common", "trade"])
  const { isMobile } = useBreakpoints()

  return useMemo(() => {
    const valueText = (valueUsd: string | null) =>
      valueUsd === null ? "—" : t("currency", { value: valueUsd })

    const amountsColumn = columnHelper.display({
      id: "amounts",
      header: t("trade:trade.orders.marketActivity.activity"),
      cell: ({ row }) => <ActivityAmounts row={row.original} showLogo />,
    })

    const valueColumn = columnHelper.display({
      id: "value",
      header: t("trade:trade.orders.marketActivity.value"),
      meta: { sx: { textAlign: "end" } },
      cell: ({ row }) => (
        <Text fw={500} fs="p6" color={getToken("text.high")}>
          {valueText(row.original.valueUsd)}
        </Text>
      ),
    })

    const accountColumn = columnHelper.display({
      id: "account",
      header: t("trade:trade.orders.marketActivity.account"),
      cell: ({ row }) => <ActivityAccount row={row.original} />,
    })

    const typeDateColumn = columnHelper.display({
      id: "typeDate",
      header: t("trade:trade.orders.marketActivity.typeDate"),
      meta: { sx: { textAlign: "end" } },
      cell: ({ row }) => (
        <Flex direction="column" gap="xs" align="flex-end">
          <ActivityBadges row={row.original} />
          <DateText
            date={row.original.date}
            fw={500}
            fs="p6"
            color={getToken("text.medium")}
          />
        </Flex>
      ),
    })

    const linkColumn = columnHelper.display({
      id: "link",
      size: 50,
      cell: ({ row }) =>
        row.original.link && (
          <Flex justify="end">
            <Tooltip text={t("openInExplorer")} size="small" asChild side="top">
              <Button
                sx={{ p: "base" }}
                variant="muted"
                outline
                onClick={(e) => e.stopPropagation()}
                asChild
              >
                <ExternalLink href={row.original.link}>
                  <Icon component={SquareArrowOutUpRight} size="s" />
                </ExternalLink>
              </Button>
            </Tooltip>
          </Flex>
        ),
    })

    const mobileMainColumn = columnHelper.display({
      id: "main",
      header: t("trade:trade.orders.marketActivity.activity"),
      cell: ({ row }) => (
        <Flex direction="column" gap="xs">
          <ActivityBadges row={row.original} />
          <ActivityAmounts row={row.original} />
        </Flex>
      ),
    })

    const mobileValueTimeColumn = columnHelper.display({
      id: "valueTime",
      header: t("trade:trade.orders.marketActivity.value"),
      meta: { sx: { textAlign: "end" } },
      cell: ({ row }) => (
        <Flex direction="column" gap="xs" align="flex-end">
          <Text fw={500} fs="p6" color={getToken("text.high")}>
            {valueText(row.original.valueUsd)}
          </Text>
          <DateText
            date={row.original.date}
            fw={500}
            fs="p6"
            color={getToken("text.medium")}
          />
        </Flex>
      ),
    })

    if (isMobile) return [mobileMainColumn, mobileValueTimeColumn]

    return [
      amountsColumn,
      valueColumn,
      accountColumn,
      typeDateColumn,
      linkColumn,
    ]
  }, [t, isMobile])
}
