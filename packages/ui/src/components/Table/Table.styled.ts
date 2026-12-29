import { css } from "@emotion/react"
import styled from "@emotion/styled"
import { ColumnPinningPosition } from "@tanstack/react-table"

import { Box } from "@/components/Box"
import { Separator } from "@/components/Separator"
import { pressedCardFill } from "@/styles/press"
import { createStyles, createVariants } from "@/utils"

export type TableSize = "compact" | "small" | "medium" | "large"
export type TableVariant = "default" | "cards"
export type TableProps = {
  size?: TableSize
  /** "cards" draws each row as a separate card and ignores `borderless` */
  variant?: TableVariant
  borderless?: boolean
  fixedLayout?: boolean
}

// The UI scale makes these rems fractional, and rows then snap to uneven heights and gaps
const rowHeightBySize: Record<TableSize, string> = {
  compact: "2.5rem",
  small: "3.75rem",
  medium: "round(4.375rem, 1px)",
  large: "round(5.25rem, 1px)",
}

const columnSizeStyles = createVariants<TableSize>((theme) => ({
  compact: css`
    --table-column-padding-x: ${theme.space.l};

    height: ${rowHeightBySize.compact};
    padding-inline: var(--table-column-padding-x);
    font-size: ${theme.fontSizes.p5};
  `,
  small: css`
    --table-column-padding-x: ${theme.space.l};

    height: ${rowHeightBySize.small};
    padding-inline: var(--table-column-padding-x);
    font-size: ${theme.fontSizes.p5};
  `,
  medium: css`
    --table-column-padding-x: ${theme.space.l};

    height: ${rowHeightBySize.medium};
    padding-inline: var(--table-column-padding-x);
    font-size: ${theme.fontSizes.p4};
  `,
  large: css`
    --table-column-padding-x: ${theme.space.xl};

    height: ${rowHeightBySize.large};
    padding-inline: var(--table-column-padding-x);
    font-size: ${theme.fontSizes.p4};
  `,
}))

const pinnedColumnStyles = createVariants<ColumnPinningPosition>(() => ({
  left: css`
    left: 0;
  `,
  right: css`
    right: 0;
  `,
}))

export const SExpandedTableRowHorizontalSeparator = styled(Separator)`
  margin-inline: calc(-1 * var(--table-column-padding-x));
`

const headSizeStyles = createVariants<TableSize>((theme) => ({
  compact: css`
    height: 1.875rem;
    padding: 0 ${theme.space.l};
    font-size: ${theme.fontSizes.p5};
  `,
  small: css`
    height: 2.75rem;
    padding: 0 ${theme.space.l};
    font-size: ${theme.fontSizes.p6};
  `,
  medium: css`
    height: 3.125rem;
    padding: 0 ${theme.space.l};
    font-size: ${theme.fontSizes.p5};
  `,
  large: css`
    height: 3.125rem;
    padding: 0 ${theme.space.xl};
    font-size: ${theme.fontSizes.p5};
  `,
}))

const borderStyles = createStyles(
  (theme) => css`
    tbody tr {
      border-top: 1px solid ${theme.details.separators};
    }
  `,
)

// A `tr` can't have a radius, and its own `::before` would take up a column, so a cell holds the card.
// A pinned cell is sticky and would capture it. A piece per cell leaves seams at fractional zoom.
const cardSurface = `> td:nth-child(1 of :not([data-pinned="left"], [data-pinned="right"]))::before`

const cardStyles = createStyles((theme) => {
  const fill = theme.controls.dim.base
  const hoverFill = theme.controls.dim.hover

  return css`
    --table-card-gap: round(${theme.space.s}, 1px);
    --table-card-border: 1px solid ${theme.details.borders};
    --table-card-rest-fill: ${fill};

    /* at full strength it is the same color as the border */
    html.light & {
      --table-card-rest-fill: color-mix(in srgb, ${fill} 50%, transparent);
    }

    border-collapse: separate;
    border-spacing: 0 var(--table-card-gap);
    /* border-spacing also adds a gap below the last row */
    margin-block-end: calc(-1 * var(--table-card-gap));

    > thead th {
      height: auto;
      padding-block: ${theme.space.xs};
    }

    /* &&& outranks the hover background of TableRow */
    &&& tbody tr {
      background: none;
    }

    tbody tr:not([data-row-before]) {
      --table-card-fill: var(--table-card-rest-fill);
      --table-card-radius-start: ${theme.radii.m};
      --table-card-radius-end: ${theme.radii.m};

      position: relative;
      z-index: 0;

      ${cardSurface} {
        content: "";
        position: absolute;
        inset: 0;
        z-index: -1;
        background-color: var(--table-card-fill);
        border: var(--table-card-border);
        border-radius: var(--table-card-radius-start)
          var(--table-card-radius-start) var(--table-card-radius-end)
          var(--table-card-radius-end);
        transition: ${theme.transitions.colors};
      }
    }

    tbody tr:has(+ tr[data-details]) {
      --table-card-radius-end: 0;

      ${cardSurface} {
        border-block-end: none;
      }
    }

    tbody tr[data-details] {
      --table-card-radius-start: 0;

      ${cardSurface} {
        inset-block-start: calc(-1 * var(--table-card-gap));
        border-block-start: none;
      }
    }

    @media (hover: hover) and (pointer: fine) {
      tbody tr[data-interactive="true"]:hover,
      tbody tr[data-interactive="true"]:hover + tr[data-details] {
        --table-card-fill: ${hoverFill};
      }
    }

    tbody tr[data-interactive="true"]:active:not(:has(:is(a, button):active)) {
      --table-card-fill: ${pressedCardFill(theme)};
    }

    /* a pinned cell must be opaque to hide what scrolls under it */
    tbody td[data-pinned="left"],
    tbody td[data-pinned="right"] {
      background: linear-gradient(var(--table-card-fill) 0 0),
        ${theme.surfaces.containers.high.primary};
      border-block: var(--table-card-border);
      transition: ${theme.transitions.colors};
    }

    tbody tr:has(+ tr[data-details]) > td[data-pinned] {
      border-block-end-color: transparent;
    }

    tbody td[data-pinned="left"]:first-of-type {
      border-inline-start: var(--table-card-border);
      border-start-start-radius: var(--table-card-radius-start);
      border-end-start-radius: var(--table-card-radius-end);
    }

    tbody td[data-pinned="right"]:last-of-type {
      border-inline-end: var(--table-card-border);
      border-start-end-radius: var(--table-card-radius-start);
      border-end-end-radius: var(--table-card-radius-end);
    }
  `
})

export const TableContainer = styled(Box)`
  width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  position: relative;
`

export const Table = styled.table<TableProps>(
  ({
    theme,
    size = "medium",
    variant = "default",
    fixedLayout = false,
    borderless = false,
  }) => {
    return [
      variant === "default" && !borderless && borderStyles,
      css`
        width: 100%;
        border-spacing: 0;
        border-collapse: collapse;

        ${fixedLayout && "table-layout: fixed;"}

        overflow-anchor: none;

        tbody tr:not([data-variable-height]) {
          content-visibility: auto;
          contain-intrinsic-size: auto ${rowHeightBySize[size]};
        }

        thead th,
        tbody td {
          white-space: nowrap;
        }

        /* only its own header: a table inside expanded details sizes itself */
        > thead th {
          ${headSizeStyles(size)({ theme })}
        }

        tbody td {
          ${columnSizeStyles(size)({ theme })}
        }

        &[data-loading="true"] {
          pointer-events: none;
        }
      `,
      variant === "cards" && cardStyles,
    ]
  },
)

export const TableHeader = styled.thead()
export const TableBody = styled.tbody()

export const TableRow = styled.tr<{
  readonly isClickable?: boolean
  readonly isExpandable?: boolean
  readonly hasOverride?: boolean
  readonly isEmptyState?: boolean
}>(
  ({ theme, isClickable, isExpandable, hasOverride, isEmptyState }) => css`
    &[data-expanded="true"],
    &[data-expanded="true"] + tr {
      background: ${theme.surfaces.containers.high.primary};
    }

    ${!isEmptyState &&
    (isClickable || isExpandable) &&
    css`
      ${TableBody} &:hover {
        background-color: ${theme.surfaces.containers.high.hover};
      }
    `}
    color: ${theme.text.high};
    background-color: ${theme.surfaces.containers.high.primary};
    transition: ${theme.transitions.colors};

    ${isClickable &&
    css`
      cursor: pointer;
    `}
    ${isExpandable &&
    css`
      cursor: pointer;
      align-items: center;
    `}
      ${hasOverride &&
    css`
      position: relative;
      pointer-events: none;
    `};
  `,
)
export const TableCell = styled.td<{
  isPinned?: ColumnPinningPosition
}>(({ isPinned }) => {
  if (isPinned) {
    return [
      pinnedColumnStyles(isPinned),
      css`
        background-color: inherit;
        position: sticky;
        z-index: 1;
      `,
    ]
  }
})

export const TableHead = styled.th<{
  canSort?: boolean
  isPinned?: ColumnPinningPosition
  isSorting?: boolean
}>(
  ({ theme, canSort, isPinned, isSorting }) => css`
    text-align: start;
    font-weight: 500;
    color: ${isSorting ? theme.text.medium : theme.text.low};
    ${canSort && "cursor:pointer;"}
    ${isPinned && [
      pinnedColumnStyles(isPinned)({ theme }),
      css`
        background-color: inherit;
        position: sticky;
        z-index: 1;
      `,
    ]};
  `,
)

export const TableHeadSortIndicator = styled.div(
  ({ theme }) => css`
    display: inline-block;
    position: relative;
    width: ${theme.sizes.xs};
    height: ${theme.sizes.xs};
    margin-left: ${theme.space.s};
    vertical-align: middle;

    & > svg {
      position: absolute;
      left: 0;

      width: 0.45rem;
      height: 0.45rem;

      &:first-of-type {
        bottom: -1px;
      }

      &:last-of-type {
        top: -1px;
        transform: rotate(180deg);
      }
    }
  `,
)

export const TableRowOverride = styled(TableCell)`
  position: absolute;
  top: 50%;
  left: 50%;
  width: 100%;
  transform: translate(-50%, -50%);
  backdrop-filter: blur(10px);
  pointer-events: auto;
`
