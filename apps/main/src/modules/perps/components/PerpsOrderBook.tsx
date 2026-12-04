import { Icon, Skeleton, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { ArrowDown, ArrowUp } from "lucide-react"
import { FC, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import {
  SBook,
  SBookHeader,
  SBookRow,
  SBookSkeletonRow,
  SMidRow,
} from "@/modules/perps/components/PerpsOrderBook.styled"
import { BookLevel, useOrderBook } from "@/modules/perps/PerpsPage.book"
import { getMarketPair } from "@/modules/perps/utils/pair"

/** Hyperliquid sends 20 levels a side; the card fits 9. */
const VISIBLE_LEVELS = 9

type Row = BookLevel & { total: number }

/** Digits are only comparable down a column when every row has the same scale. */
const decimalsOf = (value: string) => (value.split(".")[1] ?? "").length

const withTotals = (levels: BookLevel[]): Row[] => {
  let running = 0

  return levels.map((level) => {
    running += Number(level.sz)
    return { ...level, total: running }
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
  onClick: () => void
}

const BookRow: FC<RowProps> = ({
  row,
  maxTotal,
  priceDecimals,
  sizeDecimals,
  isBid,
  onClick,
}) => {
  const fixed = useFixedNumber()

  return (
    <SBookRow
      type="button"
      isBid={isBid}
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
        {fixed(row.sz, sizeDecimals)}
      </Text>
      <Text fs="p6" font="mono" align="right" color={getToken("text.medium")}>
        {fixed(row.total, sizeDecimals)}
      </Text>
    </SBookRow>
  )
}

const SKELETON_ROWS = Array.from({ length: VISIBLE_LEVELS }, (_, i) => i)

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
  onPriceSelect: (price: string) => void
}

export const PerpsOrderBook: FC<Props> = ({ symbol, coin, onPriceSelect }) => {
  const { t } = useTranslation("perps")
  const book = useOrderBook(coin)

  const view = useMemo(() => {
    if (!book) return null

    const bids = withTotals(book.bids.slice(0, VISIBLE_LEVELS))
    const asks = withTotals(book.asks.slice(0, VISIBLE_LEVELS))
    const all = [...bids, ...asks]
    const bestBid = Number(bids[0]?.px ?? 0)
    const bestAsk = Number(asks[0]?.px ?? 0)

    return {
      bids,
      asks,
      /** Shared by both sides, so the bars show which one is heavier. */
      maxTotal: Math.max(...all.map((l) => l.total)),
      priceDecimals: Math.max(...all.map((l) => decimalsOf(l.px)), 0),
      sizeDecimals: Math.max(...all.map((l) => decimalsOf(l.sz)), 0),
      mid: (bestAsk + bestBid) / 2,
    }
  }, [book])

  const headerColor = getToken("text.low")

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
          {t("book.size", { coin: getMarketPair(symbol).base })}
        </Text>
        <Text
          fs="p6"
          fw={500}
          transform="uppercase"
          align="right"
          color={headerColor}
        >
          {t("book.total")}
        </Text>
      </SBookHeader>

      {view ? (
        <>
          {[...view.asks].reverse().map((row) => (
            <BookRow
              key={`ask-${row.px}`}
              row={row}
              maxTotal={view.maxTotal}
              priceDecimals={view.priceDecimals}
              sizeDecimals={view.sizeDecimals}
              isBid={false}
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
              onClick={() => onPriceSelect(row.px)}
            />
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
