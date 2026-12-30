import { css, styled } from "@galacticcouncil/ui/utils"

export const SFigureCells = styled.div(
  ({ theme }) => css`
    overflow: hidden;

    /* hides the outer borders, wherever the cells wrap */
    & > div {
      margin: 0 0 -1px -1px;
    }

    & > div > * {
      min-width: 0;
      padding: ${theme.space.l};
      border-bottom: 1px solid ${theme.details.separators};
      border-left: 1px solid ${theme.details.separators};
    }
  `,
)
