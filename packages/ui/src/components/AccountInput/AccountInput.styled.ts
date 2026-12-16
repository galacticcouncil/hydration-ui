import { css } from "@emotion/react"
import styled from "@emotion/styled"

import { Input } from "@/components/Input"
import { TextMiddleTruncate } from "@/components/Text"

export const SAccountInput = styled(Input, {
  shouldForwardProp: (prop) => prop !== "showTruncated",
})<{ showTruncated: boolean }>(
  ({ showTruncated }) => css`
    flex: 1;
    min-width: 0;
    padding: 0;
    position: relative;

    ${showTruncated &&
    css`
      &:not(:focus-within) input {
        color: transparent;
      }

      &:focus-within [data-truncated] {
        display: none;
      }
    `}
  `,
)

export const STruncatedOverlay = styled(TextMiddleTruncate)`
  position: absolute;
  inset: 0;
  align-items: center;
  pointer-events: none;
`
