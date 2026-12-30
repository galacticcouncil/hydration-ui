import { METADATA_CDN_URL } from "@galacticcouncil/utils"
import { Provider as TooltipProvider } from "@radix-ui/react-tooltip"
import type { Meta, StoryObj } from "@storybook/react-vite"

import { AssetLogo } from "@/components/AssetLogo"
import { LOGO_SIZES, LogoSize } from "@/components/Logo"
import { Stack } from "@/components/Stack"

import { LogoStack } from "./LogoStack"

type Story = StoryObj<typeof LogoStack>

const ITEMS = [
  { id: "0", label: "HDX", description: "Hydration" },
  { id: "5", label: "DOT", description: "Polkadot" },
  { id: "222", label: "HOLLAR", description: "Hydrated Dollar" },
  { id: "10", label: "USDT", description: "Tether" },
  { id: "22", label: "USDC", description: "USD Coin" },
  { id: "15", label: "vDOT", description: "Voucher DOT" },
]

export default {
  component: LogoStack,
  args: {
    items: ITEMS,
    renderLogo: (id, size) => (
      <AssetLogo
        src={`${METADATA_CDN_URL}/v2/polkadot/2034/assets/${id}/icon.svg`}
        alt={ITEMS.find((item) => item.id === id)?.label}
        size={size}
      />
    ),
  },
  decorators: [
    (Story) => (
      <TooltipProvider>
        <Story />
      </TooltipProvider>
    ),
  ],
} satisfies Meta<typeof LogoStack>

export const Default: Story = {}

export const Sizes: Story = {
  render: (args) => (
    <Stack gap="xl">
      {(Object.keys(LOGO_SIZES) as LogoSize[]).map((size) => (
        <LogoStack key={size} {...args} size={size} />
      ))}
    </Stack>
  ),
  args: { max: 4 },
}

export const Overflow: Story = {
  args: { max: 4 },
}

export const AnchorEnd: Story = {
  render: (args) => (
    <Stack direction="row" justify="end">
      <LogoStack {...args} />
    </Stack>
  ),
  args: { anchor: "end" },
}
