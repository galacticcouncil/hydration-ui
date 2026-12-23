import {
  Alert,
  AssetInput,
  Box,
  LoadingButton,
  Modal,
  ModalBody,
  ModalContentDivider,
  ModalFooter,
  ModalHeader,
  Separator,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useEffect } from "react"
import { Controller } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { type AssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { useLooperAmountForm } from "@/modules/strategies/looper/components/ManagePosition/LooperAmountModal.form"

type LooperAmountModalProps = {
  title: string
  customTitle?: React.ReactNode
  cta: string
  maxCta?: string
  note?: string
  maxNote?: string
  summary?: (amount: string, isMax: boolean) => React.ReactNode
  intro?: React.ReactNode
  asset: AssetDisplay
  label?: React.ReactNode
  presetAmount?: string
  step?: React.ReactNode
  // human units
  max: string
  balance?: string
  maxLabel: string
  priceUsd: number
  isPending: boolean
  isBlocked?: boolean
  isMaxDisabled?: boolean
  onAmountChange?: (amount: string) => void
  onSubmit: (amount: string, isMax: boolean) => void
  onClose: () => void
}

export const LooperAmountModal: React.FC<LooperAmountModalProps> = ({
  title,
  customTitle,
  cta,
  maxCta,
  note,
  maxNote,
  summary,
  intro,
  asset,
  label = cta,
  presetAmount,
  step,
  max,
  balance = max,
  maxLabel,
  priceUsd,
  isPending,
  isBlocked = false,
  isMaxDisabled = false,
  onAmountChange,
  onSubmit,
  onClose,
}) => {
  const { t } = useTranslation("common")
  const { control, handleSubmit, formState, watch, setValue } =
    useLooperAmountForm(max)

  const amount = watch("amount")
  useEffect(() => {
    if (presetAmount) setValue("amount", presetAmount, { shouldValidate: true })
  }, [presetAmount, setValue])
  useEffect(() => onAmountChange?.(amount), [amount, onAmountChange])
  const isMax = amount === max
  const showMaxNote = isMax && !!maxNote

  return (
    <Modal variant="popup" open onOpenChange={onClose} disableInteractOutside>
      {step ?? (
        <>
          <ModalHeader title={title} customTitle={customTitle} />
          <form
            onSubmit={handleSubmit(({ amount }) =>
              onSubmit(amount, amount === max),
            )}
          >
            <ModalBody>
              {intro && <Box pb="m">{intro}</Box>}
              <Box pb="l">
                <Controller
                  control={control}
                  name="amount"
                  render={({ field, fieldState }) => (
                    <AssetInput
                      label={label}
                      asset={{
                        symbol: asset.symbol,
                        icon: <AssetLogo id={asset.logoId} />,
                      }}
                      value={field.value}
                      onChange={field.onChange}
                      displayValue={t("currency", {
                        value: Number(field.value || 0) * priceUsd,
                      })}
                      balance={{
                        label: maxLabel,
                        value: t("number", { value: balance }),
                        onMax: () => field.onChange(max),
                        isMaxDisabled: isMaxDisabled || !(Number(max) > 0),
                      }}
                      amountError={fieldState.error?.message}
                    />
                  )}
                />
              </Box>
              {summary?.(amount, isMax)}
              {showMaxNote ? (
                <Box pt="l">
                  <Alert variant="info" description={maxNote} />
                </Box>
              ) : (
                note && (
                  <>
                    <ModalContentDivider />
                    <Text fs="p5" color={getToken("text.medium")} pt="l">
                      {note}
                    </Text>
                  </>
                )
              )}
            </ModalBody>
            <Separator />
            <ModalFooter>
              <LoadingButton
                type="submit"
                size="large"
                width="100%"
                isLoading={isPending}
                disabled={!formState.isValid || isBlocked || isPending}
              >
                {isMax && maxCta ? maxCta : cta}
              </LoadingButton>
            </ModalFooter>
          </form>
        </>
      )}
    </Modal>
  )
}
