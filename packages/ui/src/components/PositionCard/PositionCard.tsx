import { getToken } from "@galacticcouncil/ui/utils"
import { FC, ReactNode } from "react"

import { Paper } from "@/components/Paper"
import {
  type PositionCardBreakpoint,
  SActionColumn,
  SNameColumn,
  SRowContainer,
  SValuesColumn,
} from "@/components/PositionCard/PositionCard.styled"
import { ResponsiveScope } from "@/components/ResponsiveScope"
import { Text } from "@/components/Text"

export type PositionCardProps = {
  logo: ReactNode
  symbol: ReactNode
  stats: ReactNode
  cta?: ReactNode
  columns?: number | string
  /** container width from which the card is one row; `md` by default */
  breakpoint?: PositionCardBreakpoint
  /** grid-template-columns of the one-row layout: name, stats, actions */
  rowColumns?: string
}

export const PositionCard: FC<PositionCardProps> = ({
  logo,
  symbol,
  stats,
  cta,
  columns,
  breakpoint,
  rowColumns,
}) => {
  return (
    <ResponsiveScope>
      <Paper p="l" shadow={false} bg="dim" borderRadius="m">
        <SRowContainer breakpoint={breakpoint} rowColumns={rowColumns}>
          <SNameColumn align="center" gap="s">
            {logo}
            {typeof symbol === "string" ? (
              <Text fs="p3" fw={500} color={getToken("text.high")}>
                {symbol}
              </Text>
            ) : (
              symbol
            )}
          </SNameColumn>

          <SValuesColumn columns={columns} breakpoint={breakpoint}>
            {stats}
          </SValuesColumn>

          <SActionColumn
            breakpoint={breakpoint}
            rowColumns={rowColumns}
            direction="column"
            align="flex-end"
            gap="xs"
          >
            {cta}
          </SActionColumn>
        </SRowContainer>
      </Paper>
    </ResponsiveScope>
  )
}
