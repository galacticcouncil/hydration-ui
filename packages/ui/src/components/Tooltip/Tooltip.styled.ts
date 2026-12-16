import { css } from "@emotion/react"
import styled from "@emotion/styled"
import { Content, Trigger } from "@radix-ui/react-tooltip"

import { floatingScaleAnimation } from "@/styles/animations"
import { ThemeBaseProps } from "@/theme"
import { createVariants } from "@/utils"

export type TooltipSize = "small" | "medium" | "large"
/** A theme size key, or any CSS length such as `24rem` or `min(90vw, 400px)`. */
export type TooltipMaxWidth =
  | keyof ThemeBaseProps["sizes"]
  | (string & NonNullable<unknown>)

export const STrigger = styled(Trigger)`
  all: unset;

  height: fit-content;
`

const sizeVariants = createVariants<TooltipSize>((theme) => ({
  small: css`
    font-size: ${theme.fontSizes.p6};
    line-height: ${theme.lineHeights.s};
    padding: ${theme.space.s} ${theme.space.base};
    border-radius: ${theme.radii.base};
    box-shadow: 2px 2px 2px 0px rgba(41, 41, 60, 0.15);
  `,
  medium: css`
    font-size: ${theme.fontSizes.p5};
    line-height: ${theme.lineHeights.m};
    padding: ${theme.space.m} ${theme.space.l};
    border-radius: ${theme.radii.m};
    box-shadow: 4px 8px 20px 0px rgba(41, 41, 60, 0.3);
  `,
  large: css`
    font-size: ${theme.fontSizes.p4};
    line-height: ${theme.lineHeights.l};
    padding: ${theme.space.l} ${theme.space.xl};
    border-radius: ${theme.radii.m};
    box-shadow: 4px 8px 30px 0px rgba(41, 41, 60, 0.4);
  `,
}))

export const SContent = styled(Content, {
  shouldForwardProp: (prop) =>
    prop !== "size" && prop !== "paper" && prop !== "maxWidth",
})<{ size?: TooltipSize; paper?: boolean; maxWidth?: TooltipMaxWidth }>(
  ({ theme, size = "medium", paper, maxWidth = "4xl" }) => [
    css`
      z-index: ${theme.zIndices.tooltip};

      max-width: ${theme.sizes[maxWidth as keyof typeof theme.sizes] ??
      maxWidth};

      background: ${theme.details.tooltips};

      ${floatingScaleAnimation(theme)};
    `,
    sizeVariants(size),
    !paper &&
      css`
        html.light & {
          background: color-mix(in srgb, ${theme.details.tooltips}, white 35%);
        }
      `,
    paper &&
      css`
        background: ${theme.surfaces.themeBasePalette.surfaceHigh};
        border: 1px solid ${theme.details.borders};
        box-shadow:
          0px 3px 9px 0px rgba(0, 0, 0, 0.04),
          0px 14px 37px 0px rgba(0, 0, 0, 0.04);
      `,
  ],
)

export const tooltipTextFontSize: Record<TooltipSize, "p4" | "p5" | "p6"> = {
  small: "p6",
  medium: "p5",
  large: "p4",
}
