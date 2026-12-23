import { Box } from "@/components/Box"
import { Text } from "@/components/Text"
import { getToken } from "@/utils"

export type ChartCrosshairProps = {
  date: string
  time: string
}

export const ChartCrosshair: React.FC<ChartCrosshairProps> = ({
  date,
  time,
}) => {
  return (
    <Box>
      <Text
        align="center"
        fs="p5"
        color={getToken("text.low")}
        fw={500}
        lh={1.2}
        whiteSpace="nowrap"
      >
        {date}
      </Text>
      <Text
        align="center"
        fs="p3"
        color={getToken("text.medium")}
        fw={500}
        lh={1}
        whiteSpace="nowrap"
      >
        {time}
      </Text>
    </Box>
  )
}
