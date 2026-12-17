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
  WSTETH_ASSET_ID,
} from "@galacticcouncil/utils"
import { type Hex, parseUnits } from "viem"

import { HOLLAR_ADDRESS } from "@/modules/strategies/bil/config/constants"

// ponytail: temporary gate - mainnet gets the simple looper, any fork (Lark 3) the
// advanced one. Drop the mode once advanced ships to mainnet.
export type LooperMode = "simple" | "advanced"

export const getLooperMode = (isFork: boolean): LooperMode =>
  isFork ? "advanced" : "simple"

/** Each mode's factory; the looper is on only where it has code. */
export const LOOPER_FACTORY: Record<LooperMode, Hex> = {
  simple: "0xc9Efdc68F8a107A27aB4ac614Eb3c5eD25B95522",
  advanced: "0xfD5FA4b31258f6cC6Faa00C6d0a3847480435BA5",
}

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

export const MULTIPLY_PAIRS: [MultiplyPair, ...MultiplyPair[]] = [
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
]

// Registry ids; the Wormhole stables, not the Asset Hub ones sharing their tickers.
const TBTC = "1000765"
const HYPE = "1001355"
const ZEC = "1001357"
const SOL = "1000752"
const NEAR = "1001358"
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

const CRYPTO = [TBTC, ETH_ASSET_ID, HYPE, ZEC, SOL, NEAR, PAXG]
const STABLES = [USDT_WH, USDC_WH, EURC]

/** A directional trade of a crypto asset against a stablecoin. */
export type TradeSide = "long" | "short"

/** A listed loop: any of its collaterals against any of its debts. */
export type LoopGroup = {
  slug: string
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
    name: "long",
    collaterals: [
      TBTC,
      ETH_ASSET_ID,
      HYPE,
      ZEC,
      SOL,
      NEAR,
      WSTETH_ASSET_ID,
      PAXG,
    ],
    debts: [...STABLES, HOLLAR_ASSET_ID],
    openDebts: [HOLLAR_ASSET_ID],
  },
  {
    slug: "crypto-bear",
    name: "short",
    collaterals: STABLES,
    debts: CRYPTO,
  },
  { slug: "vdot-dot", collaterals: [VDOT_ASSET_ID], debts: [DOT_ASSET_ID] },
  {
    slug: "prime-hollar",
    collaterals: [PRIME_ASSET_ID],
    debts: [HOLLAR_ASSET_ID],
    lowRisk: true,
  },
  {
    slug: "husdt-wh",
    collaterals: [HUSDT_WH_ASSET_ID],
    debts: [USDT_WH, USDC_WH],
  },
  {
    slug: "husdc-wh",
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

// The only loops simple mode offers.
const SIMPLE_LOOP_SLUGS = ["prime-hollar", "vdot-dot", "husdt-wh", "husdc-wh"]

export const isSimpleLoop = (collateralAssetId: string, debtAssetId: string) =>
  SIMPLE_LOOP_SLUGS.includes(
    findLoopGroup(collateralAssetId, debtAssetId)?.slug ?? "",
  )

export const isNamedGroup = (
  group?: LoopGroup,
): group is LoopGroup & { name: TradeSide } => !!group?.name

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
