import { css, styled } from "@galacticcouncil/ui/utils"

export const SMarketButton = styled.button(
  ({ theme }) => css`
    display: inline-flex;
    align-items: center;
    gap: ${theme.space.s};
    flex-shrink: 0;

    padding-block: ${theme.space.s};
    padding-inline: ${theme.space.s} ${theme.space.m};

    cursor: pointer;
    color: ${theme.text.high};
    background: ${theme.surfaces.containers.dim.dimOnBg};
    border: solid 1px ${theme.controls.dim.accent};
    border-radius: ${theme.radii.full};

    &:hover {
      border-color: ${theme.controls.outline.active};
    }

    &:focus-visible {
      outline: ${theme.space.xs} solid ${theme.controls.outline.active};
      outline-offset: ${theme.scales.border.base};
    }
  `,
)
