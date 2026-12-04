import { keyframes, Theme } from "@emotion/react"
import { Stack } from "@galacticcouncil/ui/components"
import { css, pxToRem, styled } from "@galacticcouncil/ui/utils"

const BOOK_COLUMNS = "1.1fr 1fr 1fr"

/** Shared by the book header and the chart title row beside it, so the two line up. */
export const PANE_HEADER_HEIGHT = pxToRem(30)

/**
 * Rows share the pane's height, so the book always fills its card. Size
 * containment keeps the rows (skeleton or live) from growing the pane: the
 * chart beside it sets the height. The negative margin pulls the book over the
 * card's padding (and the column gap) so depth bars run edge to edge; each
 * row pads its content back in.
 */
export const SBook = styled(Stack)(
  ({ theme }) => css`
    height: 100%;
    min-height: 0;
    contain: size;
    overflow: hidden;
    margin-inline: -${theme.space.m};

    & > * {
      padding-inline: ${theme.space.m};
    }
  `,
)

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
    /* Content-box, so the border sits below the shared height like the chart's separator. */
    box-sizing: content-box;
    height: ${PANE_HEADER_HEIGHT};
    border-bottom: 1px solid ${theme.details.separators};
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

/** Fades from the row's side color, once, when a new level appears. */
const flash = (color: string) => keyframes`
  from {
    background-color: color-mix(in srgb, ${color} 30%, transparent);
  }
`

/**
 * The depth bar is the background image; each row sets its own width.
 * `isNew` must not change after mount: setting it later would start the
 * flash then.
 */
export const SBookRow = styled.button<{ isBid: boolean; isNew: boolean }>(
  ({ theme, isBid, isNew }) => {
    const { positive, negative } = theme.details.values
    const barColor = `color-mix(in srgb, ${isBid ? positive : negative} 16%, transparent)`

    return css`
      ${rowGrid(theme)};
      width: 100%;
      padding-block: 0;

      cursor: pointer;
      color: inherit;
      background: linear-gradient(${barColor}, ${barColor}) left / 0 100%
        no-repeat;
      border: none;

      &:hover {
        background-color: ${theme.surfaces.containers.dim.dimOnBg};
      }

      ${isNew &&
      css`
        animation: ${flash(isBid ? positive : negative)} 0.6s ease-out;

        @media (prefers-reduced-motion: reduce) {
          animation: none;
        }
      `}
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
