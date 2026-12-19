import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { useForm } from "react-hook-form"
import { z } from "zod/v4"

import { positive, required, validateFieldMaxBalance } from "@/utils/validators"

const getSchema = (maxBalance: string) =>
  z.object({
    // in the pay asset
    amount: required.pipe(positive).check(validateFieldMaxBalance(maxBalance)),
    // in the collateral; what a buy is quoted for
    buyAmount: z.string(),
    // which field the user typed into last; the other one is quoted
    type: z.enum(["sell", "buy"]),
  })

export type LoopSwapStepFormValues = z.infer<ReturnType<typeof getSchema>>

export const useLoopSwapStepForm = ({ maxBalance }: { maxBalance: string }) =>
  useForm<LoopSwapStepFormValues>({
    defaultValues: { amount: "", buyAmount: "", type: "sell" },
    resolver: standardSchemaResolver(getSchema(maxBalance)),
    mode: "onChange",
  })
