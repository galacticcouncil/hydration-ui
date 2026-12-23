import styled from "@emotion/styled"

import { LOGO_GAP, LOGO_OVERLAP } from "@/components/AssetLogo/AssetLogo.styled"
import { LOGO_SIZES, LogoSize } from "@/components/Logo"
import { pxToRem } from "@/utils"

import { LogoStackAnchor } from "./LogoStack"

const MORE_FONT_RATIO = 0.6

export const SLogoStack = styled.span<{
  size: LogoSize
  anchor: LogoStackAnchor
}>`
  --spread: ${({ size }) => pxToRem(LOGO_OVERLAP[size] + LOGO_GAP[size])};
  --origin: ${({ anchor }) => (anchor === "end" ? "calc(var(--n) - 1)" : 0)};

  display: inline-flex;
  align-items: center;
  width: fit-content;
  position: relative;
  isolation: isolate;

  /* transform, unlike margin, keeps the stack's width when it spreads */
  > * {
    display: flex;
    transition: transform 0.2s ${({ theme }) => theme.easings.outCubic};
  }

  > :not(:first-of-type) {
    margin-left: -${({ size }) => pxToRem(LOGO_OVERLAP[size])};
  }

  &:hover > * {
    transform: translateX(calc((var(--i) - var(--origin)) * var(--spread)));
  }

  /* keeps the hover alive over the logos that slid past the box's edge;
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

export const SLogoStackMore = styled.span<{ size: LogoSize }>`
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  position: relative;
  z-index: 1;
  width: ${({ size }) => pxToRem(LOGO_SIZES[size])};
  height: ${({ size }) => pxToRem(LOGO_SIZES[size])};
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ theme }) => theme.colors.darkBlue[300]};
  color: ${({ theme }) => theme.colors.basePalette.white};
  font-size: ${({ size }) => pxToRem(LOGO_SIZES[size] * MORE_FONT_RATIO)};
  font-weight: 600;
  line-height: 1;
`
