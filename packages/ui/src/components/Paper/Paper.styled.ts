import { css } from "@emotion/react"
import styled from "@emotion/styled"

import { Box } from "@/components/Box"
import { createVariants } from "@/utils"

import { PaperProps } from "./Paper"

const variants = createVariants((theme) => ({
  bordered: css`
    border: 1px solid ${theme.details.borders};
  `,
  plain: css``,
}))

export const SPaper = styled(Box, {
  shouldForwardProp: (prop) =>
    !["variant", "shadow", "hoverable"].includes(prop),
})<PaperProps>(
  ({
    theme,
    variant = "bordered",
    shadow = true,
    hoverable = false,
    bg = "high",
  }) => [
    variants(variant),
    hoverable &&
      css`
        transition: ${theme.transitions.colors};
        transition-duration: 300ms;
        transition-timing-function: ease-in-out;

        /* && outranks the light-mode dim background below */
        &&:hover,
        &&:has(:focus-visible) {
          background-color: ${bg === "dim"
            ? theme.controls.dim.hover
            : theme.surfaces.containers.high.hover};
        }

        @media (prefers-reduced-motion: reduce) {
          transition: none;
        }
      `,
    shadow &&
      css`
        box-shadow:
          0px 3px 9px 0px rgba(0, 0, 0, 0.04),
          0px 14px 37px 0px rgba(0, 0, 0, 0.04);
      `,
    css`
      background-color: ${{
        high: theme.surfaces.themeBasePalette.surfaceHigh,
        dim: theme.controls.dim.base,
        mid: theme.surfaces.containers.mid.primary,
      }[bg]};
    `,
    bg === "dim" &&
      css`
        html.light & {
          background-color: color-mix(
            in srgb,
            ${theme.controls.dim.base} 50%,
            transparent
          );
        }
      `,
  ],
)
