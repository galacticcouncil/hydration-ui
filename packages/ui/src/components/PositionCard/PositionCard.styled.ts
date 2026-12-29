import { containerSize, css, styled } from "@galacticcouncil/ui/utils"

import { Box } from "@/components/Box"
import { Flex } from "@/components/Flex"
import { Paper } from "@/components/Paper"
import { type ScreenBreakpoint } from "@/styles/media"
import { pressedCardFill } from "@/styles/press"

/** where the card goes from stacked to one row */
export type PositionCardBreakpoint = ScreenBreakpoint | `${number}rem`

const noBreakpoint = (prop: string) =>
  prop !== "breakpoint" && prop !== "rowColumns"

const DEFAULT_ROW_COLUMNS =
  "minmax(max-content, 1fr) minmax(0, 2fr) minmax(max-content, 1fr)"

export const SPositionCard = styled(Paper)(
  ({ theme }) => css`
    /* && outranks the hover background of Paper */
    &&:active:not(:has(:is(a, button):active)) {
      background-color: ${pressedCardFill(theme)};
    }
  `,
)

export const SRowContainer = styled(Flex, {
  shouldForwardProp: noBreakpoint,
})<{ breakpoint?: PositionCardBreakpoint; rowColumns?: string }>(
  ({ theme, breakpoint = "md", rowColumns = DEFAULT_ROW_COLUMNS }) => css`
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: ${theme.space.l};

    ${containerSize(
      breakpoint,
      css`
        display: grid;
        grid-template-columns: ${rowColumns};
        gap: ${theme.space.xxl};
      `,
    )}
  `,
)

export const SNameColumn = styled(Flex)`
  order: 0;
  flex-shrink: 0;
  min-width: 120px;
`

const valuesTemplate = (columns?: number | string) => {
  if (typeof columns === "number") {
    return css`
      grid-template-columns: repeat(${columns}, minmax(0, 1fr));
    `
  }

  if (columns) {
    return css`
      grid-template-columns: ${columns};
    `
  }

  return css`
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
  `
}

export const SValuesColumn = styled(Box, {
  shouldForwardProp: (prop) => prop !== "columns" && noBreakpoint(prop),
})<{ columns?: number | string; breakpoint?: PositionCardBreakpoint }>`
  display: grid;
  order: 2;
  flex: 1 1 100%;
  flex-basis: 100%;
  min-width: 0;
  align-items: center;
  gap: ${({ theme }) => theme.space.xxl};

  ${({ columns }) => valuesTemplate(columns)}

  & > * {
    min-width: 0;
  }

  ${({ breakpoint = "md" }) =>
    containerSize(
      breakpoint,
      css`
        order: 1;
        flex: 1 1 auto;
        flex-basis: auto;
      `,
    )}
`

export const SActionColumn = styled(Flex, {
  shouldForwardProp: noBreakpoint,
})<{ breakpoint?: PositionCardBreakpoint; rowColumns?: string }>`
  order: 1;
  flex-shrink: 0;
  min-width: 0;

  ${({ breakpoint = "md", rowColumns }) =>
    containerSize(
      breakpoint,
      css`
        order: 2;
        min-width: ${rowColumns ? 0 : "11rem"};
      `,
    )}
`
