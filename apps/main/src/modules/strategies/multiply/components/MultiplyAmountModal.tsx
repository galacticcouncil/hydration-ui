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
import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { useEffect } from "react"
import { Controller, useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { z } from "zod/v4"

import { AssetLogo } from "@/components/AssetLogo"
import { type AssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { positive, required, validateFieldMaxBalance } from "@/utils/validators"

type MultiplyAmountModalProps = {
  title: string
  cta: string
  // replaces `cta` while the amount is the max
  maxCta?: string
  note?: string
  // replaces `note` while the amount is the max
  maxNote?: string
  // rendered below the input, from the amount being entered
  summary?: (amount: string, isMax: boolean) => React.ReactNode
  // rendered above the input
  intro?: React.ReactNode
  asset: AssetDisplay
  // the input's label; defaults to `cta`
  label?: React.ReactNode
  // sets the amount from outside (what a swap bought) each time it changes
  presetAmount?: string
  // replaces the header and form while given, keeping the form's state
  step?: React.ReactNode
  // human units: what MAX takes and the amount may reach; the balance shown (defaults to max)
  max: string
  balance?: string
  maxLabel: string
  priceUsd: number
  isPending: boolean
  // holds the submit back beyond the amount's own checks
  isBlocked?: boolean
  onAmountChange?: (amount: string) => void
  onSubmit: (amount: string, isMax: boolean) => void
  onClose: () => void
}

// Deposit into and withdraw from an existing position: one amount, capped.
export const MultiplyAmountModal: React.FC<MultiplyAmountModalProps> = ({
  title,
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
  onAmountChange,
  onSubmit,
  onClose,
}) => {
  const { t } = useTranslation("common")
  const { control, handleSubmit, formState, watch, setValue } = useForm<{
    amount: string
  }>({
    defaultValues: { amount: "" },
    resolver: standardSchemaResolver(
      z.object({
        amount: required.pipe(positive).check(validateFieldMaxBalance(max)),
      }),
    ),
    mode: "onChange",
  })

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
          <ModalHeader title={title} />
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
                        isMaxDisabled: !(Number(max) > 0),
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
