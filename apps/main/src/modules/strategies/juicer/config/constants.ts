import { type Hex } from "viem"

// On redeploy, update SUBLOOP_ADDRESS and vaultAddress in
// vaults.ts. POOL_ADDRESS, HOLLAR_ADDRESS, and PRIME_ADDRESS are mainnet addresses.
export const SUBLOOP_ADDRESS: Hex = "0x2df1d70f413b5edd16bb794791117948a7436a45"

/**
 * ICE `on_resolved` forward target that deposits an intent's output into the
 * vault. Set, swap deposits go through an ICE intent instead of Router.buy;
 * null falls back to Router.buy. Same address on mainnet and Lark 0.
 */
export const ICE_DEPOSIT_ADAPTER: Hex | null =
  "0xe737214226b6e66d638b8dd4f6f6599b223deacc"

export const EVM_CALL_GAS = 2_000_000n
// a swap deposit buys this far under its sell quote; the rest stays in the wallet
export const DEPOSIT_SWAP_BUFFER_BPS = 30n

export const POOL_ADDRESS: Hex = "0x1b02E051683b5cfaC5929C25E84adb26ECf87B38"
export const HOLLAR_ADDRESS: Hex = "0x531a654d1696ED52e7275A8cede955E82620f99a"
export const PRIME_ADDRESS: Hex = "0x000000000000000000000000000000010000002B"
