import styled from "@emotion/styled"
import { LOGO_SIZES, LogoSize } from "@galacticcouncil/ui/components"
import { pxToRem } from "@galacticcouncil/ui/utils"

export const SEModeAssets = styled.span<{ anchor: "start" | "end" }>`
  display: inline-flex;
  align-items: center;

  /* the logo inside each tooltip trigger span is inline, which lifts it onto
     the text baseline; flex drops the line box so every item centres alike */
  > * {
    display: flex;
  }

  /* spreading moves the icons with transform, not margin, so the stack's
     box (and a table column sized to it) never changes width. Each item
     carries its index as --i, the wrapper its item count as --n. The
     anchored item stays put: "start" fans right, "end" fans left so a
     right-aligned stack stays inside its container. */
  --spread: calc(
    ${({ theme }) => theme.space.s} + ${({ theme }) => theme.space.xs}
  );
  position: relative;
  isolation: isolate;

  --origin: ${({ anchor }) => (anchor === "end" ? "calc(var(--n) - 1)" : 0)};

  > * {
    transition: transform 0.2s ${({ theme }) => theme.easings.outCubic};
  }

  > :not(:first-of-type) {
    margin-left: -${({ theme }) => theme.space.s};
  }

  &:hover > * {
    transform: translateX(calc((var(--i) - var(--origin)) * var(--spread)));
  }

  /* keeps the hover alive over the icons that slid past the box's edge;
     z-index -1 (inside the isolated stack) leaves it under their tooltips */
  &::after {
    content: "";
    position: absolute;
    inset: ${({ anchor }) =>
      anchor === "end" ? "0 100% 0 auto" : "0 auto 0 100%"};
    width: calc((var(--n) - 1) * var(--spread));
    z-index: -1;
  }

  @media (prefers-reduced-motion: reduce) {
    > * {
      transition: none;
    }
  }
`

export const SEModeAssetsMore = styled.span<{ size: LogoSize }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: ${({ size }) => pxToRem(LOGO_SIZES[size])};
  height: ${({ size }) => pxToRem(LOGO_SIZES[size])};
  position: relative;
  z-index: 1;
  flex-shrink: 0;
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ theme }) => theme.colors.darkBlue[300]};
`
