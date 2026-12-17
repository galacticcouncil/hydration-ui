// An under-gassed rung does not revert: LooperLogic catches the out-of-gas and
// records an AaveRefused stall, so these stay generous rather than estimated.
// ponytail: placeholders until the lark3 measurement ticket (#101) records real gas per action
export const MULTIPLY_OPEN_GAS = 5_000_000n
export const MULTIPLY_ACTION_GAS = 3_500_000n
// money-market withdraw into the wallet ahead of an open, measured on lark3: 601k
export const MULTIPLY_WITHDRAW_GAS = 1_000_000n
// approve measured on lark3: 26k (asset precompiles), 47k (HOLLAR)
export const MULTIPLY_APPROVE_GAS = 100_000n
// one gift moved out before a close, measured on lark3: 475k, 695k when the
// gift counts as collateral and Aave checks the health factor
export const MULTIPLY_GIFT_GAS = 1_000_000n
// keeps gifts + close, with the permit's 30% surplus, under its 2^24 gas cap
export const MULTIPLY_MAX_GIFTS = 8
// a position's claim that pays out
export const MULTIPLY_CLAIM_GAS = 1_400_000n
// a position's PRIME claim on the rewards distributor, as the money market
// gives its own (AAVE_GAS_LIMIT)
export const MULTIPLY_PRIME_CLAIM_GAS = 1_000_000n
// the position's execute that forwards PRIME to its owner, a transfer like a gift
export const MULTIPLY_PRIME_FORWARD_GAS = MULTIPLY_GIFT_GAS
// claim calls per transaction, under the same permit cap as the gifts
export const MULTIPLY_MAX_CLAIMS = 8
// the claims' summed gas: with the permit's 30% surplus, under its 2^24 gas cap
export const MULTIPLY_MAX_CLAIMS_GAS = 12_000_000n

export const MULTIPLY_QUERY_KEY_PREFIX = "multiply"

/** Whether loops outside the listed groups can be created and opened. */
export const CUSTOM_LOOPS_ENABLED: boolean = false

export const MULTIPLY_MIN_LEVERAGE = 1.1
// a 1× short, in the contract's loop leverage
export const MULTIPLY_MIN_SHORT_LEVERAGE = 2
export const MULTIPLY_LEVERAGE_STEP = 0.1
