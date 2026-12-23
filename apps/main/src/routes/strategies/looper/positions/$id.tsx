import { createFileRoute, useParams } from "@tanstack/react-router"

import { getPageMeta } from "@/config/navigation"
import { StrategyPageSkeleton } from "@/modules/strategies/components/StrategyPageSkeleton"
import { LooperPositionCrumb } from "@/modules/strategies/looper/components/Positions/LooperPositionCrumb"
import { LooperPositionPage } from "@/modules/strategies/looper/LooperPositionPage"

const RouteComponent = () => {
  const { id } = useParams({ from: "/strategies/looper/positions/$id" })

  return <LooperPositionPage id={id} />
}

export const Route = createFileRoute("/strategies/looper/positions/$id")({
  component: RouteComponent,
  pendingComponent: StrategyPageSkeleton,
  staticData: { crumb: LooperPositionCrumb },
  head: ({
    match: {
      context: { i18n },
    },
  }) => ({
    meta: getPageMeta("strategiesLooper", i18n.t),
  }),
})
