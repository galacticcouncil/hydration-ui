import { createFileRoute } from "@tanstack/react-router"
import * as z from "zod/v4"

import { getPageMeta } from "@/config/navigation"
import { PerpsPage } from "@/modules/perps/PerpsPage"

const searchSchema = z.object({
  /** Market symbol: `BTC` for a perp, `PURR/USDC` for a spot pair. */
  market: z.string().optional(),
})

export const Route = createFileRoute("/trade/perps")({
  component: PerpsPage,
  validateSearch: searchSchema,
  head: ({
    match: {
      context: { i18n },
    },
  }) => ({
    meta: getPageMeta("perps", i18n.t),
  }),
})
