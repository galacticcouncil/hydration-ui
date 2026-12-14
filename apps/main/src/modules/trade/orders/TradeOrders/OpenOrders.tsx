import { DataTable, Modal } from "@galacticcouncil/ui/components"
import { FC, useMemo, useState } from "react"

import { PaginationProps } from "@/hooks/useDataTableUrlPagination"
import { DcaOrderDetailsModal } from "@/modules/trade/orders/DcaOrderDetailsModal"
import {
  getXcTwapInfo,
  IntentDcaOrderData,
  isIntentOrder,
  OrderData,
  orderKey,
  OrderKind,
} from "@/modules/trade/orders/lib/orderData"
import { useDcaPeriodMs } from "@/modules/trade/orders/lib/useDcaPeriodMs"
import { useRemoveIntent } from "@/modules/trade/orders/lib/useRemoveIntent"
import { LimitOrderDetailsModal } from "@/modules/trade/orders/LimitOrderDetailsModal"
import { useOpenOrdersColumns } from "@/modules/trade/orders/OpenOrders/OpenOrders.columns"
import { OrdersEmptyState } from "@/modules/trade/orders/OrdersEmptyState"
import { useIntentEnrichment } from "@/modules/trade/orders/TradeOrders/lib/useIntentEnrichment"
import { PastExecutionsIntent } from "@/modules/trade/orders/TradeOrders/PastExecutionsIntent"
import { XcTwapCancelModalContent } from "@/modules/trade/orders/XcTwapCancelModalContent"
import { useNeckworkEnabled } from "@/states/neckwork"

type Props = {
  readonly paginationProps: PaginationProps
  readonly orders: Array<OrderData>
  readonly isLoading: boolean
  readonly isError: boolean
}

export const OpenOrders: FC<Props> = ({
  paginationProps,
  orders,
  isLoading: isOrdersLoading,
  isError,
}) => {
  const [detailKey, setDetailKey] = useState<string | null>(null)
  const [cancellingXc, setCancellingXc] = useState<IntentDcaOrderData | null>(
    null,
  )
  const removeIntent = useRemoveIntent()

  const neckworkEnabled = useNeckworkEnabled()

  const intentOrders = useMemo(() => orders.filter(isIntentOrder), [orders])
  const { orders: allOrders, refetch: refetchIntents } =
    useIntentEnrichment(intentOrders)

  const columns = useOpenOrdersColumns()

  const detail = allOrders.find((order) => orderKey(order) === detailKey)
  const periodMs = useDcaPeriodMs(detail)

  const close = () => {
    setDetailKey(null)
    setCancellingXc(null)
  }

  const isLoading = isOrdersLoading
  const cancellingXcInfo = cancellingXc && getXcTwapInfo(cancellingXc)

  return (
    <>
      <DataTable
        size="small"
        data={allOrders}
        columns={columns}
        isLoading={isLoading}
        paginated
        {...paginationProps}
        onRowClick={(order) => {
          if (neckworkEnabled) {
            void refetchIntents()
          }
          setDetailKey(orderKey(order))
        }}
        emptyState={<OrdersEmptyState isError={isError} />}
      />
      <Modal open={!!detail || !!cancellingXc} onOpenChange={close}>
        {cancellingXc && cancellingXcInfo ? (
          <XcTwapCancelModalContent
            xc={cancellingXcInfo}
            onConfirm={() =>
              removeIntent.mutate(cancellingXc, { onSuccess: close })
            }
            onClose={() => setCancellingXc(null)}
          />
        ) : (
          detail &&
          (detail.kind === OrderKind.Limit ? (
            <LimitOrderDetailsModal
              details={detail}
              onCancel={close}
              pastExecutions={
                // An all-or-nothing intent resolves whole or not at all, so
                // there are no parts to list.
                detail.isPartiallyFillable ? (
                  <PastExecutionsIntent intentId={detail.intentId} />
                ) : undefined
              }
            />
          ) : (
            isIntentOrder(detail) && (
              <DcaOrderDetailsModal
                details={detail}
                pastExecutions={
                  <PastExecutionsIntent
                    intentId={detail.intentId}
                    periodMs={periodMs}
                  />
                }
                onTerminate={
                  // A pending xc swap can't be cancelled; its intent expires
                  getXcTwapInfo(detail)?.kind === "swap"
                    ? null
                    : () => {
                        if (getXcTwapInfo(detail)) {
                          setCancellingXc(detail)
                          return
                        }

                        removeIntent.mutate(detail, { onSuccess: close })
                      }
                }
              />
            )
          ))
        )}
      </Modal>
    </>
  )
}
