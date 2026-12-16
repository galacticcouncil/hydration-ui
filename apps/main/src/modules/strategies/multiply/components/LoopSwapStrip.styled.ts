import { css } from "@emotion/react"
import styled from "@emotion/styled"

// the info alert's colour, fading out to the right
export const SLoopSwapStrip = styled.div(
  ({ theme }) => css`
    display: flex;
    align-items: center;
    gap: ${theme.space.base};
    min-height: 2rem;
    padding: ${theme.space.xs} ${theme.space.base};
    border-radius: ${theme.space.base};
    background: linear-gradient(
      90deg,
      ${theme.colors.azureBlue.alpha[500]} 0%,
      transparent 100%
    );
  `,
)
