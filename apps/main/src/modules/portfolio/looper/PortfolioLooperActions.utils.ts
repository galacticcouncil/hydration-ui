import { ArrowUpFromLine, Plus, SlidersHorizontal, X } from "lucide-react"

import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

const DEPOSIT = [{ action: "deposit", labelKey: "add", icon: Plus }] as const
const WITHDRAW = [
  { action: "withdraw", labelKey: "withdraw", icon: ArrowUpFromLine },
] as const
const TRADE_LIMIT = [
  {
    action: "tradeLimit",
    labelKey: "strategies:looper.action.editTradeLimit",
    icon: SlidersHorizontal,
  },
] as const
const CLOSE = [{ action: "close", labelKey: "close", icon: X }] as const

type PortfolioLooperActionsOptions = Pick<
  LooperPositionRow,
  "canDeposit" | "canExit"
> & { canEditTradeLimit?: boolean }

export const getPortfolioLooperActions = ({
  canDeposit,
  canExit,
  canEditTradeLimit = false,
}: PortfolioLooperActionsOptions) => [
  ...(canDeposit ? DEPOSIT : []),
  ...(canExit ? WITHDRAW : []),
  ...(canEditTradeLimit ? TRADE_LIMIT : []),
  ...(canExit ? CLOSE : []),
]

export type PortfolioLooperMenuAction = ReturnType<
  typeof getPortfolioLooperActions
>[number]
