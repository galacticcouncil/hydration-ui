import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { useForm } from "react-hook-form"
import { z } from "zod/v4"

import { positive, required, validateFieldMaxBalance } from "@/utils/validators"

export type LoopSwapStepFormValues = {
  /** in the pay asset */
  amount: string
}

const useSchema = (maxBalance: string) =>
  z.object({
    amount: required.pipe(positive).check(validateFieldMaxBalance(maxBalance)),
  })

export const useLoopSwapStepForm = ({ maxBalance }: { maxBalance: string }) =>
  useForm<LoopSwapStepFormValues>({
    defaultValues: { amount: "" },
    resolver: standardSchemaResolver(useSchema(maxBalance)),
    mode: "onChange",
  })
