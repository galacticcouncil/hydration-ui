import { ArrowRight } from "@galacticcouncil/ui/assets/icons"
import {
  Box,
  Flex,
  Icon,
  LoadingButton,
  Modal,
  ModalBody,
  ModalContentDivider,
  ModalFooter,
  ModalHeader,
  Separator,
  Stack,
  Summary,
  SummaryRow,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { Controller, useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { type MultiplyPosition } from "@/modules/strategies/multiply/hooks/useMultiplyPositions"
import { TradeSlippage } from "@/modules/trade/swap/components/SettingsModal/TradeSlippage"
import {
  LOOPER_SLIPPAGE_OPTIONS,
  looperSlippageSchema,
  toLooperBps,
} from "@/states/looperSettings"

/** `current → new`; render it only while `slippage` differs from the position's. */
export const MultiplyTradeLimitRow: React.FC<{
  position: MultiplyPosition
  // percent
  slippage: number
}> = ({ position, slippage }) => {
  const { t } = useTranslation(["strategies", "common"])

  return (
    <SummaryRow
      label={t("multiply.tradeLimit.new")}
      content={
        <Flex gap="s" align="center">
          <Text fs="p5" fw={500} color={getToken("text.medium")}>
            {t("common:percent", { value: position.slippageBps / 100 })}
          </Text>
          <Icon component={ArrowRight} size="s" />
          <Text fs="p5" fw={500}>
            {t("common:percent", { value: slippage })}
          </Text>
        </Flex>
      }
    />
  )
}

type Props = {
  position: MultiplyPosition
  isPending: boolean
  onSubmit: (slippage: number) => void
  onClose: () => void
}

// Changes the trade limit an open position's next loop steps use.
export const MultiplyTradeLimitModal: React.FC<Props> = ({
  position,
  isPending,
  onSubmit,
  onClose,
}) => {
  const { t } = useTranslation(["strategies", "common"])
  const current = position.slippageBps / 100
  const { control, handleSubmit, formState, watch } = useForm({
    mode: "onChange",
    defaultValues: { slippage: current },
    resolver: standardSchemaResolver(looperSlippageSchema),
  })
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
              // mb cancels the last row's margin; the body pads the bottom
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
