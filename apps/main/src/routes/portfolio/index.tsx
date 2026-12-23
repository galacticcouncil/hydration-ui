import { createFileRoute } from "@tanstack/react-router"
import * as z from "zod/v4"

import { getPageMeta } from "@/config/navigation"
import { dataTableSortSchema } from "@/form/dataTableSortSchema"
import { PortfolioLooperColumnId } from "@/modules/portfolio/looper/PortfolioLooper.columns"
import { MyBondsTableColumnId } from "@/modules/portfolio/overview/MyBonds/MyBondsTable.columns"
import { MyLiquidityTableColumnId } from "@/modules/portfolio/overview/MyLiquidity/MyLiquidityTable.columns"
import { MyStrategiesColumnId } from "@/modules/portfolio/overview/MyStrategies/MyStrategies.columns"
import { PortfolioOverviewPage } from "@/modules/portfolio/overview/PortfolioOverviewPage"
import { PortfolioOverviewSkeleton } from "@/modules/portfolio/overview/PortfolioOverviewSkeleton"

const searchSchema = z.object({
  category: z
    .enum(["all", "assets", "strategies", "liquidity", "looper", "bonds"])
    .catch("assets")
    .default("assets")
    .transform((category) => (category === "strategies" ? "assets" : category)),
  assetsSort: dataTableSortSchema,
  strategiesPage: z.number().optional(),
  strategiesSort: dataTableSortSchema.default([
    { id: MyStrategiesColumnId.Value, desc: true },
  ]),
  bondsPage: z.number().optional(),
  bondsSort: dataTableSortSchema.default([
    { id: MyBondsTableColumnId.Total, desc: true },
  ]),
  liquidityPage: z.number().optional(),
  liquiditySort: dataTableSortSchema.default([
    { id: MyLiquidityTableColumnId.CurrentValue, desc: true },
  ]),
  looperSort: dataTableSortSchema.default([
    { id: PortfolioLooperColumnId.NetValue, desc: true },
  ]),
  search: z.string().optional(),
})

export type PortfolioOverviewCategory = z.infer<typeof searchSchema>["category"]

export const Route = createFileRoute("/portfolio/")({
  component: PortfolioOverviewPage,
  pendingComponent: PortfolioOverviewSkeleton,
  validateSearch: searchSchema,
  head: ({
    match: {
      context: { i18n },
    },
  }) => ({
    meta: getPageMeta("portfolio", i18n.t),
  }),
})
