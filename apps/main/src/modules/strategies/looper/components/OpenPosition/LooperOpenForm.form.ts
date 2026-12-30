import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { useForm } from "react-hook-form"
import { z } from "zod/v4"

import { positive, required, validateFieldMaxBalance } from "@/utils/validators"

const getSchema = (maxBalance: string) =>
  z.object({
    // in the collateral
    amount: required.pipe(positive).check(validateFieldMaxBalance(maxBalance)),
    leverage: z.number(),
  })

export type LooperOpenFormValues = z.infer<ReturnType<typeof getSchema>>

export const useLooperOpenForm = ({
  maxBalance,
  defaultLeverage,
  defaultAmount = "",
}: {
  maxBalance: string
  defaultAmount?: string
  defaultLeverage: number
}) =>
  useForm<LooperOpenFormValues>({
    defaultValues: {
      amount: defaultAmount,
      leverage: defaultLeverage,
    },
    resolver: standardSchemaResolver(getSchema(maxBalance)),
    mode: "onChange",
  })
