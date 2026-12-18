import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { useForm } from "react-hook-form"
import { z } from "zod/v4"

import { positive, required, validateFieldMaxBalance } from "@/utils/validators"

export type LoopSwapStepFormValues = {
  /** in the pay asset */
  amount: string
  /** in the collateral; what a buy is quoted for */
  buyAmount: string
  /** which field the user typed into last; the other one is quoted */
  type: "sell" | "buy"
}

const useSchema = (maxBalance: string) =>
  z.object({
    amount: required.pipe(positive).check(validateFieldMaxBalance(maxBalance)),
    buyAmount: z.string(),
    type: z.enum(["sell", "buy"]),
  })

export const useLoopSwapStepForm = ({ maxBalance }: { maxBalance: string }) =>
  useForm<LoopSwapStepFormValues>({
    defaultValues: { amount: "", buyAmount: "", type: "sell" },
    resolver: standardSchemaResolver(useSchema(maxBalance)),
    mode: "onChange",
  })
