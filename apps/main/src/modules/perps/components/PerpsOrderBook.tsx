import { Icon, Skeleton, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { ArrowDown, ArrowUp } from "lucide-react"
import { FC, useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import {
  SBook,
  SBookHeader,
  SBookRow,
  SBookSkeletonRow,
  SMidRow,
} from "@/modules/perps/components/PerpsOrderBook.styled"
import { SizeUnit } from "@/modules/perps/components/PerpsOrderTicket.utils"
import { BookLevel, useOrderBook } from "@/modules/perps/PerpsPage.book"
import { getMarketPair } from "@/modules/perps/utils/pair"

/** Hyperliquid sends 20 levels a side; the card fits 9. */
const VISIBLE_LEVELS = 9

/** `size` and `total` are in the book's unit: the base coin, or USDC. */
type Row = BookLevel & { size: number; total: number }

/**
 * Digits are only comparable down a column when every row has the same scale.
 * Trailing zeros don't count: Hyperliquid sends whole prices as `50636.0`.
 */
const decimalsOf = (value: string) =>
  (value.split(".")[1] ?? "").replace(/0+$/, "").length

const withTotals = (levels: BookLevel[], unit: SizeUnit): Row[] => {
  let running = 0

  return levels.map((level) => {
    const size =
      unit === "base" ? Number(level.sz) : Number(level.sz) * Number(level.px)
    running += size
    return { ...level, size, total: running }
  })
}

const useFixedNumber = () => {
  const { t } = useTranslation("common")

  return (value: string | number, decimals: number) =>
    t("number", {
      value,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
}

type RowProps = {
  row: Row
  maxTotal: number
  priceDecimals: number
  sizeDecimals: number
  isBid: boolean
  /** Whether a row mounting now is a level that just appeared. */
  isLive: boolean
  onClick: () => void
}

const BookRow: FC<RowProps> = ({
  row,
  maxTotal,
  priceDecimals,
  sizeDecimals,
  isBid,
  isLive,
  onClick,
}) => {
  const fixed = useFixedNumber()
  // Read once: rows are keyed by price, so a mount is a new level.
  const [isNew] = useState(isLive)

  return (
    <SBookRow
      type="button"
      isBid={isBid}
      isNew={isNew}
      style={{ backgroundSize: `${(row.total / maxTotal) * 100}% 100%` }}
      onClick={onClick}
    >
      <Text
        fs="p6"
        font="mono"
        align="left"
        color={getToken(
          isBid ? "details.values.positive" : "details.values.negative",
        )}
      >
        {fixed(row.px, priceDecimals)}
      </Text>
      <Text fs="p6" font="mono" align="right">
        {fixed(row.size, sizeDecimals)}
      </Text>
      <Text fs="p6" font="mono" align="right" color={getToken("text.medium")}>
        {fixed(row.total, sizeDecimals)}
      </Text>
    </SBookRow>
  )
}

const SKELETON_ROWS = Array.from({ length: VISIBLE_LEVELS }, (_, i) => i)

/** Blank rows that keep both sides at VISIBLE_LEVELS when the book is thin. */
const padRows = (levels: unknown[]) => SKELETON_ROWS.slice(levels.length)

const BookRowSkeleton = () => (
  <SBookSkeletonRow>
    <Skeleton />
  </SBookSkeletonRow>
)

type Direction = "up" | "down" | null

/** Direction of the last change; kept while the value stays put. */
const useDirection = (value: number) => {
  const [state, setState] = useState<{ value: number; direction: Direction }>({
    value,
    direction: null,
  })

  if (value !== state.value) {
    setState({ value, direction: value > state.value ? "up" : "down" })
  }

  return state.direction
}

const MidPrice: FC<{ mid: number; decimals: number }> = ({ mid, decimals }) => {
  const { t } = useTranslation("common")
  const direction = useDirection(mid)

  const color =
    direction === "up"
      ? getToken("details.values.positive")
      : direction === "down"
        ? getToken("details.values.negative")
        : getToken("text.high")

  return (
    <SMidRow>
      <Text fs="p3" font="mono" fw={600} color={color}>
        {/* The mid of two ticks can land half a tick between them. */}
        {t("number", {
          value: mid,
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals + 1,
        })}
      </Text>
      {direction && (
        <Icon
          size="s"
          color={color}
          component={direction === "up" ? ArrowUp : ArrowDown}
        />
      )}
    </SMidRow>
  )
}

type Props = {
  symbol: string
  coin: string
  /** Follows the order ticket's size unit. */
  sizeUnit: SizeUnit
  onPriceSelect: (price: string) => void
}

export const PerpsOrderBook: FC<Props> = ({
  symbol,
  coin,
  sizeUnit,
  onPriceSelect,
}) => {
  const { t } = useTranslation("perps")
  const book = useOrderBook(coin)

  // False while the snapshot renders, so only levels arriving after it flash.
  const hasBook = !!book
  const [isLive, setIsLive] = useState(false)
  useEffect(() => setIsLive(hasBook), [hasBook])

  const view = useMemo(() => {
    if (!book) return null

    const bids = withTotals(book.bids.slice(0, VISIBLE_LEVELS), sizeUnit)
    const asks = withTotals(book.asks.slice(0, VISIBLE_LEVELS), sizeUnit)
    const all = [...bids, ...asks]
    const bestBid = Number(bids[0]?.px ?? 0)
    const bestAsk = Number(asks[0]?.px ?? 0)

    return {
      bids,
      asks,
      /** Shared by both sides, so the bars show which one is heavier. */
      maxTotal: Math.max(...all.map((l) => l.total)),
      priceDecimals: Math.max(...all.map((l) => decimalsOf(l.px)), 0),
      // USDC amounts read as whole dollars.
      sizeDecimals:
        sizeUnit === "base"
          ? Math.max(...all.map((l) => decimalsOf(l.sz)), 0)
          : 0,
      mid: (bestAsk + bestBid) / 2,
    }
  }, [book, sizeUnit])

  const headerColor = getToken("text.low")
  const unitCoin = getMarketPair(symbol)[sizeUnit]

  return (
    <SBook gap="xs">
      <SBookHeader>
        <Text fs="p6" fw={500} transform="uppercase" color={headerColor}>
          {t("book.price")}
        </Text>
        <Text
          fs="p6"
          fw={500}
          transform="uppercase"
          align="right"
          color={headerColor}
        >
          {t("book.size", { coin: unitCoin })}
        </Text>
        <Text
          fs="p6"
          fw={500}
          transform="uppercase"
          align="right"
          color={headerColor}
        >
          {t("book.total", { coin: unitCoin })}
        </Text>
      </SBookHeader>

      {view ? (
        <>
          {padRows(view.asks).map((i) => (
            <SBookSkeletonRow key={`ask-pad-${i}`} />
          ))}
          {[...view.asks].reverse().map((row) => (
            <BookRow
              key={`ask-${row.px}`}
              row={row}
              maxTotal={view.maxTotal}
              priceDecimals={view.priceDecimals}
              sizeDecimals={view.sizeDecimals}
              isBid={false}
              isLive={isLive}
              onClick={() => onPriceSelect(row.px)}
            />
          ))}

          {/* Keyed by coin so a market switch doesn't read as a price move. */}
          <MidPrice key={coin} mid={view.mid} decimals={view.priceDecimals} />

          {view.bids.map((row) => (
            <BookRow
              key={`bid-${row.px}`}
              row={row}
              maxTotal={view.maxTotal}
              priceDecimals={view.priceDecimals}
              sizeDecimals={view.sizeDecimals}
              isBid
              isLive={isLive}
              onClick={() => onPriceSelect(row.px)}
            />
          ))}
          {padRows(view.bids).map((i) => (
            <SBookSkeletonRow key={`bid-pad-${i}`} />
          ))}
        </>
      ) : (
        <>
          {SKELETON_ROWS.map((i) => (
            <BookRowSkeleton key={`ask-${i}`} />
          ))}
          <SMidRow>
            <Skeleton width="6em" height="1.2em" />
          </SMidRow>
          {SKELETON_ROWS.map((i) => (
            <BookRowSkeleton key={`bid-${i}`} />
          ))}
        </>
      )}
    </SBook>
  )
}
