import { parseAbi, parseAbiItem } from "viem"

export const LARK_GENESIS =
  "0x781592e5a5fb24aa0662137f3675d78f6d214580c751f1ec02d0816ed0288269"
export const HODLAR_VAULT = "0x40cca3da6cead6dada9e9ffc4c06e9039791876a"
export const HODLAR_DEPLOYMENT_BLOCK = 27631n
export const HODLAR_IMPLEMENTATION =
  "0x71ef432a9bdb258732972e86427b42853e238f6a"
export const HODLAR_MANAGER_ABI = parseAbi([
  "function setMandate(bytes32 hash)",
  "function executePlan(uint256 id, (uint8 action, address asset, address other, uint256 amount, uint256 leverage, uint256 feeBudget)[] ops, uint256 expected, uint256 deadline, bytes32 policy)",
])
export const HODLAR = {
  id: "2222",
  symbol: "HODLAR",
  decimals: 18,
  address: "0x0a93f18cd95fd8e6aba6e31ae302017f3c80db26",
} as const
export const STABLES = [
  {
    id: "21",
    symbol: "USDC",
    decimals: 6,
    address: "0x0000000000000000000000000000000100000015",
  },
  {
    id: "23",
    symbol: "USDT",
    decimals: 6,
    address: "0x0000000000000000000000000000000100000017",
  },
  {
    id: "222",
    symbol: "HOLLAR",
    decimals: 18,
    address: "0x531a654d1696ed52e7275a8cede955e82620f99a",
  },
] as const
export type HodlarAsset = (typeof STABLES)[number] | typeof HODLAR
export const HODLAR_ABI = parseAbi([
  "function hodlar() view returns (address)",
  "function seeded() view returns (bool)",
  "function stables() view returns (address[])",
  "function fixedAPRBps() view returns (uint256)",
  "function depositCap() view returns (uint256)",
  "function minAmount() view returns (uint256)",
  "function withdrawalDelay() view returns (uint256)",
  "function paused() view returns (uint8)",
  "function activeSupply() view returns (uint256)",
  "function activeObligations() view returns (uint256)",
  "function queuedObligations() view returns (uint256)",
  "function debt() view returns (uint256)",
  "function mintRoom() view returns (uint256)",
  "function lastRequest() view returns (uint256)",
  "function getRequest(uint256 id) view returns ((address owner,uint256 hodlar,uint256 owed,uint256 claimableAt))",
  "function claimable(uint256 id) view returns (bool)",
  "function deposit(address token,uint256 amount,uint256 minHodlarOut) returns (uint256)",
  "function requestWithdrawal(uint256 shares) returns (uint256)",
  "function claim(uint256 id) returns (uint256)",
])
export const HODLAR_EVENTS = {
  deposited: parseAbiItem(
    "event Deposited(address indexed user, address indexed token, uint256 amount, uint256 value, uint256 hodlar)",
  ),
  minted: parseAbiItem(
    "event Minted(address indexed to, uint256 value, uint256 hodlar)",
  ),
  requested: parseAbiItem(
    "event WithdrawalRequested(uint256 indexed id, address indexed owner, uint256 hodlar, uint256 owed, uint256 claimableAt)",
  ),
}
