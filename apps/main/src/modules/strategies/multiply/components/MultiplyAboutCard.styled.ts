import { Flex } from "@galacticcouncil/ui/components"
import { css, styled } from "@galacticcouncil/ui/utils"

// the line joins each number to the next; its offsets follow the number's `xl` size
export const SAboutStep = styled(Flex)(
  ({ theme }) => css`
    position: relative;

    &:not(:last-child)::after {
      content: "";
      position: absolute;
      left: calc(${theme.sizes.xl} / 2 - 0.5px);
      top: calc(${theme.sizes.xl} + ${theme.space.s});
      bottom: calc(-1 * ${theme.space.xl} + ${theme.space.s});
      width: 1px;
      background: ${theme.details.separators};
    }
  `,
)
