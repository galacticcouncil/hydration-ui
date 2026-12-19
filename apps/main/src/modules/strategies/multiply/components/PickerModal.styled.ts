import { Box } from "@galacticcouncil/ui/components"
import { css, styled } from "@galacticcouncil/ui/utils"

export const SPickerRow = styled(Box, {
  shouldForwardProp: (prop) => prop !== "grid" && prop !== "bordered",
})<{ grid: string; bordered?: boolean }>(
  ({ theme, grid, bordered }) => css`
    display: grid;
    grid-template-columns: ${grid};
    align-items: center;
    gap: ${theme.space.s};

    padding-inline: var(--modal-content-padding);

    ${bordered &&
    css`
      height: 100%;
      border-top: 1px solid ${theme.details.separators};
      cursor: pointer;
      outline: none;

      &[aria-selected="true"] {
        background: ${theme.surfaces.containers.dim.dimOnBg};
      }

      &:hover,
      &:focus-visible {
        background: ${theme.surfaces.containers.high.hover};
      }

      &[aria-disabled="true"] {
        cursor: default;
        background: transparent;

        /* the asset fades, its status badge stays legible */
        & > :first-child {
          opacity: 0.5;
        }
      }
    `}
  `,
)
