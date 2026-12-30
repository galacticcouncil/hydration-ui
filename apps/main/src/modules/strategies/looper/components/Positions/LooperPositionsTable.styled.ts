import { TableContainer } from "@galacticcouncil/ui/components"
import { css, styled } from "@galacticcouncil/ui/utils"

export const FROM_SMALL = "from-small"
export const FROM_MEDIUM = "from-medium"
export const BELOW_SMALL = "below-small"
export const BELOW_MEDIUM = "below-medium"

export const SPositionsTable = styled(TableContainer)(
  ({ theme }) => css`
    container-type: inline-size;

    @container (inline-size < 41rem) {
      .${FROM_MEDIUM} {
        display: none;
      }

      thead th:last-of-type {
        width: 0;
      }
    }

    @container (inline-size < 28rem) {
      .${FROM_SMALL} {
        display: none;
      }

      thead th,
      tbody td {
        padding-inline: ${theme.space.base};
      }
    }

    @container (inline-size >= 28rem) {
      .${BELOW_SMALL} {
        display: none;
      }
    }

    @container (inline-size >= 41rem) {
      .${BELOW_MEDIUM} {
        display: none;
      }
    }
  `,
)

/** Squeezed columns would follow their content, and the tables of the kinds would no longer line up. */
export const SKindPositionsTable = styled(SPositionsTable)`
  @container (inline-size < 41rem) {
    table {
      table-layout: fixed;
    }

    thead th:first-of-type {
      width: auto;
    }

    thead th:last-of-type {
      width: 3.5rem;
    }
  }

  @container (inline-size < 28rem) {
    thead th:last-of-type {
      width: 3rem;
    }
  }
`
