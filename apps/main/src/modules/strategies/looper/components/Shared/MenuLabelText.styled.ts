import styled from "@emotion/styled"

// Geist's caps sit high in the line box; trimming to cap height centres the label on
// its icon. Firefox ignores text-box, which leaves the label ~1px high.
export const SMenuLabelText = styled.span`
  text-box: trim-both cap alphabetic;
`
