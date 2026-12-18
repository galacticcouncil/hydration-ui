import { createFileRoute } from "@tanstack/react-router"

import { getPageMeta } from "@/config/navigation"
import { StrategyPageSkeleton } from "@/modules/strategies/components/StrategyPageSkeleton"
import { HodlarPage } from "@/modules/strategies/hodlar/HodlarPage"

export const Route = createFileRoute("/strategies/hodlar/")({
  component: HodlarPage,
  pendingComponent: StrategyPageSkeleton,
  staticData: { crumb: true },
  head: ({
    match: {
      context: { i18n },
    },
  }) => ({
    meta: getPageMeta("strategiesHodlar", i18n.t),
  }),
})
