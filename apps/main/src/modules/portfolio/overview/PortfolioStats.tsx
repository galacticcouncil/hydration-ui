import { Box, ScrollArea } from "@galacticcouncil/ui/components"
import { useBreakpoints } from "@galacticcouncil/ui/theme"
import { FC, ReactNode } from "react"

import { SPortfolioOverviewStats } from "@/modules/portfolio/overview/PortfolioOverview.styled"

type PortfolioStatsProps = {
  readonly count: number
  readonly children: ReactNode
}

export const PortfolioStats: FC<PortfolioStatsProps> = ({
  count,
  children,
}) => {
  const { gte } = useBreakpoints()

  return (
    <Box px="m">
      <ScrollArea orientation="horizontal" horizontalEdgeOffset="m">
        <SPortfolioOverviewStats
          statCount={count}
          separated={!gte("lg")}
          gap="xxl"
          direction="row"
          justify="flex-start"
          py="m"
        >
          {children}
        </SPortfolioOverviewStats>
      </ScrollArea>
    </Box>
  )
}
