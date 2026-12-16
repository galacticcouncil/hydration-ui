import {
  Flex,
  Modal,
  ModalBody,
  ModalContentDivider,
  ModalHeader,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import Big from "big.js"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { useResolveAssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { RewardsModalAccrued } from "@/modules/money-market/rewards/RewardsModalAccrued"
import { RewardsModalRow } from "@/modules/money-market/rewards/RewardsModalRow"
import { type useMultiplyRewards } from "@/modules/strategies/multiply/hooks/useMultiplyRewards"
import { scaleHuman } from "@/utils/formatting"

export type EarningPosition = ReturnType<
  typeof useMultiplyRewards
>["earning"][number]

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  positions: EarningPosition[]
  prime: { symbol: string; decimals: number }
  priceUsd: string | undefined
}

/** What each position earns a day, laid out as the money market's rewards window. */
export const MultiplyRewardsEarningModal: FC<Props> = ({
  open,
  onOpenChange,
  positions,
  prime,
  priceUsd,
}) => {
  const { t } = useTranslation(["strategies", "common", "borrow"])
  const display = useResolveAssetDisplay()

  const human = (raw: bigint) => scaleHuman(raw, prime.decimals)
  const usd = (raw: bigint) =>
    priceUsd ? Big(human(raw)).times(priceUsd).toFixed() : "0"
  const daily = positions.reduce(
    (sum, p) => sum + (p.prime?.accruingToday ?? 0n),
    0n,
  )

  return (
    <Modal open={open} onOpenChange={onOpenChange} variant="popup">
      <ModalHeader title={t("multiply.rewards.earning.modalTitle")} />
      <ModalBody scrollable={false}>
        <Stack separated separator={<ModalContentDivider />} gap="l">
          <Flex justify="space-between" gap="m">
            <Text fs="p6" fw={500} color={getToken("text.low")}>
              {t("multiply.rewards.earning.position")}
            </Text>
            <Text fs="p6" fw={500} color={getToken("text.low")}>
              {t("multiply.rewards.earning.perDayHead")}
            </Text>
          </Flex>
          {positions.map(
            ({
              id,
              address,
              collateralAssetId,
              debtAssetId,
              prime: earned,
            }) => {
              const collateral = display(collateralAssetId)
              const debt = display(debtAssetId)
              const accruing = earned?.accruingToday ?? 0n
              return (
                <Stack key={address} gap="s">
                  <RewardsModalRow
                    assetId={[collateral.logoId, debt.logoId]}
                    label={`${collateral.symbol}/${debt.symbol} #${id}`}
                    symbol={prime.symbol}
                    amount={human(accruing)}
                    amountUsd={usd(accruing)}
                  />
                  <RewardsModalAccrued
                    symbol={prime.symbol}
                    stages={(earned?.pendingAfterEpoch ?? []).map(
                      ({ stage, amount, claimableAt }) => ({
                        stage,
                        amount: human(amount),
                        claimableAt:
                          claimableAt === undefined
                            ? undefined
                            : new Date(claimableAt),
                      }),
                    )}
                  />
                </Stack>
              )
            },
          )}
          <Flex justify="space-between" align="center" gap="m">
            <Text fs="p3" color={getToken("text.medium")}>
              {t("multiply.rewards.earning.totalPerDay")}
            </Text>
            <Text fs="p3" fw={600}>
              {t("common:currency", {
                value: usd(daily),
                maximumFractionDigits: 2,
              })}
            </Text>
          </Flex>
          <Text fs="p6" color={getToken("text.medium")}>
            {t("multiply.rewards.nothingClaimable")}
          </Text>
        </Stack>
      </ModalBody>
    </Modal>
  )
}
