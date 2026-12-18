import { ChevronDown, LockKeyhole, LockKeyholeOpen } from "lucide-react"
import { ComponentProps, ReactNode } from "react"

import { Button } from "@/components/Button"
import { DropdownMenu, DropdownMenuTrigger } from "@/components/DropdownMenu"
import { Icon } from "@/components/Icon"
import { LogoSkeleton } from "@/components/Logo"
import { Skeleton } from "@/components/Skeleton"
import { Tooltip } from "@/components/Tooltip"
import { pxToRem } from "@/utils"

import {
  SAmount,
  SAmountInput,
  SAssetButton,
  SAssetGroup,
  SBalance,
  SBalanceText,
  SHeader,
  SLabel,
  SLockButton,
  SOverlay,
  SRoot,
  SSubline,
} from "./AssetInput.styled"
import { defaultAssetValueFormatter } from "./AssetInput.utils"
import { PercentageButton } from "./PercentageButton"

export type AssetInputAsset = {
  symbol: string
  icon: ReactNode
  badge?: ReactNode
}

export type AssetInputBalance = {
  label: string
  value: ReactNode
  isLoading?: boolean
  onMax?: (() => void) | null
  onPercentage?: ((percent: number) => void) | null
  withPercentageButton?: boolean
  isMaxDisabled?: boolean
}

export type AssetInputProps = {
  label?: ReactNode
  labelAdornment?: ReactNode
  asset?: AssetInputAsset | null
  onAssetClick?: () => void
  /** A `DropdownMenuContent` the asset button opens, in place of `onAssetClick`. */
  assetMenu?: ReactNode
  selectAssetLabel?: string
  value?: string
  onChange?: (value: string) => void
  displayValue?: ReactNode
  balance?: AssetInputBalance
  assetError?: string
  amountError?: string
  isLoading?: boolean
  isValueLoading?: boolean
  isDisplayValueLoading?: boolean
  isDisabled?: boolean
  isReadOnly?: boolean
  isAmountHidden?: boolean
  isLocked?: boolean
  onLock?: () => void
  lockLabel?: string
  className?: string
}

export const AssetInput = ({
  label,
  labelAdornment,
  asset,
  onAssetClick,
  assetMenu,
  selectAssetLabel,
  value,
  onChange,
  displayValue,
  balance,
  assetError,
  amountError,
  isLoading = false,
  isValueLoading = false,
  isDisplayValueLoading = false,
  isDisabled = false,
  isReadOnly = false,
  isAmountHidden = false,
  isLocked = false,
  onLock,
  lockLabel,
  className,
}: AssetInputProps) => {
  const isValueBusy = isLoading || isValueLoading
  const error = isLoading
    ? undefined
    : isAmountHidden
      ? assetError
      : (amountError ?? assetError)

  const assetButtonProps = {
    asset,
    selectAssetLabel,
    isLoading,
    isError: !!assetError && !isLoading,
    isDisabled,
    fullWidth: isAmountHidden,
  }

  return (
    <SRoot isAmountHidden={isAmountHidden} className={className}>
      {(label || labelAdornment || balance) && (
        <SHeader>
          {label && <SLabel>{label}</SLabel>}
          {labelAdornment}
          {balance && (
            <AssetInputBalanceView
              {...balance}
              isLoading={isLoading || balance.isLoading}
              isDisabled={isDisabled}
            />
          )}
        </SHeader>
      )}

      <SAssetGroup isFullWidth={isAmountHidden}>
        {assetMenu ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <AssetButton {...assetButtonProps} isInteractive />
            </DropdownMenuTrigger>
            {assetMenu}
          </DropdownMenu>
        ) : (
          <AssetButton {...assetButtonProps} onClick={onAssetClick} />
        )}
        {onLock && (
          <Tooltip text={lockLabel} size="small" asChild>
            <SLockButton
              type="button"
              isLocked={isLocked}
              onClick={onLock}
              aria-label={lockLabel}
            >
              <Icon
                component={isLocked ? LockKeyhole : LockKeyholeOpen}
                size="s"
              />
            </SLockButton>
          </Tooltip>
        )}
      </SAssetGroup>

      {!isAmountHidden && (
        <SAmount>
          <SAmountInput
            variant="embedded"
            placeholder="0"
            autoComplete="off"
            inputMode="decimal"
            aria-busy={isValueBusy}
            isError={!!amountError && !isLoading}
            disabled={isDisabled}
            readOnly={isReadOnly || isValueBusy || !onChange}
            value={defaultAssetValueFormatter(value ?? "")}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              if (!e.target.validity.valid) return

              const formattedValue = e.target.value
                .replace(/\s+/g, "")
                .replace(/,/g, ".")
                .replace(/^\./, "0.")

              if (
                formattedValue === "" ||
                /^-?(?:\d+\.?\d*|\.\d+)$/.test(formattedValue)
              ) {
                onChange?.(formattedValue)
              }
            }}
          />
          {isValueBusy && (
            <SOverlay>
              <Skeleton width={pxToRem(64)} height={pxToRem(16)} />
            </SOverlay>
          )}
        </SAmount>
      )}

      <SSubline isError={!!error} isOverlay={isAmountHidden}>
        {error ??
          (!isAmountHidden &&
            (isLoading || isDisplayValueLoading ? (
              <Skeleton width={pxToRem(48)} height={pxToRem(8)} />
            ) : (
              displayValue
            )))}
      </SSubline>
    </SRoot>
  )
}

const AssetInputBalanceView = ({
  label,
  value,
  isLoading,
  onMax,
  onPercentage,
  withPercentageButton = false,
  isMaxDisabled,
  isDisabled,
}: AssetInputBalance & { isDisabled: boolean }) => (
  <SBalance>
    <SBalanceText>
      {label}:{" "}
      {isLoading ? <Skeleton width={pxToRem(64)} height="1em" inline /> : value}
    </SBalanceText>
    {onMax && (
      <Button
        size="micro"
        uppercase
        variant="muted"
        outline
        onClick={onMax}
        disabled={isLoading || isDisabled || isMaxDisabled}
      >
        max
      </Button>
    )}
    {withPercentageButton &&
      onPercentage &&
      !isLoading &&
      !isDisabled &&
      !isMaxDisabled && <PercentageButton onSelect={onPercentage} />}
  </SBalance>
)

export type AssetButtonProps = Omit<
  ComponentProps<"button">,
  "onClick" | "disabled"
> & {
  asset?: AssetInputAsset | null
  onClick?: () => void
  /** Clickable without `onClick`, as a menu trigger. */
  isInteractive?: boolean
  selectAssetLabel?: string
  isLoading?: boolean
  isError?: boolean
  isDisabled?: boolean
  fullWidth?: boolean
  className?: string
}

export const AssetButton = ({
  asset,
  onClick,
  selectAssetLabel = "Select asset",
  isLoading = false,
  isError = false,
  isDisabled = false,
  fullWidth = false,
  isInteractive: isClickable = !!onClick,
  ...props
}: AssetButtonProps) => {
  const isInteractive = isClickable && !isDisabled && !isLoading

  return (
    <SAssetButton
      type="button"
      {...props}
      isLoading={isLoading}
      isEmpty={!asset && !isLoading}
      isError={isError}
      fullWidth={fullWidth}
      disabled={!isInteractive}
      aria-busy={isLoading}
      onClick={onClick}
    >
      {isLoading ? (
        <>
          <LogoSkeleton size="medium" />
          <Skeleton width={pxToRem(48)} height="1em" />
        </>
      ) : asset ? (
        <>
          {asset.icon}
          {asset.symbol}
          {asset.badge}
        </>
      ) : (
        selectAssetLabel
      )}
      {isInteractive && (
        <Icon
          size="s"
          mr="-s"
          ml={fullWidth ? "auto" : undefined}
          component={ChevronDown}
        />
      )}
    </SAssetButton>
  )
}
