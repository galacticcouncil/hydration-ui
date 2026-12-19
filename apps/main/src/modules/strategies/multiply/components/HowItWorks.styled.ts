import {
  Box,
  Flex,
  Grid,
  Icon,
  Separator,
  Stack,
} from "@galacticcouncil/ui/components"
import { containerSize, css, pxToRem, styled } from "@galacticcouncil/ui/utils"

// the width from which the stepper turns from vertical to horizontal
const STEPPER_WIDE = "26rem"

export const SSteps = styled(Grid)(css`
  grid-template-columns: 1fr;

  ${containerSize(
    STEPPER_WIDE,
    css`
      grid-template-columns: repeat(3, 1fr);
    `,
  )}
`)

export const SStep = styled(Grid)(
  ({ theme }) => css`
    grid-template-columns: ${pxToRem(40)} 1fr;
    column-gap: ${theme.space.m};

    ${containerSize(
      STEPPER_WIDE,
      css`
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: ${theme.space.s};
        text-align: center;
      `,
    )}
  `,
)

// the step's icon with the lines that join it to its neighbours
export const SStepTrack = styled(Flex)(css`
  flex-direction: column;

  ${containerSize(
    STEPPER_WIDE,
    css`
      flex-direction: row;
      width: 100%;
    `,
  )}
`)

export const SStepLine = styled(Separator)(css`
  display: none;
  flex: 1;

  ${containerSize(
    STEPPER_WIDE,
    css`
      display: block;
    `,
  )}
`)

export const SStepArrow = styled(Icon)(css`
  display: none;

  ${containerSize(
    STEPPER_WIDE,
    css`
      display: flex;
    `,
  )}
`)

export const SStepIcon = styled(Flex)(({ theme }) =>
  containerSize(
    STEPPER_WIDE,
    css`
      margin-inline: ${theme.space.s};
    `,
  ),
)

export const SStepConnector = styled(Box)(
  containerSize(
    STEPPER_WIDE,
    css`
      display: none;
    `,
  ),
)

export const SStepText = styled(Stack)(
  containerSize(
    STEPPER_WIDE,
    css`
      padding-bottom: 0;
    `,
  ),
)
