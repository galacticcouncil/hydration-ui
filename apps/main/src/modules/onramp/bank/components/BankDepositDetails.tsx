import {
  Alert,
  Button,
  ModalBody,
  ModalFooter,
  Skeleton,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { BankDepositProgress } from "@/modules/onramp/bank/components/BankDepositProgress"
import { BankStatusPill } from "@/modules/onramp/bank/components/BankStatusPill"
import { BankStepShell } from "@/modules/onramp/bank/components/BankStepShell"
import { BankTimeline } from "@/modules/onramp/bank/components/BankTimeline"
import { BankTransferSummary } from "@/modules/onramp/bank/components/BankTransferSummary"
import type { DepositsResponse } from "@/modules/onramp/bank/config/schemas"
import { useHbrDeposits } from "@/modules/onramp/bank/hooks/useHbr"
import { classifyBankError } from "@/modules/onramp/bank/utils/onboarding"
import {
  DEPOSIT_TIMELINE,
  formatUsdcBaseUnits,
  getAssetAmountKey,
  getDepositAmountLine,
  getDepositDetailKey,
  getDepositReceived,
  getDepositStage,
  getDepositTone,
  getDepositWaitKey,
} from "@/modules/onramp/bank/utils/onramp"

type BankDepositDetailsProps = {
  h160: string
  id: string
  onBack: () => void
}

const STAGE_NAMES = DEPOSIT_TIMELINE.map((stage) => stage.name)
const CREDITED_LABELS = {
  usdc: "bank.deposit.summary.credited",
  eurc: "bank.deposit.summary.creditedEurc",
  unknown: "bank.deposit.summary.creditedUnknown",
} as const

/**
 * One deposit (Figma D08-D13, opened in place of the list): the bank transfer,
 * then the P04 timeline lit only as far as the server's status reaches, with
 * the server's label as the current stage. An off-timeline status (Checking,
 * Needs attention, Returned, a later one) shows its label and detail alone.
 * Read from the same polled list as the history; nothing is kept.
 */
export const BankDepositDetails: FC<BankDepositDetailsProps> = ({
  h160,
  id,
  onBack,
}) => {
  const { t } = useTranslation(["onramp"])
  const deposits = useHbrDeposits(h160)
  const entry = deposits.data?.deposits.find((d) => d.id === id)
  const assetAmount = (
    { asset }: DepositsResponse["deposits"][number],
    value: string,
  ) =>
    t(`bank.history.${getAssetAmountKey(asset)}`, {
      amount: formatUsdcBaseUnits(value) ?? "-",
    })

  const body = () => {
    if (!entry) {
      if (deposits.isError)
        return (
          <Alert
            variant="warning"
            description={t(`bank.error.${classifyBankError(deposits.error)}`)}
          />
        )
      if (!deposits.data) return <Skeleton height={160} />
      return <Alert variant="info" description={t("bank.deposit.notListed")} />
    }
    const amountLine = getDepositAmountLine(entry)
    const stage = getDepositStage(entry.status)
    const detailKey = getDepositDetailKey(entry.detail, entry.asset)
    const waitKey = getDepositWaitKey(entry)
    const detail = waitKey
      ? t(`bank.history.${waitKey}`)
      : detailKey
        ? t(`bank.history.detail.${detailKey}`)
        : null
    const received = getDepositReceived(entry)

    return (
      <Stack gap="l">
        <BankTransferSummary
          source={{
            label: t("bank.deposit.summary.bankTransfer"),
            value: amountLine
              ? t("bank.history.amountUsd", { amount: amountLine.amount })
              : assetAmount(entry, entry.progress.arrived),
            detail: entry.receivedAt
              ? t("bank.history.receivedAt", {
                  value: new Date(entry.receivedAt),
                })
              : t("bank.history.datePending"),
          }}
          destination={{
            label: t(
              received
                ? "bank.deposit.summary.receivedEurc"
                : CREDITED_LABELS[entry.asset],
            ),
            value: received?.shared
              ? t("bank.history.amountPartOfEurc", {
                  amount: formatUsdcBaseUnits(received.payout) ?? "-",
                })
              : assetAmount(entry, received?.payout ?? entry.progress.credited),
            detail: `${h160.slice(0, 6)}…${h160.slice(-4)}`,
          }}
        />
        {stage.lit > 0 ? (
          <BankTimeline
            stages={STAGE_NAMES}
            lit={stage.lit}
            complete={stage.complete}
            current={{ label: entry.label, detail }}
          />
        ) : (
          <Stack gap="s" align="start" data-off-timeline={entry.status}>
            <BankStatusPill
              label={entry.label}
              tone={getDepositTone(entry.status)}
            />
            {detail && (
              <Text fs="p5" color={getToken("text.medium")}>
                {detail}
              </Text>
            )}
          </Stack>
        )}
        <BankDepositProgress entry={entry} />
      </Stack>
    )
  }

  return (
    <BankStepShell
      title={t("bank.deposit.transferTitle")}
      step="transfer"
      onBack={onBack}
    >
      <ModalBody>{body()}</ModalBody>
      <ModalFooter>
        <Button size="large" width="100%" onClick={onBack}>
          {t("bank.deposit.viewDeposits")}
        </Button>
      </ModalFooter>
    </BankStepShell>
  )
}
