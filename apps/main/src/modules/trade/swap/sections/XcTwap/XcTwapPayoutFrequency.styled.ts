import { css } from "@emotion/react"
import styled from "@emotion/styled"
import { CollapsibleRoot } from "@galacticcouncil/ui/components"

import { SwapSummaryRow } from "@/modules/trade/swap/components/SwapSummaryRow"

export const SPayoutFrequency = styled(CollapsibleRoot)(
  ({ theme }) => css`
    /* flow-root keeps the header row's margin inside the background */
    display: flow-root;
    padding-inline: var(--swap-section-padding-inline);
    margin-inline: var(--swap-section-inset-inline);

    &:hover,
    &[data-state="open"] {
      background: ${theme.surfaces.containers.dim.dimOnBg};
    }
  `,
)

export const SPayoutFrequencyHeader = styled(SwapSummaryRow)`
  cursor: pointer;
`

export const SPayoutOption = styled.button(
  ({ theme }) => css`
    position: relative;
    isolation: isolate;

    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: ${theme.space.base};

    padding: ${theme.space.m} var(--swap-section-padding-inline);
    margin-inline: var(--swap-section-inset-inline);

    cursor: pointer;
    text-align: left;

    &::before {
      content: "";
      position: absolute;
      inset: ${theme.space.s} ${theme.space.base};
      z-index: -1;
      border-radius: ${theme.radii.m};
    }

    &[aria-checked="true"]::before {
      background: ${theme.buttons.secondary.accent.rest};
    }

    &:hover:not([aria-checked="true"])::before {
      background: ${theme.surfaces.containers.dim.dimOnBg};
    }
  `,
)
