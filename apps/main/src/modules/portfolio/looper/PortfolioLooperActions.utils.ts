import { CircleMinus, CirclePlus, CircleX } from "lucide-react"

import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

const DEPOSIT = [
  { action: "deposit", labelKey: "add", icon: CirclePlus },
] as const
const WITHDRAW = [
  { action: "withdraw", labelKey: "withdraw", icon: CircleMinus },
] as const
const CLOSE = [{ action: "close", labelKey: "close", icon: CircleX }] as const

type PortfolioLooperActionsOptions = Pick<
  LooperPositionRow,
  "canDeposit" | "canExit"
>

export const getPortfolioLooperActions = ({
  canDeposit,
  canExit,
}: PortfolioLooperActionsOptions) => [
  ...(canDeposit ? DEPOSIT : []),
  ...(canExit ? WITHDRAW : []),
  ...(canExit ? CLOSE : []),
]

export type PortfolioLooperMenuAction = ReturnType<
  typeof getPortfolioLooperActions
>[number]
