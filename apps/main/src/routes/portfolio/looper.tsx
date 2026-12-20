import { createFileRoute } from "@tanstack/react-router"
import * as z from "zod/v4"

import { getPageMeta } from "@/config/navigation"
import { dataTableSortSchema } from "@/form/dataTableSortSchema"
import { PortfolioLooperColumnId } from "@/modules/portfolio/looper/PortfolioLooper.columns"
import { PortfolioLooperPage } from "@/modules/portfolio/looper/PortfolioLooperPage"
import { PortfolioLooperSkeleton } from "@/modules/portfolio/looper/PortfolioLooperSkeleton"

const searchSchema = z.object({
  sort: dataTableSortSchema.default([
    { id: PortfolioLooperColumnId.NetValue, desc: true },
  ]),
})

export const Route = createFileRoute("/portfolio/looper")({
  component: PortfolioLooperPage,
  pendingComponent: PortfolioLooperSkeleton,
  validateSearch: searchSchema,
  head: ({
    match: {
      context: { i18n },
    },
  }) => ({
    meta: getPageMeta("portfolioLooper", i18n.t),
  }),
})
