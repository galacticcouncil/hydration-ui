import { isString } from "remeda"

import {
  CircleAlert,
  CircleCheck,
  CircleInfo,
  MoveUpRight,
  QuestionCircleRegular,
  Send,
  SquareQuestion,
  TriangleAlert,
  XIcon,
} from "@/assets/icons"
import { Button } from "@/components/Button"
import { ExternalLink } from "@/components/ExternalLink"
import { Flex } from "@/components/Flex"
import { Icon } from "@/components/Icon"
import { SpinnerIcon } from "@/components/Spinner"
import { Stack } from "@/components/Stack"
import { Text } from "@/components/Text"
import { Tooltip } from "@/components/Tooltip"
import { getToken } from "@/utils"

import {
  SCloseButton,
  SIconVariant,
  SNotification,
  SProgress,
  SProgressContainer,
} from "./Notification.styled"

export const DEFAULT_AUTO_CLOSE_TIME = 3000

export type ToastVariant =
  | "pending"
  | "submitted"
  | "success"
  | "error"
  | "info"
  | "unknown"
  | "warning"

type CustomToastProps = {
  variant: ToastVariant
  content: string
  className?: string
  onClose?: () => void
  autoClose?: boolean
  autoCloseTimeSC?: number
  description?: string | React.ReactNode
  link?: string
  hint?: string
  fullWidth?: boolean
  actions?: React.ReactNode
}

function renderBold(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)

  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i}>{part}</strong> : part,
  )
}

const notificationIcons: Record<ToastVariant, React.ComponentType> = {
  pending: SpinnerIcon,
  success: CircleCheck,
  error: CircleAlert,
  info: CircleInfo,
  submitted: Send,
  warning: TriangleAlert,
  unknown: SquareQuestion,
}

export const Notification = ({
  content,
  className,
  variant,
  autoClose = true,
  autoCloseTimeSC = DEFAULT_AUTO_CLOSE_TIME,
  onClose,
  description,
  link,
  hint,
  fullWidth = false,
  actions,
}: CustomToastProps) => {
  return (
    <SNotification className={className} fullWidth={fullWidth}>
      <Flex gap="base">
        <SIconVariant
          component={notificationIcons[variant]}
          variant={variant}
          size="s"
        />
        <Stack gap="xs">
          <Text fw={500} fs="p5">
            {renderBold(content)}
          </Text>
          {isString(description) ? (
            <Text fs="p6" fw={500} color={getToken("text.medium")}>
              {description}
            </Text>
          ) : (
            description
          )}
        </Stack>
        <Flex ml="auto" mb="auto">
          {hint && (
            <Tooltip text={hint} asChild>
              <Button icon={QuestionCircleRegular} variant="ghost" />
            </Tooltip>
          )}
          {link && (
            <Button icon={MoveUpRight} variant="ghost" asChild>
              <ExternalLink href={link} />
            </Button>
          )}
          {actions}
        </Flex>
      </Flex>
      {autoClose && (
        <SProgressContainer>
          <SProgress
            key={`${variant}-${autoCloseTimeSC}`}
            onAnimationEnd={onClose}
            closeTime={autoCloseTimeSC}
            variant={variant}
          />
        </SProgressContainer>
      )}
      {onClose && (
        <SCloseButton onClick={onClose} aria-label="Close Notification">
          <Icon component={XIcon} size="xs" />
        </SCloseButton>
      )}
    </SNotification>
  )
}
