import { ChainErrorState } from "@/api/errors"
import { TransactionStatusVariant } from "@/components/TransactionItem/TransactionStatus.styled"
import { TAsset } from "@/providers/assetsProvider"

export enum DcaScheduleStatus {
  Created = "Created",
  Completed = "Completed",
  Terminated = "Terminated",
  Cancelled = "Cancelled",
}

export const DCA_HISTORY_ORDER_STATUSES = [
  DcaScheduleStatus.Completed,
  DcaScheduleStatus.Terminated,
  DcaScheduleStatus.Cancelled,
] as const

export const isDcaScheduleStatus = (
  status: unknown,
): status is DcaScheduleStatus =>
  Object.values(DcaScheduleStatus).includes(status as DcaScheduleStatus)

export enum OrderKind {
  Dca = "dca",
  DcaRolling = "dcaRolling",
  Limit = "limit",
}

export type OrderData = {
  readonly kind: OrderKind
  readonly scheduleId: number
  readonly from: TAsset
  readonly fromAmountBudget: string | null
  readonly fromAmountExecuted: string | null
  readonly fromAmountRemaining: string | null
  readonly singleTradeSize: string | null
  readonly to: TAsset
  readonly toAmountExecuted: string | null
  readonly status: DcaScheduleStatus | null
  readonly date: Date | null
  readonly blocksPeriod: string | null
  readonly isOpenBudget: boolean
}

export type PastExecutionData = {
  readonly id: string
  readonly status: TransactionStatusVariant
  readonly amountIn: string
  readonly amountOut: string
  readonly timestamp: Date | null
  readonly link: string | null
  readonly errorState: ChainErrorState | null
}
