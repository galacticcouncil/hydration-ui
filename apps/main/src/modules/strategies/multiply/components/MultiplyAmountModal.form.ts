import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { useForm } from "react-hook-form"
import { z } from "zod/v4"

import { positive, required, validateFieldMaxBalance } from "@/utils/validators"

const getSchema = (maxBalance: string) =>
  z.object({
    amount: required.pipe(positive).check(validateFieldMaxBalance(maxBalance)),
  })

export type MultiplyAmountFormValues = z.infer<ReturnType<typeof getSchema>>

export const useMultiplyAmountForm = (maxBalance: string) =>
  useForm<MultiplyAmountFormValues>({
    defaultValues: { amount: "" },
    resolver: standardSchemaResolver(getSchema(maxBalance)),
    mode: "onChange",
  })
