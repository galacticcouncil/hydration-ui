import { SdkCtx } from "@galacticcouncil/sdk-next"
import { Trade } from "@galacticcouncil/sdk-next/sor"

type BuildSwapTxArgs = {
  readonly swap: Trade
  readonly isIceSwap: boolean
  readonly slippagePct: number
  readonly beneficiary: string
  readonly deadline?: bigint
}

/**
 * The extrinsic a single swap signs. Estimates leave the `deadline` out: it
 * moves every block, and the fee is cached by the encoded call.
 */
export const buildSwapTx = (
  sdk: SdkCtx,
  { swap, isIceSwap, slippagePct, beneficiary, deadline }: BuildSwapTxArgs,
) => {
  if (!isIceSwap) {
    return sdk.tx
      .trade(swap)
      .withSlippage(slippagePct)
      .withBeneficiary(beneficiary)
      .build()
  }

  const builder = sdk.tx
    .intentMarket(swap)
    .withSlippage(slippagePct)
    .withBeneficiary(beneficiary)

  if (deadline !== undefined) builder.withDeadline(deadline)

  return builder.build()
}
