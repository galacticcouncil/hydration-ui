import { isH160Address } from "@galacticcouncil/utils"
import { SwapParams } from "@galacticcouncil/xc-intents"
import { getAddress } from "viem"

import { TAssetData } from "@/api/assets"
import { XC_SWAP_RECIPIENT_PLACEHOLDERS } from "@/modules/trade/swap/sections/XcSwap/config/meta"
import { XcChain } from "@/modules/trade/swap/sections/XcSwap/types"
import { scale } from "@/utils/formatting"

export const getXcSwapAmountIn = (
  sellAsset: TAssetData | null,
  amount: string,
) => (sellAsset && amount ? BigInt(scale(amount, sellAsset.decimals)) : null)

export const requireXcSwapRecipient = (
  destChain: XcChain,
  destAddress: string,
) => {
  const address = destAddress.trim()

  if (!destChain.addressValidator(address)) {
    throw new Error("Invalid destination address")
  }

  return address
}

/**
 * A placeholder stands in until the recipient is a valid address
 * for the chain, so a quote can be shown before the user has pasted one.
 */
export const getXcSwapQuoteRecipient = (
  destChain: XcChain | null,
  destAddress: string,
) => {
  if (!destChain) return undefined

  const address = destAddress.trim()

  return destChain.addressValidator(address)
    ? address
    : XC_SWAP_RECIPIENT_PLACEHOLDERS[destChain.key]
}

type XcIntentsSwapParamsArgs = {
  readonly account: { address: string; rawAddress: string } | null
  readonly assetIn: number | null
  readonly amountIn: bigint | null
  /** Intents ledger id */
  readonly destination: string | null
  readonly destChain: XcChain | null
  readonly destAddress: string
  /** Trade settings slippage, percent; the SDK defaults cover the rest */
  readonly slippage: number
}

/**
 * The `client.swap()` params for the Market form; null while the quote can't run.
 * `swap()` needs the signer and refunds to its Ethereum address, so no quote before connecting an EVM account.
 */
export const getXcIntentsSwapParams = ({
  account,
  assetIn,
  amountIn,
  destination,
  destChain,
  destAddress,
  slippage,
}: XcIntentsSwapParamsArgs): SwapParams | null => {
  const recipient = getXcSwapQuoteRecipient(destChain, destAddress)

  if (
    !account ||
    !isH160Address(account.rawAddress) ||
    assetIn === null ||
    !amountIn ||
    !destination ||
    !recipient
  ) {
    return null
  }

  return {
    account: account.address,
    assetIn,
    amountIn,
    destination,
    recipient,
    refundTo: getAddress(account.rawAddress),
    slippage,
  }
}
