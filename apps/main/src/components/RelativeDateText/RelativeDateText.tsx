import { Text, TextProps } from "@galacticcouncil/ui/components"

import { useRelativeDate } from "@/hooks/useRelativeDate"

export type RelativeDateTextProps = TextProps & {
  date: Date
  shortFormat?: boolean
  withSeconds?: boolean
}

export const RelativeDateText: React.FC<RelativeDateTextProps> = ({
  date,
  shortFormat = false,
  withSeconds,
  ...props
}) => {
  const dateString = useRelativeDate(date, { shortFormat, withSeconds })

  return <Text {...props}>{dateString}</Text>
}
