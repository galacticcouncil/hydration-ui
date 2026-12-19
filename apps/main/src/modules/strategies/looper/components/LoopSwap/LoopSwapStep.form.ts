import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { useForm } from "react-hook-form"
import { z } from "zod/v4"

import { positive, required, validateFieldMaxBalance } from "@/utils/validators"

const getSchema = (maxBalance: string) =>
  z.object({
    // in the pay asset
    amount: required.pipe(positive).check(validateFieldMaxBalance(maxBalance)),
    // in the collateral
    buyAmount: z.string(),
    type: z.enum(["sell", "buy"]),
  })

export type LoopSwapStepFormValues = z.infer<ReturnType<typeof getSchema>>

export const useLoopSwapStepForm = ({ maxBalance }: { maxBalance: string }) =>
  useForm<LoopSwapStepFormValues>({
    defaultValues: { amount: "", buyAmount: "", type: "sell" },
    resolver: standardSchemaResolver(getSchema(maxBalance)),
    mode: "onChange",
  })
