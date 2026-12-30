import { css } from "@emotion/react"

import { Box } from "@/components/Box"
import { Flex } from "@/components/Flex"
import { styled } from "@/utils"

export const SPagination = styled(Flex)(
  ({ theme }) => css`
    position: sticky;
    left: 0;
    justify-content: center;
    padding: ${theme.space.base};
    border-top: 1px solid ${theme.details.separators};
  `,
)

export const SCollapsible = styled(Box)(
  ({ theme }) => css`
    padding: var(--table-column-padding-x);

    /* a nested table has a row gap above its header already */
    &:has(> table) {
      padding: calc(${theme.space.s} + ${theme.space.base});
      padding-block-start: ${theme.space.s};
    }
  `,
)
