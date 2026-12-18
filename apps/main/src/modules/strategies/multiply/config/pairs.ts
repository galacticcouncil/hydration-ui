import {
  APYUSD_ASSET_ID,
  DOT_ASSET_ID,
  ETH_ASSET_ID,
  getAddressFromAssetId,
  HDX_ASSET_ID,
  HOLLAR_ASSET_ID,
  HUSDC_WH_ASSET_ID,
  HUSDT_WH_ASSET_ID,
  PRIME_ASSET_ID,
  PRIME_STABLESWAP_ASSET_ID,
  VDOT_ASSET_ID,
} from "@galacticcouncil/utils"
import { type Hex, parseUnits } from "viem"

import { HOLLAR_ADDRESS } from "@/modules/strategies/bil/config/constants"
import { CUSTOM_LOOPS_ENABLED } from "@/modules/strategies/multiply/config/constants"

export const LOOPER_FACTORY: Hex = "0xc9Efdc68F8a107A27aB4ac614Eb3c5eD25B95522"
// mainnet: first block where eth_getCode(LOOPER_FACTORY) is non-empty (17514218 returns 0x)
export const LOOPER_FACTORY_DEPLOY_BLOCK = 17_514_219n

export type MultiplyPair = {
  slug: string
  collateralAssetId: string
  debtAssetId: string
  collateral: Hex
  aCollateral: Hex
  debt: Hex
  variableDebt: Hex
  aCollateralAssetId: number
  eMode: number
  // WAD
  minHf: bigint
  stepHf: bigint
  feeAssetId: string
  feeAsset: Hex
  // fee asset base units
  feeReserve: bigint
  feeBudget: bigint
}

// What every pair shares unless it is tuned: presets and custom loops alike.
const MULTIPLY_DEFAULTS = {
  minHf: parseUnits("1.10", 18),
  stepHf: parseUnits("1.05", 18),
  feeAssetId: HDX_ASSET_ID,
  feeAsset: getAddressFromAssetId(HDX_ASSET_ID) as Hex,
  // ponytail: placeholders until the lark3 measurement ticket (#101) sizes the per-callback fee
  feeReserve: parseUnits("5", 12),
  feeBudget: parseUnits("100", 12),
} satisfies Partial<MultiplyPair>

// The first is the one the open form falls back to, so it has to be enabled.
export const MULTIPLY_PAIRS: [MultiplyPair, ...MultiplyPair[]] = [
  {
    ...MULTIPLY_DEFAULTS,
    slug: "vdot-dot",
    collateralAssetId: VDOT_ASSET_ID,
    debtAssetId: DOT_ASSET_ID,
    collateral: getAddressFromAssetId(VDOT_ASSET_ID) as Hex,
    aCollateral: "0x0e13b904F4168F93814216B6874cA8349457f263",
    debt: getAddressFromAssetId(DOT_ASSET_ID) as Hex,
    variableDebt: "0x34321CB7334807eb718B3E1DdFaEb0c6c0403F1A",
    aCollateralAssetId: 1005,
    // DOT-correlated category, entered by the position contract on open
    eMode: 2,
  },
  {
    ...MULTIPLY_DEFAULTS,
    slug: "prime-hollar",
    collateralAssetId: PRIME_ASSET_ID,
    debtAssetId: HOLLAR_ASSET_ID,
    collateral: getAddressFromAssetId(PRIME_ASSET_ID) as Hex,
    aCollateral: "0x4C892a298A9C6b4cEd988b3D6E9CF93333aADcF7",
    debt: HOLLAR_ADDRESS,
    variableDebt: "0x342923782cCaEBf9c38DD9cb40436e82C42c73B5",
    aCollateralAssetId: 1043,
    eMode: 0,
  },
]

// Registry ids; the Wormhole stables, not the Asset Hub ones sharing their tickers.
const TBTC = "1000765"
const SOL = "1000752"
const PAXG = "39"
export const USDT_WH = "23"
export const USDC_WH = "21"
const EURC = "44"

// USD assets outside eMode, counted as the Stablecoins category when sorting
// positions into Yield and Directional: SIGIL, 2-Pool-BIL, 2-Pool-apyUSD by id.
export const USD_PEGGED = [
  HOLLAR_ASSET_ID,
  PRIME_ASSET_ID,
  PRIME_STABLESWAP_ASSET_ID,
  APYUSD_ASSET_ID,
  "816",
  "10055",
  "146",
]

// what Long and Short trade
const CRYPTO = [TBTC, ETH_ASSET_ID, SOL, PAXG, DOT_ASSET_ID]
const STABLES = [USDT_WH, USDC_WH, EURC]

/** A directional trade of a crypto asset against a stablecoin. */
export type TradeSide = "long" | "short"

/** A listed loop: any of its collaterals against any of its debts. */
export type LoopGroup = {
  slug: string
  /** whether it is listed and takes new positions; open ones stay manageable */
  enabled: boolean
  /** Long and Short are shown by name; the others read as their pair */
  name?: TradeSide
  collaterals: string[]
  debts: string[]
  /** what a new position may borrow, when fewer than `debts` */
  openDebts?: string[]
  /** rated Low whatever the price history says */
  lowRisk?: true
}

// The list's rows, in order. A pair belongs to at most one group.
export const LOOP_GROUPS: LoopGroup[] = [
  {
    slug: "crypto-bull",
    enabled: true,
    name: "long",
    collaterals: CRYPTO,
    debts: [...STABLES, HOLLAR_ASSET_ID],
    openDebts: [HOLLAR_ASSET_ID],
  },
  {
    slug: "crypto-bear",
    enabled: true,
    name: "short",
    collaterals: STABLES,
    debts: CRYPTO,
  },
  {
    slug: "vdot-dot",
    enabled: true,
    collaterals: [VDOT_ASSET_ID],
    debts: [DOT_ASSET_ID],
  },
  {
    slug: "prime-hollar",
    enabled: false,
    collaterals: [PRIME_ASSET_ID],
    debts: [HOLLAR_ASSET_ID],
    lowRisk: true,
  },
  {
    slug: "husdt-wh",
    enabled: false,
    collaterals: [HUSDT_WH_ASSET_ID],
    debts: [USDT_WH, USDC_WH],
  },
  {
    slug: "husdc-wh",
    enabled: false,
    collaterals: [HUSDC_WH_ASSET_ID],
    debts: [USDT_WH, USDC_WH],
  },
]

export const isInGroup = (
  group: LoopGroup,
  collateralAssetId: string,
  debtAssetId: string,
) =>
  group.collaterals.includes(collateralAssetId) &&
  group.debts.includes(debtAssetId)

/** The debts a group offers to a new position. */
export const getOpenDebts = (group: LoopGroup) => group.openDebts ?? group.debts

/** Whether a new position on the group can take this pair. */
export const isOfferedInGroup = (
  group: LoopGroup,
  collateralAssetId: string,
  debtAssetId: string,
) =>
  group.collaterals.includes(collateralAssetId) &&
  getOpenDebts(group).includes(debtAssetId)

export const findLoopGroup = (collateralAssetId: string, debtAssetId: string) =>
  LOOP_GROUPS.find((g) => isInGroup(g, collateralAssetId, debtAssetId))

export const isNamedGroup = (
  group?: LoopGroup,
): group is LoopGroup & { name: TradeSide } => !!group?.name

/** Whether a pair takes new positions. */
export const isLoopEnabled = (collateralAssetId: string, debtAssetId: string) =>
  findLoopGroup(collateralAssetId, debtAssetId)?.enabled ?? CUSTOM_LOOPS_ENABLED

/**
 * Whether the yield form offers a pair. Longs and shorts have forms of their
 * own; it takes them too only when it picks from the whole market.
 */
export const isYieldLoopEnabled = (
  collateralAssetId: string,
  debtAssetId: string,
) =>
  isLoopEnabled(collateralAssetId, debtAssetId) &&
  (CUSTOM_LOOPS_ENABLED ||
    !isNamedGroup(findLoopGroup(collateralAssetId, debtAssetId)))

const CUSTOM_LOOP_PREFIX = "custom-"

/** The preset's slug, else one under the pair's group, else a custom loop's. */
export const getLoopSlug = (collateralAssetId: string, debtAssetId: string) => {
  const preset = findPairByAssets(
    MULTIPLY_PAIRS,
    collateralAssetId,
    debtAssetId,
  )
  if (preset) return preset.slug
  const group = findLoopGroup(collateralAssetId, debtAssetId)
  const prefix = group ? `${group.slug}-` : CUSTOM_LOOP_PREFIX
  return `${prefix}${collateralAssetId}-${debtAssetId}`
}

export const isCustomLoop = (pair: Pick<MultiplyPair, "slug">) =>
  pair.slug.startsWith(CUSTOM_LOOP_PREFIX)

export const findPairByAssets = (
  pairs: MultiplyPair[],
  collateralAssetId: string,
  debtAssetId: string,
) =>
  pairs.find(
    (p) =>
      p.collateralAssetId === collateralAssetId &&
      p.debtAssetId === debtAssetId,
  )

/** A loop from the reserves' own addresses and ids, everything else the defaults. */
export const buildLoop = (
  loop: Pick<
    MultiplyPair,
    | "collateralAssetId"
    | "debtAssetId"
    | "collateral"
    | "aCollateral"
    | "debt"
    | "variableDebt"
    | "aCollateralAssetId"
    | "eMode"
  >,
): MultiplyPair => ({
  ...MULTIPLY_DEFAULTS,
  ...loop,
  slug: getLoopSlug(loop.collateralAssetId, loop.debtAssetId),
})
