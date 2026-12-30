import { containerSize, css, styled } from "@galacticcouncil/ui/utils"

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
