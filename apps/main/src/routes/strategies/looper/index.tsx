import { createFileRoute, retainSearchParams } from "@tanstack/react-router"
import * as z from "zod/v4"

import { getPageMeta } from "@/config/navigation"
import { StrategyPageSkeleton } from "@/modules/strategies/components/StrategyPageSkeleton"
import { LooperPage } from "@/modules/strategies/looper/LooperPage"

const searchSchema = z.object({
  collateral: z.coerce.string().optional(),
  debt: z.coerce.string().optional(),
  side: z.enum(["long", "short"]).optional().catch(undefined),
  custom: z.boolean().optional().catch(undefined),
})

export const Route = createFileRoute("/strategies/looper/")({
  component: LooperPage,
  pendingComponent: StrategyPageSkeleton,
  validateSearch: searchSchema,
  search: { middlewares: [retainSearchParams(["custom"])] },
  staticData: { crumb: true },
  head: ({
    match: {
      context: { i18n },
    },
  }) => ({
    meta: getPageMeta("strategiesLooper", i18n.t),
  }),
})
