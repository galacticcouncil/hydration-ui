import { ChevronDown } from "@galacticcouncil/ui/assets/icons"
import {
  Button,
  ButtonProps,
  Flex,
  Icon,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC } from "react"

type Props = Omit<ButtonProps, "children"> & {
  label: string
  value: string
}

/** A muted "Label  value ⌄" button that opens one of the ticket's settings. */
export const PerpsOrderTicketPill: FC<Props> = ({ label, value, ...props }) => (
  <Button
    variant="muted"
    size="small"
    flex={1}
    sx={{ justifyContent: "space-between" }}
    {...props}
  >
    <Text as="span" fs="p6" color={getToken("text.medium")}>
      {label}
    </Text>
    <Flex as="span" align="center" gap="xs">
      <Text as="span" fs="p6" fw={600}>
        {value}
      </Text>
      <Icon component={ChevronDown} size="xs" />
    </Flex>
  </Button>
)
