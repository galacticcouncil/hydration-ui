import { parseAbi, parseAbiItem } from "viem"

const PARAMS_COMPONENTS = [
  { name: "collateral", type: "address" },
  { name: "aCollateral", type: "address" },
  { name: "debt", type: "address" },
  { name: "variableDebt", type: "address" },
  { name: "feeAsset", type: "address" },
  { name: "debtAssetId", type: "uint32" },
  { name: "aCollateralAssetId", type: "uint32" },
  { name: "feeAssetId", type: "uint32" },
  { name: "eMode", type: "uint8" },
  { name: "slippageBps", type: "uint16" },
  { name: "leverage", type: "uint256" },
  { name: "minHf", type: "uint256" },
  { name: "stepHf", type: "uint256" },
  { name: "feeReserve", type: "uint256" },
  { name: "minIntentDebt", type: "uint256" },
  { name: "minIntentAToken", type: "uint256" },
] as const

const view = <const N extends string, const T extends string>(
  name: N,
  type: T,
) =>
  ({
    type: "function",
    name,
    inputs: [],
    outputs: [{ name: "", type }],
    stateMutability: "view",
  }) as const

// ILooperPosition events have no indexed inputs
const event = <
  const N extends string,
  const I extends readonly { name: string; type: string }[],
>(
  name: N,
  inputs: I,
) =>
  ({
    type: "event",
    name,
    inputs: inputs.map((input) => ({ ...input, indexed: false })) as {
      [K in keyof I]: I[K] & { indexed: false }
    },
  }) as const

export const LOOPER_FACTORY_ABI = [
  {
    type: "function",
    name: "open",
    inputs: [
      { name: "p", type: "tuple", components: PARAMS_COMPONENTS },
      { name: "amount", type: "uint256" },
      { name: "feeBudget", type: "uint256" },
    ],
    outputs: [
      { name: "id", type: "uint256" },
      { name: "position", type: "address" },
    ],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "deposit",
    inputs: [
      { name: "id", type: "uint256" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "predict",
    inputs: [{ name: "id", type: "uint256" }],
    outputs: [{ name: "", type: "address" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "ownerOf",
    inputs: [{ name: "tokenId", type: "uint256" }],
    outputs: [{ name: "", type: "address" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "balanceOf",
    inputs: [{ name: "owner", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "maxLeverage",
    inputs: [
      { name: "collateral", type: "address" },
      { name: "eMode", type: "uint8" },
      { name: "minHf", type: "uint256" },
    ],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
  },
  view("nextId", "uint256"),
  {
    type: "event",
    name: "PositionCreated",
    inputs: [
      { name: "tokenId", type: "uint256", indexed: true },
      { name: "position", type: "address", indexed: false },
    ],
  },
] as const

export const LOOPER_POSITION_ABI = [
  {
    type: "function",
    name: "withdraw",
    inputs: [{ name: "amount", type: "uint256" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "close",
    inputs: [],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "resume",
    inputs: [{ name: "intentId", type: "uint128" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "setSlippage",
    inputs: [{ name: "bps", type: "uint16" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "execute",
    inputs: [
      { name: "target", type: "address" },
      { name: "value", type: "uint256" },
      { name: "data", type: "bytes" },
    ],
    outputs: [{ name: "", type: "bytes" }],
    stateMutability: "payable",
  },
  {
    type: "function",
    name: "params",
    inputs: [],
    outputs: [{ name: "", type: "tuple", components: PARAMS_COMPONENTS }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "pending",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "nonce", type: "uint64" },
          { name: "kind", type: "uint8" },
          { name: "amountIn", type: "uint128" },
          { name: "minOut", type: "uint128" },
          { name: "reconcileOut", type: "uint128" },
          { name: "submittedAt", type: "uint64" },
          { name: "deadline", type: "uint64" },
          { name: "inSnap", type: "uint256" },
          { name: "outSnap", type: "uint256" },
        ],
      },
    ],
    stateMutability: "view",
  },
  // params().slippageBps is the value at open; this one follows setSlippage
  view("slippageBps", "uint16"),
  view("ladder", "uint8"),
  view("stalled", "uint8"),
  view("closing", "bool"),
  view("isClosed", "bool"),
  view("nonce", "uint64"),
  view("request", "uint256"),
  view("principal", "uint256"),
  view("targetLeverage", "uint256"),
  view("leverage", "uint256"),
  view("effectiveHealthFactor", "uint256"),
  view("collateral", "uint256"),
  view("debt", "uint256"),
  view("nav", "uint256"),
  event("Deposited", [{ name: "amount", type: "uint256" }]),
  event("RungSubmitted", [
    { name: "kind", type: "uint8" },
    { name: "nonce", type: "uint64" },
    { name: "amountIn", type: "uint256" },
    { name: "minOut", type: "uint256" },
  ]),
  event("RungFilled", [
    { name: "kind", type: "uint8" },
    { name: "nonce", type: "uint64" },
    { name: "amountOut", type: "uint256" },
  ]),
  event("RungReturned", [
    { name: "kind", type: "uint8" },
    { name: "nonce", type: "uint64" },
  ]),
  event("LadderCompleted", [{ name: "leverage", type: "uint256" }]),
  event("LadderStopped", [
    { name: "reason", type: "uint8" },
    { name: "remainder", type: "uint256" },
  ]),
  event("WithdrawRequested", [{ name: "amount", type: "uint256" }]),
  event("Withdrawn", [
    { name: "requested", type: "uint256" },
    { name: "paid", type: "uint256" },
  ]),
  event("Closed", []),
  event("Cancelled", []),
] as const

// getPriceOracle is the addresses provider's, getAssetPrice the oracle's own
export const AAVE_ORACLE_ABI = parseAbi([
  "function getPriceOracle() view returns (address)",
  "function getAssetPrice(address asset) view returns (uint256)",
])

// the Aave pool's; user is the account that held the aTokens
export const AAVE_WITHDRAW_EVENT = parseAbiItem(
  "event Withdraw(address indexed reserve, address indexed user, address indexed to, uint256 amount)",
)
export const AAVE_LIQUIDATION_EVENT = parseAbiItem(
  "event LiquidationCall(address indexed collateralAsset, address indexed debtAsset, address indexed user, uint256 debtToCover, uint256 liquidatedCollateralAmount, address liquidator, bool receiveAToken)",
)
// an Aave debt token's balance before interest
export const SCALED_BALANCE_ABI = parseAbi([
  "function scaledBalanceOf(address user) view returns (uint256)",
])
export const ERC20_TRANSFER_EVENT = parseAbiItem(
  "event Transfer(address indexed from, address indexed to, uint256 value)",
)

// Morpho's Universal Rewards Distributor; `claimed` only ever grows
export const DISTRIBUTOR_CLAIMS_ABI = parseAbi([
  "function claimed(address account, address reward) view returns (uint256)",
  "event Claimed(address indexed account, address indexed reward, uint256 amount)",
])

// ILooperPosition enums, by ordinal.
export enum Ladder {
  None,
  Ramp,
  Unwind,
}

export enum RungKind {
  None,
  Entry,
  Exit,
}

export enum Stall {
  None,
  AaveRefused,
  IntentRejected,
  IntentTooSmall,
  InsufficientHeadroom,
  TailUnfunded,
  Returned,
  Cancelled,
  FeeBudgetLow,
}
