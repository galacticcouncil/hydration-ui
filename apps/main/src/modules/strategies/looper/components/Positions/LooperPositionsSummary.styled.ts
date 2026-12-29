import { containerSize, css, styled } from "@galacticcouncil/ui/utils"

export const SSummary = styled.div(
  ({ theme }) => css`
    container-type: inline-size;
    overflow: hidden;

    & > div {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      margin: 0 0 -1px -1px;

      & > :last-child:nth-child(odd) {
        grid-column: 1 / -1;
      }

      ${containerSize(
        "28rem",
        css`
          grid-template-columns: repeat(2, minmax(max-content, 1fr));

          &:not(:has(> :nth-child(4))) {
            grid-template-columns: none;
            grid-auto-flow: column;
            grid-auto-columns: minmax(0, 1fr);

            & > :last-child {
              grid-column: auto;
            }
          }
        `,
      )}

      ${containerSize(
        "44rem",
        css`
          &:has(> :nth-child(4)) {
            grid-template-columns: repeat(4, minmax(max-content, 1fr));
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
