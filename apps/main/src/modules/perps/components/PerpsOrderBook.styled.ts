import { Theme } from "@emotion/react"
import { Stack } from "@galacticcouncil/ui/components"
import { css, styled } from "@galacticcouncil/ui/utils"

const BOOK_COLUMNS = "1.1fr 1fr 1fr"

/**
 * Rows share the pane's height, so the book always fills its card. Size
 * containment keeps the rows (skeleton or live) from growing the pane: the
 * chart beside it sets the height.
 */
export const SBook = styled(Stack)`
  height: 100%;
  min-height: 0;
  contain: size;
  overflow: hidden;
`

const rowGrid = (theme: Theme) => css`
  display: grid;
  grid-template-columns: ${BOOK_COLUMNS};
  align-items: center;
  gap: ${theme.space.base};
  flex: 1;
  min-height: 0;
`

export const SBookHeader = styled.div(
  ({ theme }) => css`
    ${rowGrid(theme)};
    flex: 0 0 auto;
    padding-bottom: ${theme.space.xs};
  `,
)

/** One bar across all columns, at a live row's height. */
export const SBookSkeletonRow = styled.div(
  ({ theme }) => css`
    ${rowGrid(theme)};

    & > * {
      grid-column: 1 / -1;
    }
  `,
)

/** The depth bar is the background image; each row sets its own width. */
export const SBookRow = styled.button<{ isBid: boolean }>(
  ({ theme, isBid }) => {
    const { positive, negative } = theme.details.values
    const barColor = `color-mix(in srgb, ${isBid ? positive : negative} 16%, transparent)`

    return css`
      ${rowGrid(theme)};
      width: 100%;
      padding: 0;

      cursor: pointer;
      color: inherit;
      background: linear-gradient(${barColor}, ${barColor}) left / 0 100%
        no-repeat;
      border: none;

      &:hover {
        background-color: ${theme.surfaces.containers.dim.dimOnBg};
      }
    `
  },
)

export const SMidRow = styled.div(
  ({ theme }) => css`
    display: flex;
    align-items: center;
    gap: ${theme.space.xs};
    flex: 1.5;
    min-height: 0;
  `,
)
