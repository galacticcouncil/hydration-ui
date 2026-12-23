import { css, styled } from "@galacticcouncil/ui/utils"

export const SClosedList = styled.div(
  ({ theme }) => css`
    & > * {
      padding: ${theme.space.l};
    }

    & > * + * {
      border-top: 1px solid ${theme.details.separators};
    }

    & > a {
      text-decoration: none;
      transition: ${theme.transitions.colors};

      &:hover {
        background-color: ${theme.controls.dim.hover};
      }

      &:focus-visible {
        outline: 2px solid ${theme.controls.outline.active};
        outline-offset: -2px;
      }
    }
  `,
)
