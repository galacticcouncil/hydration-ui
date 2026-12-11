import { Flex } from "@galacticcouncil/ui/components"
import { css, styled } from "@galacticcouncil/ui/utils"

export const SXcTwapScanLists = styled(Flex)(
  ({ theme }) => css`
    flex-direction: column;
    overflow: hidden;
    margin-inline: var(--modal-content-inset);
    margin-bottom: var(--modal-content-inset);
    border-bottom-left-radius: ${theme.radii.xl};
    border-bottom-right-radius: ${theme.radii.xl};
    background: ${theme.surfaces.containers.dim.dimOnBg};
  `,
)
