import { containerSize, css, pxToRem, styled } from "@galacticcouncil/ui/utils"

import { TabMenuBadge } from "@/components/TabMenu/TabMenuBadge"

// the card's summary row; clicking it expands the details
export const SPositionHeader = styled.div(
  ({ theme }) => css`
    cursor: pointer;
    border-radius: ${theme.radii.m};

    & > div > div {
      background-color: transparent;
      border: none;
      border-radius: 0;
    }

    &:focus-visible {
      outline: 2px solid ${theme.controls.outline.active};
      outline-offset: 2px;
    }
  `,
)

export const SChevron = styled.span<{ isOpen: boolean }>(
  ({ theme, isOpen }) => css`
    display: inline-flex;
    color: ${theme.text.low};
    transition: ${theme.transitions.transform};
    transform: rotate(${isOpen ? 180 : 0}deg);
  `,
)

// the card width from which a position is one row: PositionCard's breakpoint
export const POSITION_ROW_BREAKPOINT = "36rem"

// one row: the name and each of the two stats one even share, the actions
// their own width; the shares line the stats up across cards
export const POSITION_ROW_COLUMNS =
  "minmax(max-content, 1fr) minmax(0, 2fr) max-content"

// a position's value, its Long or Short badge and its USD value. The badge sits
// beside the value on one row; on a narrow card beside the shorter USD value,
// where it doesn't push the actions onto a line of their own.
export const SPositionValue = styled.div(
  ({ theme }) => css`
    display: grid;
    grid-template-columns: max-content 1fr;
    align-items: center;
    justify-items: start;
    gap: ${theme.space.xs} ${theme.space.s};

    & > :first-child {
      grid-column: 1 / -1;
    }

    & > :last-child {
      grid-area: 2 / 1;
    }

    ${containerSize(
      POSITION_ROW_BREAKPOINT,
      css`
        & > :first-child {
          grid-column: 1;
        }

        & > :last-child {
          grid-area: 2 / 1 / auto / -1;
        }
      `,
    )}
  `,
)

// the width of one stat on a row, so every card's PnL and APY line up
const STAT_ROW_WIDTH = "6rem"

// the min width of a value column, in the stats and in the details below them
export const STAT_COLUMN_WIDTH = 150

// Wrapped under the value (narrow card), the stats take the details' columns
// so the two line up; on one row they sit side by side at a fixed width each.
export const SStats = styled.div(
  ({ theme }) => css`
    display: grid;
    grid-template-columns: repeat(
      auto-fill,
      minmax(${pxToRem(STAT_COLUMN_WIDTH)}, 1fr)
    );
    gap: ${theme.space.l};

    ${containerSize(
      POSITION_ROW_BREAKPOINT,
      css`
        grid-template-columns: none;
        grid-auto-flow: column;
        grid-auto-columns: minmax(${STAT_ROW_WIDTH}, 1fr);
        gap: ${theme.space.xxl};
      `,
    )}
  `,
)

// the summary's cells, split by hairlines: two columns (an odd last cell full
// width), and one row once the card fits them. Each cell draws its own bottom and left line and the grid
// hides the outer ones, so either layout keeps a clean grid.
export const SSummary = styled.div(
  ({ theme }) => css`
    container-type: inline-size;
    overflow: hidden;

    & > div {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      margin: 0 0 -1px -1px;

      & > div:last-child:nth-child(odd) {
        grid-column: 1 / -1;
      }

      ${containerSize(
        "28rem",
        css`
          &:not(:has(> :nth-child(4))) {
            grid-template-columns: none;
            grid-auto-flow: column;
            grid-auto-columns: minmax(0, 1fr);

            /* one row: a pinned last cell would jump to the first column */
            & > div:last-child:nth-child(odd) {
              grid-column: auto;
            }
          }
        `,
      )}

      ${containerSize(
        "44rem",
        css`
          grid-template-columns: none;
          grid-auto-flow: column;
          grid-auto-columns: minmax(0, 1fr);

          & > div:last-child:nth-child(odd) {
            grid-column: auto;
          }
        `,
      )}
    }

    & > div > div {
      min-width: 0;
      padding: ${theme.space.l} ${theme.space.xl};
      border-bottom: 1px solid ${theme.details.separators};
      border-left: 1px solid ${theme.details.separators};
    }
  `,
)

export const SCollapseTrigger = styled.button(
  ({ theme }) => css`
    display: inline-flex;
    align-items: center;
    gap: ${theme.space.xs};

    padding: 0;
    border: none;
    background: none;
    cursor: pointer;

    font-family: ${theme.fontFamilies1.secondary};
    font-size: ${theme.fontSizes.p5};
    font-weight: 500;
    color: ${theme.text.low};
    transition: ${theme.transitions.colors};

    &:hover {
      color: ${theme.text.medium};
    }

    &:focus-visible {
      outline: 2px solid ${theme.controls.outline.active};
      outline-offset: 2px;
    }
  `,
)

// the PnL value: one click switches every position between $ and %
export const SPnlToggle = styled.button(
  ({ theme }) => css`
    padding: 0;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    text-align: inherit;
    cursor: pointer;

    &:hover {
      text-decoration: underline dotted ${theme.text.low};
      text-underline-offset: 3px;
    }

    &:focus-visible {
      outline: 2px solid ${theme.controls.outline.active};
      outline-offset: 2px;
    }
  `,
)

// a position's details: their eight stats as 4 + 4 when four columns fit, else
// two columns, so no row is left short. Split by hairlines like the summary:
// each stat draws its bottom and left line and the grid hides the outer ones.
export const SDetails = styled.div(
  ({ theme }) => css`
    container-type: inline-size;
    overflow: hidden;

    & > div {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      margin: 0 0 -1px -1px;

      /* four columns of STAT_COLUMN_WIDTH (150px) */
      ${containerSize(
        "37.5rem",
        css`
          grid-template-columns: repeat(4, minmax(0, 1fr));
        `,
      )}
    }

    & > div > * {
      min-width: 0;
      padding: ${theme.space.l};
      border-bottom: 1px solid ${theme.details.separators};
      border-left: 1px solid ${theme.details.separators};
    }
  `,
)

// a part of the card that folds or unfolds the list: the header, and the
// summary while folded. Hover marks it and lifts the Hide/Show label.
export const SFoldArea = styled("div", {
  shouldForwardProp: (prop) =>
    prop !== "isTop" && prop !== "isBottom" && prop !== "inactive",
})<{ isTop?: boolean; isBottom?: boolean; inactive?: boolean }>(
  ({ theme, isTop, isBottom, inactive }) => css`
    cursor: ${inactive ? "auto" : "pointer"};
    transition: ${theme.transitions.colors};

    ${isTop &&
    css`
      border-top-left-radius: ${theme.radii.xl};
      border-top-right-radius: ${theme.radii.xl};
    `}

    ${isBottom &&
    css`
      border-bottom-left-radius: ${theme.radii.xl};
      border-bottom-right-radius: ${theme.radii.xl};
    `}

    ${!inactive &&
    css`
      &:hover {
        background: ${theme.surfaces.containers.high.hover};
      }

      &:hover button[aria-expanded] {
        color: ${theme.text.medium};
      }
    `}
  `,
)

// the number of positions beside the title: the lavender tab count badge,
// inline and a size up
export const SCountBadge = styled(TabMenuBadge)(
  ({ theme }) => css`
    position: static;
    transform: none;
    height: ${theme.space.xl};
    min-width: ${theme.space.xl};
    font-size: 0.6875rem;
  `,
)
