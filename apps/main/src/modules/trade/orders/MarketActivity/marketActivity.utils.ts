import { ActivityTrade } from "@galacticcouncil/indexer/neckwork"
import { ChipVariant } from "@galacticcouncil/ui/components"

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
  swap: "trade.orders.marketActivity.kind.swap",
  dca: "trade.orders.marketActivity.kind.dca",
  dcaFailed: "trade.orders.marketActivity.kind.dcaFailed",
  otcPlace: "trade.orders.marketActivity.kind.otcPlace",
  otcFill: "trade.orders.marketActivity.kind.otcFill",
  otcPull: "trade.orders.marketActivity.kind.otcPull",
  limitPlace: "trade.orders.marketActivity.kind.limitPlace",
  limitFill: "trade.orders.marketActivity.kind.limitFill",
  limitCancel: "trade.orders.marketActivity.kind.limitCancel",
  limitExpire: "trade.orders.marketActivity.kind.limitExpire",
  dcaIntentPlace: "trade.orders.marketActivity.kind.dcaIntentPlace",
  dcaIntentFill: "trade.orders.marketActivity.kind.dcaIntentFill",
  dcaIntentCancel: "trade.orders.marketActivity.kind.dcaIntentCancel",
  dcaIntentExpire: "trade.orders.marketActivity.kind.dcaIntentExpire",
  dcaIntentTrade: "trade.orders.marketActivity.kind.dcaIntentTrade",
  crossChainSent: "trade.orders.marketActivity.kind.crossChainSent",
  crossChainSwap: "trade.orders.marketActivity.kind.crossChainSwap",
  crossChainRefunded: "trade.orders.marketActivity.kind.crossChainRefunded",
  crossChainFailed: "trade.orders.marketActivity.kind.crossChainFailed",
} as const

export type ActivityBadge = {
  readonly labelKey: (typeof BADGE_LABEL_KEYS)[keyof typeof BADGE_LABEL_KEYS]
  readonly variant: ChipVariant
}

const badge = (
  label: keyof typeof BADGE_LABEL_KEYS,
  variant: ChipVariant,
): ActivityBadge => ({ labelKey: BADGE_LABEL_KEYS[label], variant })

/**
 * One soft chip colour per kind, after neckwork's explorer: trade family warm,
 * intent family cool. OTC place/pull and intent cancel/expire share a colour,
 * as they do there; the label tells them apart.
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
      return badge(isDcaIntent ? "dcaIntentPlace" : "limitPlace", "purple")
    case "intentFill":
      return badge(isDcaIntent ? "dcaIntentFill" : "limitFill", "blue")
    case "intentDcaTrade":
      return badge("dcaIntentTrade", "pink")
    case "intentCancel":
      return badge(isDcaIntent ? "dcaIntentCancel" : "limitCancel", "tertiary")
    case "intentExpire":
      return badge(isDcaIntent ? "dcaIntentExpire" : "limitExpire", "tertiary")
    case "crossChainSwap":
      // The on-chain half always succeeds; the badge names the off-chain outcome
      switch (crossChain?.status) {
        case "SUCCESS":
          return badge("crossChainSwap", "orange")
        case "REFUNDED":
          return badge("crossChainRefunded", "tertiary")
        case "FAILED":
          return badge("crossChainFailed", "red")
        default:
          return badge("crossChainSent", "cyan")
      }
  }
}
