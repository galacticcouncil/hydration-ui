import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { useForm } from "react-hook-form"
import { z } from "zod/v4"

import { CLOSE_PERCENTS } from "@/modules/perps/utils/closePosition"

const side = z.object({
  /** Trigger price in USDC. */
  price: z.string(),
  /** Signed % from entry, kept in step with `price`. */
  pct: z.string(),
  /** Empty: a market trigger. */
  limit: z.string(),
})

const schema = z.object({
  scope: z.enum(["entire", "partial"]),
  /** Partial only, in `sizeUnit`: the coin, or USDC. */
  size: z.string(),
  sizeUnit: z.enum(["base", "quote"]),
  /** The selected share of the position; typing a size clears it. */
  percent: z.union(CLOSE_PERCENTS.map((value) => z.literal(value))).nullable(),
  tp: side,
  sl: side,
})

export type PerpsTpslFormValues = z.infer<typeof schema>

export type PerpsTpslSideValues = PerpsTpslFormValues["tp"]

export const EMPTY_TPSL_SIDE: PerpsTpslSideValues = {
  price: "",
  pct: "",
  limit: "",
}

/** `sides`: the position's existing whole-position TP/SL, as the form shows them. */
export const usePerpsTpslForm = (
  sides: Pick<PerpsTpslFormValues, "tp" | "sl">,
) =>
  useForm<PerpsTpslFormValues>({
    defaultValues: {
      scope: "entire",
      size: "",
      sizeUnit: "base",
      percent: null,
      ...sides,
    },
    resolver: standardSchemaResolver(schema),
  })
