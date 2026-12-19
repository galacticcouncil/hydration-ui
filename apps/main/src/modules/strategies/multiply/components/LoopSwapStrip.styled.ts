import { Flex } from "@galacticcouncil/ui/components"
import { css, styled } from "@galacticcouncil/ui/utils"

// the info alert's colour, fading out to the right
export const SLoopSwapStrip = styled(Flex)(
  ({ theme }) => css`
    background: linear-gradient(
      90deg,
      ${theme.colors.azureBlue.alpha[500]} 0%,
      transparent 100%
    );
  `,
)
