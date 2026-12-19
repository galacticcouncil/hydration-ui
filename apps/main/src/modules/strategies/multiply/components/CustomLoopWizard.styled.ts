import { Box } from "@galacticcouncil/ui/components"
import { containerSize, css, styled } from "@galacticcouncil/ui/utils"

// the review card's width from which its three stats fit side by side
const STATS_ROW_WIDTH = "29rem"

export const SNarrowStats = styled(Box)(
  containerSize(
    STATS_ROW_WIDTH,
    css`
      display: none;
    `,
  ),
)

export const SWideStats = styled(Box)(css`
  display: none;

  ${containerSize(
    STATS_ROW_WIDTH,
    css`
      display: block;
    `,
  )}
`)
