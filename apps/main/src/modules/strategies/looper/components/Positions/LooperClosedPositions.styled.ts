import { css, styled } from "@galacticcouncil/ui/utils"

export const SClosedList = styled.div(
  ({ theme }) => css`
    & > * {
      padding: ${theme.space.l};
    }

    & > * + * {
      border-top: 1px solid ${theme.details.separators};
    }
  `,
)
