import { css, styled } from "@galacticcouncil/ui/utils"

import { TabMenuBadge } from "@/components/TabMenu/TabMenuBadge"

export const SChevron = styled.span<{ isOpen: boolean }>(
  ({ theme, isOpen }) => css`
    display: inline-flex;
    color: ${theme.text.low};
    transition: ${theme.transitions.transform};
    transform: rotate(${isOpen ? 180 : 0}deg);
  `,
)

export const SCollapseTrigger = styled.button(
  ({ theme }) => css`
    display: inline-flex;
    align-items: center;
    gap: ${theme.space.xs};

    padding: 0;
    border: none;
    background: none;
    cursor: pointer;

    font-family: ${theme.fontFamilies1.secondary};
    font-size: ${theme.fontSizes.p5};
    font-weight: 500;
    color: ${theme.text.low};
    transition: ${theme.transitions.colors};

    &:hover {
      color: ${theme.text.medium};
    }

    &:focus-visible {
      outline: 2px solid ${theme.controls.outline.active};
      outline-offset: 2px;
    }
  `,
)

// a part of the card that folds or unfolds the list: the header, and the
// summary while folded. Hover marks it and lifts the Hide/Show label.
export const SFoldArea = styled("div", {
  shouldForwardProp: (prop) =>
    prop !== "isTop" && prop !== "isBottom" && prop !== "inactive",
})<{ isTop?: boolean; isBottom?: boolean; inactive?: boolean }>(
  ({ theme, isTop, isBottom, inactive }) => css`
    cursor: ${inactive ? "auto" : "pointer"};
    transition: ${theme.transitions.colors};

    ${isTop &&
    css`
      border-top-left-radius: ${theme.radii.xl};
      border-top-right-radius: ${theme.radii.xl};
    `}

    ${isBottom &&
    css`
      border-bottom-left-radius: ${theme.radii.xl};
      border-bottom-right-radius: ${theme.radii.xl};
    `}

    ${!inactive &&
    css`
      &:hover {
        background: ${theme.surfaces.containers.high.hover};
      }

      &:hover button[aria-expanded] {
        color: ${theme.text.medium};
      }
    `}
  `,
)

// the number of positions beside the title: the lavender tab count badge,
// inline and a size up
export const SCountBadge = styled(TabMenuBadge)(
  ({ theme }) => css`
    position: static;
    transform: none;
    height: ${theme.space.xl};
    min-width: ${theme.space.xl};
    font-size: ${theme.fontSizes.p6};
  `,
)
