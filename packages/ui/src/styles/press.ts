import { css, type Theme } from "@emotion/react"

import { easings } from "@/styles/easings"

export const pressedCardFill = (theme: Theme) =>
  `color-mix(in oklab, ${theme.controls.dim.hover}, ${theme.text.high} 2%)`

/**
 * Tactile press feedback. A menu trigger does not scale: its menu opens on
 * press and takes its position and width from the trigger's scaled box.
 */
export const pressScaleTransition = `scale 0.1s ${easings.outQuad}`

export const pressScale = css`
  &:active:not(:disabled):not([aria-disabled="true"]):not(
      [aria-busy="true"]
    ):not([aria-haspopup="menu"]) {
    scale: 0.96;
  }

  @media (prefers-reduced-motion: reduce) {
    &:active {
      scale: 1;
    }
  }
`
