import { ArrowDownToLine } from "lucide-react"

import { Close } from "@/assets/icons"
import { AccountAvatar } from "@/components/AccountAvatar"
import { Button } from "@/components/Button"
import { Flex } from "@/components/Flex"
import { Grid } from "@/components/Grid"
import { Input } from "@/components/Input"
import { Tooltip } from "@/components/Tooltip"
import { getToken } from "@/utils"

import { SAccountInput, STruncatedOverlay } from "./AccountInput.styled"

export type AccountInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "onChange"
> & {
  value: string
  onChange: (value: string) => void
  isError?: boolean
  className?: string
  pasteDisabled?: boolean
  clearDisabled?: boolean
  pasteLabel?: string
  clearLabel?: string
  endAdornment?: React.ReactNode
  trailingElement?: React.ReactNode
  variant?: "embedded" | "standalone"
  truncateOnBlur?: boolean
  ref?: React.Ref<HTMLInputElement>
}

export const AccountInput: React.FC<AccountInputProps> = ({
  value,
  onChange,
  className,
  ref,
  pasteDisabled = false,
  clearDisabled = false,
  pasteLabel = "Paste",
  clearLabel = "Clear",
  endAdornment,
  trailingElement,
  variant = "embedded",
  truncateOnBlur = false,
  ...props
}) => {
  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText()
      onChange(text)
    } catch (error) {
      console.warn("Failed to read clipboard:", error)
    }
  }

  const handleClear = () => {
    onChange("")
  }

  const withTooltip = (label: string | undefined, button: React.ReactNode) =>
    label ? (
      <Tooltip
        text={label}
        size="small"
        delayDuration={0}
        side="bottom"
        alignOffset={0}
        asChild
      >
        {button}
      </Tooltip>
    ) : (
      button
    )

  const actions = (
    <>
      {endAdornment}
      {trailingElement ? (
        trailingElement
      ) : (
        <>
          {!value &&
            !pasteDisabled &&
            withTooltip(
              pasteLabel,
              <Button
                icon={ArrowDownToLine}
                variant="ghost"
                aria-label={pasteLabel}
                onClick={handlePaste}
              />,
            )}
          {value &&
            !clearDisabled &&
            withTooltip(
              clearLabel,
              <Button
                icon={Close}
                variant="ghost"
                aria-label={clearLabel}
                onClick={handleClear}
              />,
            )}
        </>
      )}
    </>
  )

  if (variant === "standalone") {
    return (
      <Input
        ref={ref}
        className={className}
        customSize="large"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        leadingElement={<AccountAvatar address={value} size={32} />}
        trailingElement={
          <Flex align="center" gap="s">
            {actions}
          </Flex>
        }
        {...props}
      />
    )
  }

  const showTruncated = truncateOnBlur && !!value

  return (
    <Grid
      columnTemplate="minmax(0, 1fr) auto"
      align="center"
      columnGap={10}
      className={className}
    >
      <Flex align="center" gap="base">
        <AccountAvatar address={value} />
        <SAccountInput
          ref={ref}
          variant="embedded"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          showTruncated={showTruncated}
          trailingElement={
            showTruncated && (
              <STruncatedOverlay
                data-truncated
                aria-hidden="true"
                fw={500}
                color={
                  props.isError
                    ? getToken("tags.soft.red.foreground")
                    : getToken("text.high")
                }
              >
                {value}
              </STruncatedOverlay>
            )
          }
          {...props}
        />
      </Flex>
      <Flex align="center" gap="s">
        {actions}
      </Flex>
    </Grid>
  )
}
