import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { useForm } from "react-hook-form"
import { z } from "zod/v4"

import { CLOSE_PERCENTS } from "@/modules/perps/utils/closePosition"

const schema = z.object({
  /** On: a reduce-only Gtc order at `limitPrice`. Off: a market close. */
  limitEnabled: z.boolean(),
  limitPrice: z.string(),
  /** In `sizeUnit`: the coin, or USDC. */
  size: z.string(),
  sizeUnit: z.enum(["base", "quote"]),
  /** The selected share of the position; typing a size clears it. */
  percent: z.union(CLOSE_PERCENTS.map((value) => z.literal(value))).nullable(),
})

export type PerpsCloseFormValues = z.infer<typeof schema>

/** Opens on a full close: 100% selected, which the size input then shows. */
export const usePerpsCloseForm = () =>
  useForm<PerpsCloseFormValues>({
    defaultValues: {
      limitEnabled: false,
      limitPrice: "",
      size: "",
      sizeUnit: "base",
      percent: 100,
    },
    resolver: standardSchemaResolver(schema),
  })
