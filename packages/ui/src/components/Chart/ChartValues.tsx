import { ReactNode } from "react"

import { Box } from "@/components/Box"
import { Flex, FlexProps } from "@/components/Flex"
import { Skeleton } from "@/components/Skeleton"
import { Text } from "@/components/Text"
import { getToken } from "@/utils"

export type ChartValuesProps = {
  value?: ReactNode
  displayValue?: ReactNode
  isLoading?: boolean
} & FlexProps

export const ChartValues: React.FC<ChartValuesProps> = ({
  value,
  displayValue,
  isLoading = false,
  ...props
}) => {
  return (
    <Flex direction="column" {...props}>
      {(value || isLoading) && (
        <Text fs={["p3", "p1"]} fw={600} asChild={typeof value !== "string"}>
          {isLoading ? <Skeleton width={100} height="1em" /> : value}
        </Text>
      )}
      {(displayValue || isLoading) &&
        (isLoading && !displayValue ? (
          <Box>
            <Text fs="p5" color={getToken("text.medium")}>
              <Skeleton width={80} height="1em" />
            </Text>
          </Box>
        ) : (
          <Text
            fs="p5"
            color={getToken("text.medium")}
            asChild={typeof displayValue !== "string"}
          >
            {isLoading ? <Skeleton width={50} height="1em" /> : displayValue}
          </Text>
        ))}
    </Flex>
  )
}
