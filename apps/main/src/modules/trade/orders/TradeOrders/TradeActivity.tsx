import { keyframes } from "@emotion/react"
import {
  DataTable,
  Flex,
  ScrollArea,
  Spinner,
} from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { FC, useEffect, useMemo, useRef, useState } from "react"

import { OrdersEmptyState } from "@/modules/trade/orders/OrdersEmptyState"
import { useTradeActivityColumns } from "@/modules/trade/orders/TradeActivity/TradeActivity.columns"
import { useTradeActivityData } from "@/modules/trade/orders/TradeActivity/useTradeActivityData"

const LOAD_MORE_THRESHOLD_PX = 300
const IDLE_RETURN_MS = 30_000

// header (44) + 10 rows (60 each)
const SCROLL_HEIGHT_PX = 44 + 10 * 60

const FLASH_MS = 1500

// keyframes can't read theme tokens, so the color comes in as --flash-color
const flash = keyframes({
  from: { backgroundColor: "var(--flash-color)" },
  to: { backgroundColor: "transparent" },
})

export const TradeActivity: FC = () => {
  const [isAtTop, setIsAtTop] = useState(true)

  const columns = useTradeActivityColumns()
  const {
    rows,
    resetToLatest,
    isLoading,
    isError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useTradeActivityData(isAtTop)

  // Rows a refetch put above the previous top row; the first load and
  // "load more" add none, so they don't flash
  const [newIds, setNewIds] = useState<ReadonlySet<string>>(new Set())
  const prevTopId = useRef<string>(undefined)

  useEffect(() => {
    const prev = prevTopId.current
    prevTopId.current = rows[0]?.id
    if (!prev) return

    const prevIndex = rows.findIndex((row) => row.id === prev)
    if (prevIndex > 0) {
      setNewIds(new Set(rows.slice(0, prevIndex).map((row) => row.id)))
    }
  }, [rows])

  // Drop the flash style once it has played, so a paused or restarted
  // animation (hidden tab, remounted row) can't leave the color behind
  useEffect(() => {
    if (!newIds.size) return
    const timeout = setTimeout(() => setNewIds(new Set()), FLASH_MS)
    return () => clearTimeout(timeout)
  }, [newIds])

  const flashColumns = useMemo(
    () =>
      columns.map((column) => ({
        ...column,
        meta: {
          ...column.meta,
          sxFn: (row: (typeof rows)[number]) =>
            newIds.has(row.id)
              ? {
                  ...column.meta?.sx,
                  "--flash-color": getToken("accents.info.primary"),
                  animation: `${flash} ${FLASH_MS}ms ease-out`,
                }
              : (column.meta?.sx ?? {}),
        },
      })),
    [columns, newIds],
  )

  // ScrollArea takes no onScroll, so listen on its viewport
  const viewportRef = useRef<HTMLDivElement>(null)

  // Scrolled down and left alone for IDLE_RETURN_MS: go back to the top and,
  // once there, refetch the newest page and resume the live refetch
  const idleTimeout = useRef<ReturnType<typeof setTimeout>>(undefined)
  const isReturning = useRef(false)

  useEffect(() => () => clearTimeout(idleTimeout.current), [])

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return

    const onScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = viewport

      setIsAtTop(scrollTop === 0)

      clearTimeout(idleTimeout.current)
      if (scrollTop === 0) {
        if (isReturning.current) resetToLatest()
        isReturning.current = false
      } else if (!isReturning.current) {
        idleTimeout.current = setTimeout(() => {
          isReturning.current = true
          viewport.scrollTo({ top: 0, behavior: "smooth" })
        }, IDLE_RETURN_MS)
      }

      if (
        scrollHeight - scrollTop - clientHeight < LOAD_MORE_THRESHOLD_PX &&
        hasNextPage &&
        !isFetchingNextPage
      ) {
        fetchNextPage()
      }
    }

    viewport.addEventListener("scroll", onScroll)
    return () => viewport.removeEventListener("scroll", onScroll)
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, resetToLatest])

  return (
    <ScrollArea height={pxToRem(SCROLL_HEIGHT_PX)} viewportRef={viewportRef}>
      <DataTable
        columns={flashColumns}
        data={rows}
        getRowId={(row) => row.id}
        size="small"
        isLoading={isLoading}
        sx={{ "& thead": { position: "sticky", top: 0, zIndex: 2 } }}
        // Not getExternalLink: a row-wide <a> can't hold the account link
        onRowClick={(row) =>
          row.link && window.open(row.link, "_blank", "noopener")
        }
        emptyState={<OrdersEmptyState isError={isError} />}
      />
      {isFetchingNextPage && (
        <Flex justify="center" py="m">
          <Spinner />
        </Flex>
      )}
    </ScrollArea>
  )
}
