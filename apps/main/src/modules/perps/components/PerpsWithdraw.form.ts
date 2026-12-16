import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { useForm } from "react-hook-form"
import { z } from "zod/v4"

import { positive, required, validateFieldMaxBalance } from "@/utils/validators"

const getSchema = (available: string) =>
  z.object({
    amount: required.pipe(positive).check(validateFieldMaxBalance(available)),
  })

export type PerpsWithdrawFormValues = z.infer<ReturnType<typeof getSchema>>

export const usePerpsWithdrawForm = (available: string) =>
  useForm<PerpsWithdrawFormValues>({
    defaultValues: { amount: "" },
    mode: "onChange",
    resolver: standardSchemaResolver(getSchema(available)),
  })
