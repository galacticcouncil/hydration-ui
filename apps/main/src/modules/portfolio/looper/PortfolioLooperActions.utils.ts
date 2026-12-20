import { ArrowUpFromLine, Plus, X } from "lucide-react"

import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"

const DEPOSIT = [{ action: "deposit", labelKey: "add", icon: Plus }] as const
const EXIT = [
  { action: "withdraw", labelKey: "withdraw", icon: ArrowUpFromLine },
  { action: "close", labelKey: "close", icon: X },
] as const

export const getPortfolioLooperActions = ({
  canDeposit,
  canExit,
}: Pick<LooperPositionRow, "canDeposit" | "canExit">) => [
  ...(canDeposit ? DEPOSIT : []),
  ...(canExit ? EXIT : []),
]

export type PortfolioLooperMenuAction = ReturnType<
  typeof getPortfolioLooperActions
>[number]
