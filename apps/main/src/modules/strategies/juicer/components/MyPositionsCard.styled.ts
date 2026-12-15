import { containerSize, css, pxToRem, styled } from "@galacticcouncil/ui/utils"

// the min width of a stat column while the stats wrap under the value
const STAT_COLUMN_WIDTH = 150

export const SStats = styled.div(
  ({ theme }) => css`
    display: grid;
    grid-template-columns: repeat(
      auto-fill,
      minmax(${pxToRem(STAT_COLUMN_WIDTH)}, 1fr)
    );
    gap: ${theme.space.l};

    ${containerSize(
      "md",
      css`
        grid-template-columns: none;
        grid-auto-flow: column;
        grid-auto-columns: minmax(0, 1fr);
        gap: ${theme.space.xxl};
      `,
    )}
  `,
)
