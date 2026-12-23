import { css, styled } from "@galacticcouncil/ui/utils"

export const SBreakdownRowButton = styled.button(
  ({ theme }) => css`
    all: unset;
    box-sizing: border-box;
    display: block;
    width: 100%;
    cursor: pointer;

    &:focus-visible {
      border-radius: ${theme.radii.base};
      outline: 2px solid ${theme.controls.outline.active};
      outline-offset: 2px;
    }
  `,
)
