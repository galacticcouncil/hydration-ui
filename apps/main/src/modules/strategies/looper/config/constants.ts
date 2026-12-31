// An under-gassed rung does not revert: LooperLogic records an AaveRefused stall.
// Not measured yet, so these stay generous.
export const LOOPER_OPEN_GAS = 5_000_000n
export const LOOPER_ACTION_GAS = 3_500_000n
// approve measured on lark3: 26k (asset precompiles), 47k (HOLLAR)
export const LOOPER_APPROVE_GAS = 100_000n
// setSlippage, estimated on mainnet: 206k
export const LOOPER_SLIPPAGE_GAS = 300_000n
// one gift moved out before a close, measured on lark3: 475k, 695k when the
// gift counts as collateral and Aave checks the health factor
export const LOOPER_GIFT_GAS = 1_000_000n
// keeps gifts + close, with the permit's 30% surplus, under its 2^24 gas cap
export const LOOPER_MAX_GIFTS = 8
export const LOOPER_CLAIM_GAS = 1_400_000n
export const LOOPER_PRIME_CLAIM_GAS = 1_000_000n
export const LOOPER_PRIME_FORWARD_GAS = LOOPER_GIFT_GAS
export const LOOPER_MAX_CLAIMS = 8
// the claims' summed gas: with the permit's 30% surplus, under its 2^24 gas cap
export const LOOPER_MAX_CLAIMS_GAS = 12_000_000n

// percent sold on top of the quote, so that the swap still covers the missing
// fee budget when the price moves
export const LOOPER_BUDGET_SWAP_SLIPPAGE = 1

export const LOOPER_QUERY_KEY_PREFIX = "looper"

// ponytail: read once per page load, use the route's search if it must toggle live
export const CUSTOM_LOOPS_ENABLED =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("custom") === "true"

// the contract's leverage and health factor are 1e18 fixed-point
export const WAD_DECIMALS = 18

export const LOOPER_MIN_LEVERAGE = 1.1
// a 1× short, in the contract's loop leverage
export const LOOPER_MIN_SHORT_LEVERAGE = 2
export const LOOPER_LEVERAGE_STEP = 0.1
