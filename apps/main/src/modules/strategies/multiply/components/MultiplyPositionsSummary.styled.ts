import { containerSize, css, styled } from "@galacticcouncil/ui/utils"

// two columns, or one row once the cells fit. Each cell draws its bottom and left
// hairline; the negative margin hides the outer ones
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
