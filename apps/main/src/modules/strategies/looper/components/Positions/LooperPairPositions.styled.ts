import { containerSize, css, pxToRem, styled } from "@galacticcouncil/ui/utils"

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

export const POSITION_ROW_BREAKPOINT = "36rem"

export const POSITION_ROW_COLUMNS =
  "minmax(max-content, 2fr) minmax(0, 3fr) max-content"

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

export const SPositionActions = styled.div(
  ({ theme }) => css`
    display: none;

    ${containerSize(
      POSITION_ROW_BREAKPOINT,
      css`
        display: flex;
        align-items: center;
        gap: ${theme.space.s};
      `,
    )}
  `,
)

export const SStats = styled.div(
  ({ theme }) => css`
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(${pxToRem(96)}, 1fr);
    gap: ${theme.space.l};

    ${containerSize(
      POSITION_ROW_BREAKPOINT,
      css`
        gap: ${theme.space.xxl};
      `,
    )}
  `,
)

export const SDetails = styled.div(
  ({ theme }) => css`
    container-type: inline-size;
    overflow: hidden;

    & > div {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      margin: 0 0 -1px -1px;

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

    /* lets the progress bar shrink in a narrow cell */
    & > div > * > * {
      max-width: 100%;
    }
  `,
)
