import {
  ArrowRightLong,
  SquareArrowOutUpRight,
} from "@galacticcouncil/ui/assets/icons"
import {
  AccountAvatar,
  Button,
  ExternalLink,
  Flex,
  Icon,
  Text,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { getToken } from "@galacticcouncil/ui/utils"
import {
  isEvmParachainAccount,
  neckwork,
  safeConvertSS58toH160,
} from "@galacticcouncil/utils"
import { ShortAddress } from "@galacticcouncil/web3-connect"
import { createColumnHelper } from "@tanstack/react-table"
import { FC, useMemo } from "react"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { DateText } from "@/components/RelativeDateText"
import { SwapAmount } from "@/modules/trade/orders/columns/SwapAmount"
import { Status } from "@/modules/trade/orders/columns/SwapStatus"
import { TradeActivityRow } from "@/modules/trade/orders/TradeActivity/useTradeActivityData"

const columnHelper = createColumnHelper<TradeActivityRow>()

const ActivityBadges: FC<{ readonly row: TradeActivityRow }> = ({ row }) => {
  const { t } = useTranslation("trade")

  return (
    <Flex gap="s" align="center" wrap>
      <Status
        color={getToken(row.badge.color)}
        // not sx: a passed sx replaces Text's own, weight and size included
        style={row.badge.isFaded ? { opacity: 0.7 } : undefined}
      >
        {t(row.badge.labelKey)}
      </Status>
      {row.isPartial && (
        <Status color={getToken("text.low")}>
          {t("trade.orders.tradeActivity.partial")}
        </Status>
      )}
    </Flex>
  )
}

const ActivityAmounts: FC<{
  readonly row: TradeActivityRow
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

const ActivityAccount: FC<{ readonly row: TradeActivityRow }> = ({ row }) => {
  const { t } = useTranslation("trade")

  if (row.palletId) {
    return (
      <Tooltip text={row.palletId} size="small" asChild>
        <Text fw={500} fs="p6" lh="xs" color={getToken("text.medium")}>
          {t("trade.orders.tradeActivity.protocol")}
        </Text>
      </Tooltip>
    )
  }

  if (!row.address) return <Text fs="p6">—</Text>

  const displayAddress = isEvmParachainAccount(row.address)
    ? safeConvertSS58toH160(row.address)
    : row.address

  return (
    // Stops the click from also opening the row's own explorer page
    <ExternalLink
      href={neckwork.account(row.address)}
      underlined={false}
      onClick={(e) => e.stopPropagation()}
      // The link's hover underline would also run under the avatar, so only
      // the address text gets it
      sx={{
        display: "flex",
        width: "fit-content",
        alignItems: "center",
        gap: "xs",
        "&:hover": { textDecoration: "none" },
        // here, not on the Text: a passed sx replaces Text's own styles
        "&:hover > span": { textDecoration: "underline" },
      }}
    >
      <AccountAvatar address={displayAddress} size={18} />
      <Text as="span" fw={500} fs="p6" color={getToken("text.medium")}>
        <ShortAddress address={displayAddress} length={6} />
      </Text>
    </ExternalLink>
  )
}

export const useTradeActivityColumns = () => {
  const { t } = useTranslation(["common", "trade"])
  const { isMobile } = useBreakpoints()

  return useMemo(() => {
    const valueText = (valueUsd: string | null) =>
      valueUsd === null ? "—" : t("currency", { value: valueUsd })

    const amountsColumn = columnHelper.display({
      id: "amounts",
      header: t("trade:trade.orders.tradeActivity.activity"),
      cell: ({ row }) => <ActivityAmounts row={row.original} showLogo />,
    })

    const valueColumn = columnHelper.display({
      id: "value",
      header: t("trade:trade.orders.tradeActivity.value"),
      meta: { sx: { textAlign: "end" } },
      cell: ({ row }) => (
        <Text fw={500} fs="p6" color={getToken("text.high")}>
          {valueText(row.original.valueUsd)}
        </Text>
      ),
    })

    const accountColumn = columnHelper.display({
      id: "account",
      header: t("trade:trade.orders.tradeActivity.account"),
      cell: ({ row }) => <ActivityAccount row={row.original} />,
    })

    const typeDateColumn = columnHelper.display({
      id: "typeDate",
      header: t("trade:trade.orders.tradeActivity.typeDate"),
      meta: { sx: { textAlign: "end" } },
      cell: ({ row }) => (
        <Flex direction="column" gap="xs" align="flex-end">
          <ActivityBadges row={row.original} />
          <DateText
            date={row.original.date}
            withSeconds
            fontVariantNumeric="tabular-nums"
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
      header: t("trade:trade.orders.tradeActivity.activity"),
      cell: ({ row }) => (
        <Flex direction="column" gap="xs">
          <ActivityBadges row={row.original} />
          <ActivityAmounts row={row.original} />
        </Flex>
      ),
    })

    const mobileValueTimeColumn = columnHelper.display({
      id: "valueTime",
      header: t("trade:trade.orders.tradeActivity.value"),
      meta: { sx: { textAlign: "end" } },
      cell: ({ row }) => (
        <Flex direction="column" gap="xs" align="flex-end">
          <Text fw={500} fs="p6" color={getToken("text.high")}>
            {valueText(row.original.valueUsd)}
          </Text>
          <DateText
            date={row.original.date}
            withSeconds
            fontVariantNumeric="tabular-nums"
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
