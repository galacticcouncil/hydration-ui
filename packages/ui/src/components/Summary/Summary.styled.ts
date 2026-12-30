import { Stack } from "@/components/Stack"
import { css, styled } from "@/utils"

export type SummaryRowHeight = keyof typeof rowSpacing

const rowSpacing = {
  tight: "xs",
  compact: "s",
  loose: "m",
} as const

export const SSummary = styled(Stack, {
  shouldForwardProp: (prop) => prop !== "rowHeight",
})<{ readonly rowHeight: SummaryRowHeight }>(({ theme, rowHeight }) => {
  return css`
    & [data-summary-row] {
      margin-block: ${theme.space[rowSpacing[rowHeight]]};
    }
  `
})
