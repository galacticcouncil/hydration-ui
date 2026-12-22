import { containerSize, css, styled } from "@galacticcouncil/ui/utils"

export const SSummary = styled.div(
  ({ theme }) => css`
    container-type: inline-size;
    overflow: hidden;

    & > div {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      margin: 0 0 -1px -1px;

      /* half a row is too narrow for the rewards with their button */
      & > div:nth-child(n + 3) {
        grid-column: 1 / -1;
      }

      ${containerSize(
        "28rem",
        css`
          grid-template-columns: repeat(2, minmax(max-content, 1fr));

          & > div:nth-child(n + 3) {
            grid-column: auto;
          }

          &:not(:has(> :nth-child(4))) {
            grid-template-columns: none;
            grid-auto-flow: column;
            grid-auto-columns: minmax(0, 1fr);
          }
        `,
      )}

      ${containerSize(
        "44rem",
        css`
          grid-template-columns: none;
          grid-auto-flow: column;
          grid-auto-columns: minmax(max-content, 1fr);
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
