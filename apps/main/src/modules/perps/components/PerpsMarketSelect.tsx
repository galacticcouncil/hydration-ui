import {
  Box,
  Chip,
  Flex,
  Grid,
  Icon,
  Modal,
  ModalBody,
  ModalHeader,
  SearchInput,
  Stack,
  Text,
  ToggleGroup,
  ToggleGroupItem,
  VirtualizedList,
} from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { getToken } from "@galacticcouncil/ui/utils"
import { Star } from "lucide-react"
import { FC, ReactNode, RefObject, useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"

import { PerpsCoinLogo } from "@/modules/perps/components/PerpsCoinLogo"
import {
  SChips,
  SMarketRow,
  SSelectButton,
  SStarButton,
} from "@/modules/perps/components/PerpsMarketSelect.styled"
import {
  PerpsPopover,
  PerpsPopoverAnchor,
  PerpsPopoverContent,
} from "@/modules/perps/components/PerpsPopover"
import { PerpsMarket, useAllMarkets } from "@/modules/perps/PerpsPage.data"
import { usePerpsFavouritesStore } from "@/modules/perps/store/usePerpsFavouritesStore"
import {
  dayChangePct,
  filterMarkets,
  MarketChip,
} from "@/modules/perps/utils/marketFilters"
import { getMarketPair } from "@/modules/perps/utils/pair"
import { signColor } from "@/modules/perps/utils/signColor"

const CHIPS: MarketChip[] = ["favourites", "all", "perps", "spot", "trending"]

const COLUMNS = "minmax(0, 2fr) repeat(5, minmax(0, 1fr))"

// Rows fill a fixed height so the list can virtualize.
const ROW_HEIGHT_WIDE = 38
const ROW_HEIGHT_NARROW = 64

type RowProps = {
  market: PerpsMarket
  isWide: boolean
  onSelect: () => void
}

const MarketRow: FC<RowProps> = ({ market, isWide, onSelect }) => {
  const { t } = useTranslation(["perps", "common"])
  const isFavourite = usePerpsFavouritesStore((s) =>
    s.favourites.includes(market.symbol),
  )
  const toggleFavourite = usePerpsFavouritesStore((s) => s.toggle)

  const isSpot = market.type === "spot"
  const na = t("common:notAvailable")
  const pair = t("pair", getMarketPair(market.symbol))
  const mark = Number(market.markPx)
  const change = dayChangePct(market)
  // Keep the mark's own tick precision (75,849.0, not 75,849).
  const priceDecimals = market.markPx.split(".")[1]?.length ?? 0

  const compactUsd = (value: number) =>
    value ? t("common:currency.compact", { value }) : na

  const name = (
    <Flex gap="s" align="center" minWidth={0}>
      <SStarButton
        type="button"
        aria-pressed={isFavourite}
        aria-label={t("select.favourite.toggle", { pair })}
        onClick={() => toggleFavourite(market.symbol)}
      >
        <Icon component={Star} size="s" />
      </SStarButton>
      <PerpsCoinLogo coin={market.symbol} isSpot={isSpot} size="small" />
      <SSelectButton type="button" onClick={onSelect}>
        <Text fs="p5" fw={500} whiteSpace="nowrap">
          {pair}
        </Text>
      </SSelectButton>
      {!isSpot && (
        <Chip variant="tertiary" size="extra-small">
          {t("leverage.value", { value: market.maxLeverage })}
        </Chip>
      )}
    </Flex>
  )

  const price = (
    <Text fs="p5" fw={500} align="right">
      {mark
        ? t("common:number", {
            value: mark,
            minimumFractionDigits: priceDecimals,
            maximumFractionDigits: priceDecimals,
          })
        : na}
    </Text>
  )

  const changeText = (
    <Text fs="p5" align="right" color={signColor(change)}>
      {Number(market.prevDayPx)
        ? t("common:percent", {
            value: change,
            signDisplay: "exceptZero",
            threshold: false,
          })
        : na}
    </Text>
  )

  const volume = (
    <Text fs="p5" align="right" fontVariantNumeric="tabular-nums">
      {compactUsd(Number(market.dayNtlVlm))}
    </Text>
  )

  if (!isWide) {
    return (
      <SMarketRow>
        <Stack gap="xs">
          {name}
          <Flex justify="space-between" align="center" gap="m">
            <Flex gap="s" align="center">
              {price}
              {changeText}
            </Flex>
            {volume}
          </Flex>
        </Stack>
      </SMarketRow>
    )
  }

  return (
    <SMarketRow>
      <Grid columns={COLUMNS} gap="base" align="center">
        {name}
        {price}
        {changeText}
        <Text
          fs="p5"
          align="right"
          color={isSpot ? undefined : signColor(Number(market.funding))}
        >
          {/* Hyperliquid quotes funding hourly but displays the 8h rate. */}
          {isSpot
            ? na
            : t("common:percent", {
                value: Number(market.funding) * 8 * 100,
                threshold: false,
              })}
        </Text>
        {volume}
        <Text fs="p5" align="right" fontVariantNumeric="tabular-nums">
          {isSpot ? na : compactUsd(Number(market.openInterest) * mark)}
        </Text>
      </Grid>
    </SMarketRow>
  )
}

type ContentProps = {
  isWide: boolean
  searchRef: RefObject<HTMLInputElement | null>
  onSelect: (market: PerpsMarket) => void
}

const MarketSelectContent: FC<ContentProps> = ({
  isWide,
  searchRef,
  onSelect,
}) => {
  const { t } = useTranslation(["perps", "common"])
  const [chip, setChip] = useState<MarketChip>("perps")
  const [search, setSearch] = useState("")
  const { markets } = useAllMarkets()
  const favourites = usePerpsFavouritesStore((s) => s.favourites)

  const filtered = useMemo(
    () => filterMarkets(markets, { chip, search, favourites }),
    [markets, chip, search, favourites],
  )

  const controls = (
    <Stack gap="m" width="100%">
      <SearchInput
        ref={searchRef}
        value={search}
        placeholder={t("select.search")}
        clearLabel={t("common:search.clear")}
        // The popover focuses it itself; the drawer needs the attribute.
        autoFocus={!isWide}
        onChange={(e) => setSearch(e.currentTarget.value)}
      />
      <SChips>
        <ToggleGroup
          type="single"
          size="small"
          value={chip}
          onValueChange={(value) => value && setChip(value)}
        >
          {CHIPS.map((option) => (
            <ToggleGroupItem key={option} value={option}>
              {t(`select.chip.${option}`)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </SChips>
    </Stack>
  )

  const rows =
    filtered.length === 0 ? (
      <Text fs="p5" color={getToken("text.medium")} py="l" align="center">
        {chip === "favourites" && favourites.length === 0
          ? t("select.favourites.empty")
          : t("select.empty")}
      </Text>
    ) : (
      <VirtualizedList
        items={filtered}
        itemSize={isWide ? ROW_HEIGHT_WIDE : ROW_HEIGHT_NARROW}
        maxVisibleItems={isWide ? 9 : 8}
        getItemKey={(index) =>
          `${filtered[index]?.type}-${filtered[index]?.symbol}`
        }
        renderItem={(market) => (
          // Inset the row by the popover padding the list spans into.
          <Box height="100%">
            <MarketRow
              market={market}
              isWide={isWide}
              onSelect={() => onSelect(market)}
            />
          </Box>
        )}
      />
    )

  if (!isWide) {
    return (
      <>
        <ModalHeader title={t("select.title")} customHeader={controls} />
        <ModalBody>{rows}</ModalBody>
      </>
    )
  }

  return (
    <Stack gap="m" flex={1} sx={{ minHeight: 0 }}>
      {controls}
      <Flex direction="column" sx={{ minHeight: 0 }} ml="-base" mr="-l">
        <Grid columns={COLUMNS} gap="base" px="m" pb="s">
          <Text fs="p6" color={getToken("text.medium")}>
            {t("select.col.market")}
          </Text>
          {(
            ["price", "change", "funding", "volume", "openInterest"] as const
          ).map((column) => (
            <Text
              key={column}
              fs="p6"
              align="right"
              color={getToken("text.medium")}
            >
              {t(`select.col.${column}`)}
            </Text>
          ))}
        </Grid>
        <Box>{rows}</Box>
      </Flex>
    </Stack>
  )
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (market: PerpsMarket) => void
  /** The header card: the popover anchors to it and matches its width. */
  children: ReactNode
}

export const PerpsMarketSelect: FC<Props> = ({
  open,
  onOpenChange,
  onSelect,
  children,
}) => {
  const { t } = useTranslation("perps")
  const { gte } = useBreakpoints()
  const anchorRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const isWide = gte("md")

  const select = (market: PerpsMarket) => {
    onSelect(market)
    onOpenChange(false)
  }

  if (!isWide) {
    return (
      <>
        {children}
        <Modal variant="auto" open={open} onOpenChange={onOpenChange}>
          <MarketSelectContent
            isWide={false}
            searchRef={searchRef}
            onSelect={select}
          />
        </Modal>
      </>
    )
  }

  return (
    <PerpsPopover open={open} onOpenChange={onOpenChange}>
      <PerpsPopoverAnchor ref={anchorRef}>{children}</PerpsPopoverAnchor>
      <PerpsPopoverContent
        p="l"
        width="var(--radix-popover-trigger-width)"
        // Shrink the list rather than run past the viewport.
        sx={{
          display: "flex",
          flexDirection: "column",
          maxHeight: "var(--radix-popover-content-available-height)",
        }}
        aria-label={t("select.title")}
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          searchRef.current?.focus({ preventScroll: true })
        }}
        // The header's pair button toggles the selector; let its click close
        // it instead of dismissing here and reopening on the same click.
        onInteractOutside={(e) => {
          const target = e.target
          if (
            target instanceof Element &&
            anchorRef.current?.contains(target.closest("button"))
          ) {
            e.preventDefault()
          }
        }}
      >
        <MarketSelectContent isWide searchRef={searchRef} onSelect={select} />
      </PerpsPopoverContent>
    </PerpsPopover>
  )
}
