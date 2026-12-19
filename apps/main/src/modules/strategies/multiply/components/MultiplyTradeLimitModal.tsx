import {
  Box,
  LoadingButton,
  Modal,
  ModalBody,
  ModalContentDivider,
  ModalFooter,
  ModalHeader,
  Separator,
  Stack,
  Summary,
} from "@galacticcouncil/ui/components"
import { Controller } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { useMultiplyTradeLimitForm } from "@/modules/strategies/multiply/components/MultiplyTradeLimitModal.form"
import { MultiplyTradeLimitRow } from "@/modules/strategies/multiply/components/MultiplyTradeLimitRow"
import { type MultiplyPosition } from "@/modules/strategies/multiply/hooks/useMultiplyPositions"
import { TradeSlippage } from "@/modules/trade/swap/components/SettingsModal/TradeSlippage"
import { LOOPER_SLIPPAGE_OPTIONS, toLooperBps } from "@/states/looperSettings"

type MultiplyTradeLimitModalProps = {
  position: MultiplyPosition
  isPending: boolean
  onSubmit: (slippage: number) => void
  onClose: () => void
}

// Changes the trade limit an open position's next loop steps use.
export const MultiplyTradeLimitModal: React.FC<
  MultiplyTradeLimitModalProps
> = ({ position, isPending, onSubmit, onClose }) => {
  const { t } = useTranslation(["strategies", "common"])
  const { control, handleSubmit, formState, watch } = useMultiplyTradeLimitForm(
    position.slippageBps / 100,
  )
  const slippage = watch("slippage")
  const isUnchanged = toLooperBps(slippage) === position.slippageBps

  return (
    <Modal variant="popup" open onOpenChange={onClose} disableInteractOutside>
      <ModalHeader title={t("multiply.tradeLimit.title")} />
      <form onSubmit={handleSubmit(({ slippage }) => onSubmit(slippage))}>
        <ModalBody sx={{ pb: 0 }}>
          <Stack>
            <Controller
              control={control}
              name="slippage"
              render={({
                field: { value, onChange },
                fieldState: { error },
              }) => (
                <Box pb="base">
                  <TradeSlippage
                    label={t("common:tradeLimit")}
                    slippage={value}
                    options={LOOPER_SLIPPAGE_OPTIONS}
                    onSlippageChange={onChange}
                    description={t("multiply.tradeLimit.description")}
                    error={error?.message}
                  />
                </Box>
              )}
            />
            {formState.isValid && !isUnchanged && (
              <Summary withLeadingSeparator separator={<ModalContentDivider />}>
                <MultiplyTradeLimitRow
                  position={position}
                  slippage={slippage}
                />
              </Summary>
            )}
          </Stack>
        </ModalBody>
        <Separator />
        <ModalFooter>
          <LoadingButton
            type="submit"
            size="large"
            width="100%"
            isLoading={isPending}
            disabled={!formState.isValid || isUnchanged || isPending}
          >
            {t("common:save")}
          </LoadingButton>
        </ModalFooter>
      </form>
    </Modal>
  )
}
