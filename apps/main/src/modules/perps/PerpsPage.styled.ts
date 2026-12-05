import { Box, Flex, Stack } from "@galacticcouncil/ui/components"
import { mq } from "@galacticcouncil/ui/theme"
import { css, pxToRem, styled } from "@galacticcouncil/ui/utils"

import {
  HEADER_HEIGHT,
  MOBILE_TAB_BAR_HEIGHT,
  TOP_NAVBAR_BREAKPOINT,
} from "@/modules/layout/constants"

export const PERPS_TICKET_WIDTH = pxToRem(380)

const TRADE_BAR_HEIGHT = pxToRem(64)

/** With `data-trade-bar`, the page clears the fixed Long / Short bar. */
export const SPerpsPage = styled(Stack)(
  ({ theme }) => css`
    &[data-trade-bar] {
      padding-bottom: calc(${TRADE_BAR_HEIGHT} + ${theme.space.l});
    }
  `,
)

export const STicketColumn = styled(Box)(
  ({ theme }) => css`
    position: sticky;
    top: calc(${HEADER_HEIGHT} + ${theme.space.l});
  `,
)

/**
 * Fixed to the bottom of the viewport below xl. While the app's MobileTabBar
 * is shown (below the top-navbar breakpoint) the bar sits on top of it.
 */
export const STradeBar = styled(Flex)(
  ({ theme }) => css`
    position: fixed;
    left: 0;
    right: 0;
    bottom: ${MOBILE_TAB_BAR_HEIGHT};
    z-index: ${theme.zIndices.header};

    height: ${TRADE_BAR_HEIGHT};
    padding-inline: var(--layout-gutter);

    background: ${theme.surfaces.themeBasePalette.background};
    border-top: 1px solid ${theme.details.separators};

    ${mq(TOP_NAVBAR_BREAKPOINT)} {
      bottom: 0;
    }
  `,
)
