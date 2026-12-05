import { css, styled } from "@galacticcouncil/ui/utils"

import { TpslKind } from "@/modules/perps/utils/tpsl"

/**
 * Recolours the ui Slider's range and thumb: green for take profit, red for
 * stop loss. Radix marks the root, track and range with `data-orientation`;
 * the thumb is the `role="slider"` element.
 */
export const STpslSlider = styled.div<{ kind: TpslKind }>(({ theme, kind }) => {
  const accent =
    kind === "tp"
      ? theme.details.values.positive
      : theme.details.values.negative

  return css`
    & [data-orientation] > [data-orientation] > [data-orientation],
    & [role="slider"] {
      background: ${accent};
    }

    @media (pointer: fine) {
      & [role="slider"]:hover,
      & [role="slider"]:focus-visible,
      & [role="slider"]:active {
        box-shadow: 0 0 0 4px color-mix(in srgb, ${accent} 30%, transparent);
      }
    }
  `
})
