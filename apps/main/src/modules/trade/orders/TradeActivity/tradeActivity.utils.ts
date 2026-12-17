import { ActivityTrade } from "@galacticcouncil/indexer/neckwork"
import { ThemeToken } from "@galacticcouncil/ui/theme"

const MODULE_ACCOUNT_PREFIX = "0x6d6f646c" // "modl"

/**
 * Pallet id of a `modl` module account (`0x6d6f646c` + ASCII PalletId, zero
 * padded), e.g. "feeproc/". Null for any other account.
 */
export const getPalletId = (account: string): string | null => {
  if (!account.startsWith(MODULE_ACCOUNT_PREFIX)) return null

  const hex = account.slice(MODULE_ACCOUNT_PREFIX.length)
  let id = ""
  for (let i = 0; i + 1 < hex.length; i += 2) {
    const code = parseInt(hex.slice(i, i + 2), 16)
    if (code < 32 || code > 126) break
    id += String.fromCharCode(code)
  }

  return id.trim() || null
}

const BADGE_LABEL_KEYS = {
  swap: "trade.orders.tradeActivity.kind.swap",
  dca: "trade.orders.tradeActivity.kind.dca",
  dcaFailed: "trade.orders.tradeActivity.kind.dcaFailed",
  otcPlace: "trade.orders.tradeActivity.kind.otcPlace",
  otcFill: "trade.orders.tradeActivity.kind.otcFill",
  otcPull: "trade.orders.tradeActivity.kind.otcPull",
  limitPlace: "trade.orders.tradeActivity.kind.limitPlace",
  limitFill: "trade.orders.tradeActivity.kind.limitFill",
  limitCancel: "trade.orders.tradeActivity.kind.limitCancel",
  limitExpire: "trade.orders.tradeActivity.kind.limitExpire",
  dcaIntentPlace: "trade.orders.tradeActivity.kind.dcaIntentPlace",
  dcaIntentFill: "trade.orders.tradeActivity.kind.dcaIntentFill",
  dcaIntentCancel: "trade.orders.tradeActivity.kind.dcaIntentCancel",
  dcaIntentExpire: "trade.orders.tradeActivity.kind.dcaIntentExpire",
  dcaIntentTrade: "trade.orders.tradeActivity.kind.dcaIntentTrade",
  crossChainSent: "trade.orders.tradeActivity.kind.crossChainSent",
  crossChainSwap: "trade.orders.tradeActivity.kind.crossChainSwap",
  crossChainRefunded: "trade.orders.tradeActivity.kind.crossChainRefunded",
  crossChainFailed: "trade.orders.tradeActivity.kind.crossChainFailed",
} as const

export type ActivityBadge = {
  readonly labelKey: (typeof BADGE_LABEL_KEYS)[keyof typeof BADGE_LABEL_KEYS]
  readonly color: ThemeToken
  /** placed but not filled yet, shown faded */
  readonly isFaded?: boolean
}

type BadgeColor =
  | "red"
  | "orange"
  | "amber"
  | "lime"
  | "green"
  | "cyan"
  | "blue"
  | "purple"
  | "pink"
  | "muted"

const badge = (
  label: keyof typeof BADGE_LABEL_KEYS,
  color: BadgeColor,
): ActivityBadge => ({
  labelKey: BADGE_LABEL_KEYS[label],
  color: color === "muted" ? "text.low" : `tags.soft.${color}.foreground`,
})

const LIMIT_COLOR: BadgeColor = "purple"

/**
 * One soft text colour per kind, after neckwork's explorer: trade family warm,
 * intent family cool. OTC place/pull and intent cancel/expire share a colour,
 * as they do there; the label tells them apart. Limit orders keep one colour
 * whatever happened to them, except a cancel, which stays grey.
 */
export const getActivityBadge = ({
  kind,
  intent,
  crossChain,
}: Pick<ActivityTrade, "kind" | "intent" | "crossChain">): ActivityBadge => {
  const isDcaIntent = intent?.kind === "dca"

  switch (kind) {
    case "swap":
      return badge("swap", "orange")
    case "dca":
      return badge("dca", "amber")
    case "dcaFailed":
      return badge("dcaFailed", "red")
    case "otcPlace":
      return badge("otcPlace", "lime")
    case "otcPull":
      return badge("otcPull", "lime")
    case "otcFill":
      return badge("otcFill", "green")
    case "intentPlace":
      return {
        ...(isDcaIntent
          ? badge("dcaIntentPlace", "purple")
          : badge("limitPlace", LIMIT_COLOR)),
        isFaded: true,
      }
    case "intentFill":
      return isDcaIntent
        ? badge("dcaIntentFill", "blue")
        : badge("limitFill", LIMIT_COLOR)
    case "intentDcaTrade":
      return badge("dcaIntentTrade", "pink")
    case "intentCancel":
      return isDcaIntent
        ? badge("dcaIntentCancel", "muted")
        : badge("limitCancel", "muted")
    case "intentExpire":
      return isDcaIntent
        ? badge("dcaIntentExpire", "muted")
        : badge("limitExpire", LIMIT_COLOR)
    case "crossChainSwap":
      // The on-chain half always succeeds; the badge names the off-chain outcome
      switch (crossChain?.status) {
        case "SUCCESS":
          return badge("crossChainSwap", "orange")
        case "REFUNDED":
          return badge("crossChainRefunded", "muted")
        case "FAILED":
          return badge("crossChainFailed", "red")
        default:
          return badge("crossChainSent", "cyan")
      }
  }
}
