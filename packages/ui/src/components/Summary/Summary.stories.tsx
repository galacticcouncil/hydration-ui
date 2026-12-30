import type { Meta, StoryObj } from "@storybook/react-vite"

import { Flex, Text, Toggle } from "@/components"

import { Summary } from "./Summary"

type Story = StoryObj<typeof Summary>

export default {
  component: Summary,
  argTypes: {
    rowHeight: {
      control: "inline-radio",
      options: ["tight", "compact", "loose"],
    },
  },
} satisfies Meta<typeof Summary>

export const Default: Story = {
  render: Summary,
  args: {
    rowHeight: "compact",
    rows: [
      {
        label: "Transaction cost",
        content: "$1.00",
      },
      {
        label: "Transaction expiration",
        content: "13/05/2025 17:42:54",
      },
      {
        label: "Nonce",
        content: "124",
      },
      {
        label: "Tip block author",
        content: <Toggle checked onCheckedChange={() => {}} />,
      },
    ],
  },
}

export const RowHeights: Story = {
  render: (args) => (
    <Flex gap="xxl" align="flex-start">
      {(["tight", "compact", "loose"] as const).map((rowHeight) => (
        <Flex key={rowHeight} direction="column" gap="base" sx={{ flex: 1 }}>
          <Text fs="p4" fw={600}>
            {rowHeight}
          </Text>
          <Summary {...args} rowHeight={rowHeight} />
        </Flex>
      ))}
    </Flex>
  ),
  args: Default.args,
  argTypes: { rowHeight: { control: false } },
}
