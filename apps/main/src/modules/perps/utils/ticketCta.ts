import { MIN_ORDER_NOTIONAL_USD } from "@galacticcouncil/hyperliquid/config"

/** The order ticket's CTA, one step of the ladder (spec §6.6). */
export type TicketCta =
  | "connectWallet"
  | "evmRequired"
  | "loading"
  | "enableTrading"
  | "deposit"
  | "transfer"
  | "enterPrice"
  | "enterSize"
  | "minimum"
  | "insufficientMargin"
  | "invalidTpsl"
  | "place"

export type TicketCtaInput = {
  hasWallet: boolean
  /** Only an EVM signer can trade on Hyperliquid. */
  isEvm: boolean
  /** Approval, account or balance data hasn't arrived yet. */
  isLoading: boolean
  isBuilderApproved: boolean
  /** Hyperliquid rejects every action, the approval too, before a deposit. */
  hasHyperliquidAccount: boolean
  /** Collateral the order can draw on, in USDC. */
  balance: number
  /** USDC in the account's other balance, spot or perps, that can be moved in. */
  transferable: number
  isLimit: boolean
  limitPrice: number
  /** Base size, floored to the market's size decimals. */
  size: number
  maxSize: number
  orderValue: number
  isLong: boolean
  /** Mark for a market order, the limit price for a limit order. */
  entry: number
  tp?: number | null
  sl?: number | null
}

/** TP above entry and SL below it for a long; the reverse for a short. */
export const isTpslValid = ({
  isLong,
  entry,
  tp,
  sl,
}: Pick<TicketCtaInput, "isLong" | "entry" | "tp" | "sl">): boolean => {
  const side = isLong ? 1 : -1
  const tpOk = !tp || (tp > 0 && side * (tp - entry) > 0)
  const slOk = !sl || (sl > 0 && side * (sl - entry) < 0)
  return tpOk && slOk
}

/** The first step that applies wins. */
export const getTicketCta = (input: TicketCtaInput): TicketCta => {
  if (!input.hasWallet) return "connectWallet"
  if (!input.isEvm) return "evmRequired"
  if (input.isLoading) return "loading"
  // An address that never deposited can't approve, so it falls through to
  // Deposit and gets Enable trading once the funds land.
  if (!input.isBuilderApproved && input.hasHyperliquidAccount)
    return "enableTrading"
  if (input.balance <= 0) return input.transferable > 0 ? "transfer" : "deposit"
  if (input.isLimit && input.limitPrice <= 0) return "enterPrice"
  if (input.size <= 0) return "enterSize"
  if (input.orderValue < MIN_ORDER_NOTIONAL_USD) return "minimum"
  if (input.size > input.maxSize) return "insufficientMargin"
  if (!isTpslValid(input)) return "invalidTpsl"
  return "place"
}
