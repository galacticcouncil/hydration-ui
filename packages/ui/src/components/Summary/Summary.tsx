import { StackProps } from "@galacticcouncil/ui/components"
import { ReactNode } from "react"

import { SSummary, SummaryRowHeight } from "./Summary.styled"
import { SummaryRow, SummaryRowProps } from "./SummaryRow"

type ContentProps =
  | {
      readonly rows: ReadonlyArray<SummaryRowProps>
      readonly children?: never
    }
  | {
      readonly children: ReactNode
      readonly rows?: never
    }

type SummaryProps = Omit<StackProps, "children"> &
  ContentProps & { readonly rowHeight?: SummaryRowHeight }

export const Summary = ({
  rows,
  children,
  separated = true,
  rowHeight = "compact",
  ...props
}: SummaryProps) => (
  <SSummary separated={separated} rowHeight={rowHeight} {...props}>
    {rows?.map((row, i) => <SummaryRow key={`${row.label}_${i}`} {...row} />) ??
      children}
  </SSummary>
)
