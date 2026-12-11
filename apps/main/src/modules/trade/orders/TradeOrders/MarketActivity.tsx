import {
  DataTable,
  Flex,
  ScrollArea,
  Spinner,
} from "@galacticcouncil/ui/components"
import { pxToRem } from "@galacticcouncil/ui/utils"
import { FC, useEffect, useRef, useState } from "react"

import { useMarketActivityColumns } from "@/modules/trade/orders/MarketActivity/MarketActivity.columns"
import { useMarketActivityData } from "@/modules/trade/orders/MarketActivity/useMarketActivityData"
import { OrdersEmptyState } from "@/modules/trade/orders/OrdersEmptyState"

const LOAD_MORE_THRESHOLD_PX = 300

// header (44) + 10 rows (60 each)
const SCROLL_HEIGHT_PX = 44 + 10 * 60

export const MarketActivity: FC = () => {
  const [isAtTop, setIsAtTop] = useState(true)

  const columns = useMarketActivityColumns()
  const {
    rows,
    isLoading,
    isError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useMarketActivityData(isAtTop)

  // ScrollArea takes no onScroll, so listen on its viewport
  const viewportRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return

    const onScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = viewport

      setIsAtTop(scrollTop === 0)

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
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

  return (
    <ScrollArea height={pxToRem(SCROLL_HEIGHT_PX)} viewportRef={viewportRef}>
      <DataTable
        columns={columns}
        data={rows}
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
