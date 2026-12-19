import { containerSize, css, pxToRem, styled } from "@galacticcouncil/ui/utils"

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

// the card width from which a position is one row: PositionCard's breakpoint
export const POSITION_ROW_BREAKPOINT = "36rem"

// one row: the name and each of the two stats one even share, the actions
// their own width; the shares line the stats up across cards
export const POSITION_ROW_COLUMNS =
  "minmax(max-content, 1fr) minmax(0, 2fr) max-content"

// value, Long or Short badge, USD value. On a narrow card the badge sits beside the
// shorter USD value, so it doesn't push the actions onto their own line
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
const STAT_ROW_WIDTH = pxToRem(96)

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

// two or four columns, so eight stats leave no short row. Each stat draws its bottom
// and left hairline; the negative margin hides the outer ones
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
