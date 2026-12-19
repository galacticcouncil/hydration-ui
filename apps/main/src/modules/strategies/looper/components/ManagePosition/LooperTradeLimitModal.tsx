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

import { useLooperTradeLimitForm } from "@/modules/strategies/looper/components/ManagePosition/LooperTradeLimitModal.form"
import { LooperTradeLimitRow } from "@/modules/strategies/looper/components/ManagePosition/LooperTradeLimitRow"
import { type LooperPosition } from "@/modules/strategies/looper/hooks/useLooperPositions"
import { TradeSlippage } from "@/modules/trade/swap/components/SettingsModal/TradeSlippage"
import { LOOPER_SLIPPAGE_OPTIONS, toLooperBps } from "@/states/looperSettings"

type LooperTradeLimitModalProps = {
  position: LooperPosition
  isPending: boolean
  onSubmit: (slippage: number) => void
  onClose: () => void
}

export const LooperTradeLimitModal: React.FC<LooperTradeLimitModalProps> = ({
  position,
  isPending,
  onSubmit,
  onClose,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const { control, handleSubmit, formState, watch } = useLooperTradeLimitForm(
    position.slippageBps / 100,
  )
  const slippage = watch("slippage")
  const isUnchanged = toLooperBps(slippage) === position.slippageBps

  return (
    <Modal variant="popup" open onOpenChange={onClose} disableInteractOutside>
      <ModalHeader title={t("looper.tradeLimit.title")} />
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
                    description={t("looper.tradeLimit.description")}
                    error={error?.message}
                  />
                </Box>
              )}
            />
            {formState.isValid && !isUnchanged && (
              <Summary withLeadingSeparator separator={<ModalContentDivider />}>
                <LooperTradeLimitRow position={position} slippage={slippage} />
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
