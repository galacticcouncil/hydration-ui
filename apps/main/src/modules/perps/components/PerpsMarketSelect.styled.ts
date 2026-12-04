import { css, styled } from "@galacticcouncil/ui/utils"

export const SMarketRow = styled.div(
  ({ theme }) => css`
    position: relative;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 0 ${theme.space.m};
    border-radius: ${theme.radii.m};

    &:hover {
      background: ${theme.surfaces.containers.dim.dimOnBg};
    }
  `,
)

/** The pair label; its `::after` stretches over the row, so the whole row
 *  selects the market while the star stays a separate button. */
export const SSelectButton = styled.button(
  ({ theme }) => css`
    padding: 0;

    cursor: pointer;
    text-align: left;
    color: inherit;
    background: none;
    border: none;

    &::after {
      content: "";
      position: absolute;
      inset: 0;
      border-radius: ${theme.radii.m};
    }

    &:focus-visible {
      outline: none;
    }

    &:focus-visible::after {
      outline: ${theme.space.xs} solid ${theme.controls.outline.active};
      outline-offset: -${theme.space.xs};
    }
  `,
)

export const SStarButton = styled.button(
  ({ theme }) => css`
    position: relative;
    z-index: 1;
    display: inline-flex;
    flex-shrink: 0;
    padding: 0;

    cursor: pointer;
    color: ${theme.icons.onSurface};
    background: none;
    border: none;
    border-radius: ${theme.radii.full};

    &:hover {
      color: ${theme.icons.onSurfaceHover};
    }

    &[aria-pressed="true"] {
      color: ${theme.accents.alertAlt.primary};
    }

    &:focus-visible {
      outline: ${theme.space.xs} solid ${theme.controls.outline.active};
    }

    &[aria-pressed="true"] svg {
      fill: currentColor;
    }
  `,
)

export const SChips = styled.div`
  overflow-x: auto;
  scrollbar-width: none;
`
