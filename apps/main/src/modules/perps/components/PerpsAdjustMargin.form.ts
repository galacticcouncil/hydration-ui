import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { useForm } from "react-hook-form"
import { z } from "zod/v4"

const schema = z.object({
  direction: z.enum(["add", "remove"]),
  /** USDC */
  amount: z.string(),
  /** MAX selected: the amount follows Available until the user types. */
  isMax: z.boolean(),
})

export type PerpsAdjustMarginFormValues = z.infer<typeof schema>

export const usePerpsAdjustMarginForm = () =>
  useForm<PerpsAdjustMarginFormValues>({
    defaultValues: { direction: "add", amount: "", isMax: false },
    resolver: standardSchemaResolver(schema),
  })
