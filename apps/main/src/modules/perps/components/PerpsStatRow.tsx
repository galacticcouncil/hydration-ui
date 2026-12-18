import { Flex, Text, TextProps } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC } from "react"

/** Label/value row with the value in mono so columns line up down the panel. */
export const PerpsStatRow: FC<{
  label: string
  value: string
  color?: TextProps["color"]
}> = ({ label, value, color }) => (
  <Flex justify="space-between" gap="base">
    <Text fs="p6" color={getToken("text.medium")}>
      {label}
    </Text>
    <Text fs="p6" font="mono" fw={600} color={color}>
      {value}
    </Text>
  </Flex>
)
