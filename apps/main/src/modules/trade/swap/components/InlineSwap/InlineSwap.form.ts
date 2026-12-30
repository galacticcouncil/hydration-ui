import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { useForm } from "react-hook-form"
import * as z from "zod/v4"

import { TradeType } from "@/api/trade"
import { getSellAmountToValidate } from "@/modules/trade/swap/sections/XcSwap/lib/iceAmounts"
import {
  maxBalanceError,
  positiveOptional,
  validateMaxBalance,
} from "@/utils/validators"

const getSchema = (
  maxBalance: string,
  swapSlippage: number,
  isIceSwap: boolean,
) =>
  z
    .object({
      sellAmount: positiveOptional,
      buyAmount: positiveOptional,
      type: z.enum(TradeType),
    })
    .refine(
      ({ sellAmount, type }) =>
        validateMaxBalance(
          maxBalance,
          getSellAmountToValidate(
            sellAmount,
            swapSlippage,
            type === TradeType.Buy && isIceSwap,
          ),
        ),
      { error: maxBalanceError, path: ["sellAmount"] },
    )

export type InlineSwapFormValues = z.infer<ReturnType<typeof getSchema>>

export const inlineSwapDefaultValues: InlineSwapFormValues = {
  sellAmount: "",
  buyAmount: "",
  type: TradeType.Sell,
}

export const useInlineSwapForm = ({
  maxBalance,
  swapSlippage,
  isIceSwap,
}: {
  maxBalance: string
  swapSlippage: number
  isIceSwap: boolean
}) =>
  useForm<InlineSwapFormValues>({
    defaultValues: inlineSwapDefaultValues,
    resolver: standardSchemaResolver(
      getSchema(maxBalance, swapSlippage, isIceSwap),
    ),
    mode: "onChange",
  })
