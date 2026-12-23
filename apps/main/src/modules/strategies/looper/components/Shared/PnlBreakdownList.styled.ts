import { css, styled } from "@galacticcouncil/ui/utils"

export const SRows = styled.div<{ isExpanding: boolean }>(
  ({ theme, isExpanding }) =>
    isExpanding &&
    css`
      display: grid;
      animation: ${theme.animations.expand} 300ms ${theme.easings.outExpo};

      & > * {
        min-height: 1lh;
        overflow-y: clip;
        animation: ${theme.animations.fadeIn} 300ms ease-out;
      }
    `,
)
