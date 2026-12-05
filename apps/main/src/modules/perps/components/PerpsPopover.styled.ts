import { Paper } from "@galacticcouncil/ui/components"
import { css, styled } from "@galacticcouncil/ui/utils"

export const SPerpsPopoverContent = styled(Paper)(
  ({ theme }) => css`
    z-index: ${theme.zIndices.popover};
  `,
)
