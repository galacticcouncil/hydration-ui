import { css } from "@emotion/react"
import styled from "@emotion/styled"

export const SLoopSwapStep = styled.div(
  ({ theme }) => css`
    --swap-section-padding-inline: var(
      --modal-content-padding,
      ${theme.containers.paddings.primary}
    );
    --swap-section-inset-inline: calc(var(--swap-section-padding-inline) * -1);
  `,
)
