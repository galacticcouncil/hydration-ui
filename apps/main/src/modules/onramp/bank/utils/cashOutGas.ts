import type { PreparedEvmTransaction } from "@galacticcouncil/web3-connect/src/signers/EthereumSigner"
import {
  getPermitGasLimit,
  getPermitGasPrice,
} from "@galacticcouncil/web3-connect/src/utils/permitGas"
import { defaultStringifySearch } from "@tanstack/react-router"

import { swapTabLink } from "@/config/navigation"
import { NATIVE_EVM_ASSET_ID } from "@/utils/consts"

/**
 * The gas the redeem is assumed to need (before the send path's 30% surplus)
 * while the approve has not been mined: until then an estimate of the redeem
 * reverts (no allowance), so it cannot be read. One observation: the
 * production canary's redeem used 179,972 gas under a 271,695 limit
 * [measured 2026-11-30 eth_getTransactionReceipt of the 2026-11-29 canary
 * redeem on Hydration]. A bound, not a guarantee: the redeem's own send
 * estimates again once the approve is mined.
 */
export const REDEEM_GAS_BOUND = 250_000n

type Step = Pick<PreparedEvmTransaction, "to" | "data" | "value">

/** What the WETH check reads: the signing H160 and the two steps' call fields. */
export type CashOutGasInput = {
  from: string
  approve: Step | null
  redeem: Step
}

type ProviderRequest = (args: {
  method: string
  params?: unknown[]
}) => Promise<unknown>

const HEX_QUANTITY = /^0x[0-9a-fA-F]+$/

const quantity = (value: unknown): bigint => {
  if (typeof value !== "string" || !HEX_QUANTITY.test(value))
    throw new Error("unreadable quantity")
  return BigInt(value)
}

/**
 * Reads the WETH balance of `from` (eth_getBalance: what Hydration's pool
 * validation compares, HBR #158) and the WETH the cash-out's transactions need to
 * pass that check, computed as EthereumSigner.sendPreparedTransaction sends
 * them: gas = getPermitGasLimit(estimate) and maxFeePerGas =
 * getPermitGasPrice(eth_gasPrice), so each step needs gas x maxFeePerGas plus
 * its value. The need is the SUM of the steps: an account that pays fees in
 * WETH spends the approve's fee before the redeem is validated, and the fee
 * currency is not read here (for an HDX payer the sum asks for the approve's
 * share more than the redeem's own check needs). Throws on any failed or
 * unreadable read; the caller then shows nothing extra.
 */
export const readCashOutGasCheck = async (
  request: ProviderRequest,
  input: CashOutGasInput,
): Promise<{ balance: bigint; need: bigint }> => {
  const { from, approve, redeem } = input
  const estimate = (step: Step) =>
    request({
      method: "eth_estimateGas",
      params: [{ from, to: step.to, data: step.data, value: step.value }],
    }).then(quantity)
  const [balance, gasPriceBase, approveGas, redeemGas] = await Promise.all([
    request({ method: "eth_getBalance", params: [from, "latest"] }).then(
      quantity,
    ),
    request({ method: "eth_gasPrice" }).then(quantity),
    approve ? estimate(approve) : Promise.resolve(0n),
    approve ? Promise.resolve(REDEEM_GAS_BOUND) : estimate(redeem),
  ])
  const maxFeePerGas = getPermitGasPrice(gasPriceBase)
  const cost = (gas: bigint, step: Step) =>
    getPermitGasLimit(gas, 0n) * maxFeePerGas + quantity(step.value)
  const need =
    (approve ? cost(approveGas, approve) : 0n) + cost(redeemGas, redeem)
  return { balance, need }
}

/** Short when the balance is below the need; equal passes (HBR #158, at the wei). */
export const isShortOfWeth = (read: { balance: bigint; need: bigint }) =>
  read.balance < read.need

/**
 * The app's swap screen with WETH as the asset to receive: the market tab of
 * swapTabLink, its search written as the app's router writes it (the router
 * keeps its default search serializer).
 */
export const GET_WETH_HREF = `${swapTabLink("market").to.replace("$tab", "market")}${defaultStringifySearch({ assetOut: NATIVE_EVM_ASSET_ID })}`
