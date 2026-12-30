import * as CollapsiblePrimitive from "@radix-ui/react-collapsible"
import React, { isValidElement } from "react"

import { ChevronDown } from "@/assets/icons"
import {
  SActionLabel,
  SActionLabelWhenOpen,
  SCollapsibleContent,
  SCollapsibleTrigger,
} from "@/components/Collapsible/Collapsible.styled"
import { Flex } from "@/components/Flex"
import { Icon } from "@/components/Icon"
import { Text } from "@/components/Text"
import { getToken } from "@/utils"

const CollapsibleRoot = ({
  ...props
}: React.ComponentProps<typeof CollapsiblePrimitive.Root>) => {
  return <CollapsiblePrimitive.Root {...props} />
}

const CollapsibleTrigger = ({
  ...props
}: React.ComponentProps<typeof CollapsiblePrimitive.CollapsibleTrigger>) => {
  return <CollapsiblePrimitive.CollapsibleTrigger {...props} />
}

type CollapsibleContentProps = React.ComponentProps<
  typeof CollapsiblePrimitive.CollapsibleContent
> & {
  animationDurationMs?: number
}

const CollapsibleContent = ({ ...props }: CollapsibleContentProps) => {
  return <SCollapsibleContent {...props} />
}

type CollapsibleTriggerProps = {
  label: string | React.ReactNode
  actionLabel: string
  actionLabelWhenOpen?: string
}

type DefaultCollapsibleTriggerProps =
  React.ButtonHTMLAttributes<HTMLButtonElement> & CollapsibleTriggerProps

const DefaultCollapsibleTrigger: React.FC<DefaultCollapsibleTriggerProps> = ({
  label,
  actionLabel,
  actionLabelWhenOpen,
  ...props
}) => (
  <SCollapsibleTrigger {...props}>
    <Flex justify="space-between" align="center" py="base">
      {isValidElement(label) ? (
        label
      ) : (
        <Text fs="p5" fw={500} color={getToken("text.medium")}>
          {label}
        </Text>
      )}
      <Flex gap="xs" align="center">
        <Text fs="p5" fw={500} color={getToken("text.low")}>
          <SActionLabel>{actionLabel}</SActionLabel>
          <SActionLabelWhenOpen>
            {actionLabelWhenOpen ?? actionLabel}
          </SActionLabelWhenOpen>
        </Text>
        <Icon size="m" color={getToken("text.low")} component={ChevronDown} />
      </Flex>
    </Flex>
  </SCollapsibleTrigger>
)

export type CollapsibleRootProps = React.ComponentProps<
  typeof CollapsiblePrimitive.Root
>

type CollapsibleProps = CollapsibleRootProps &
  (
    | {
        trigger: React.ReactNode
        label?: never
        actionLabel?: never
        actionLabelWhenOpen?: never
      }
    | {
        trigger?: never
        label: string | React.ReactNode
        actionLabel: string
        actionLabelWhenOpen?: string
      }
  )
const Collapsible: React.FC<CollapsibleProps> = (props) => {
  const {
    children,
    label,
    actionLabel,
    actionLabelWhenOpen,
    trigger: triggerEl,
    ...rootProps
  } = props

  const trigger = (() => {
    if (isValidElement(triggerEl)) {
      return triggerEl
    }

    if (label && actionLabel) {
      return (
        <DefaultCollapsibleTrigger
          label={label}
          actionLabel={actionLabel}
          actionLabelWhenOpen={actionLabelWhenOpen}
        />
      )
    }

    return null
  })()

  return (
    <CollapsibleRoot {...rootProps}>
      {trigger && <CollapsibleTrigger asChild>{trigger}</CollapsibleTrigger>}
      <CollapsibleContent>{children}</CollapsibleContent>
    </CollapsibleRoot>
  )
}
export { Collapsible, CollapsibleContent, CollapsibleRoot, CollapsibleTrigger }
