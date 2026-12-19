import { Box, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"

type PairDetailsSectionProps = {
  title: string
  children: React.ReactNode
}

export const PairDetailsSection: React.FC<PairDetailsSectionProps> = ({
  title,
  children,
}) => (
  <Box>
    <Text font="primary" fs="p3" mb="l" fw={600} color={getToken("text.high")}>
      {title}
    </Text>
    {children}
  </Box>
)
