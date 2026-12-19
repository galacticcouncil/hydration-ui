import { Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import type { DepositsResponse } from "@/modules/onramp/bank/config/schemas"
import { formatUsdcBaseUnits } from "@/modules/onramp/bank/utils/onramp"

type BankDepositProgressProps = {
  entry:
    | DepositsResponse["deposits"][number]
    | DepositsResponse["unattributed"][number]
}

const amount = (value: string) => formatUsdcBaseUnits(value) ?? "-"

/**
 * The exact progress of an entry (rule 8) and, for EURC, the transfers that
 * sent it on with their fee (API doc 5.6). Each transfer is shown whole, never
 * added up across entries. An unknown asset shows nothing.
 */
export const BankDepositProgress: FC<BankDepositProgressProps> = ({
  entry: { asset, status, progress, flushes = [] },
}) => {
  const { t } = useTranslation(["onramp"])
  if (asset === "unknown") return null

  return (
    <>
      <Text fs="p5" color={getToken("text.medium")}>
        {t(
          asset === "eurc"
            ? "bank.history.progressEurc"
            : "bank.history.progress",
          {
            deposited: amount(progress.deposited),
            arrived: amount(progress.arrived),
            waiting: amount(progress.waiting),
            credited: amount(progress.credited),
          },
        )}
      </Text>
      {asset === "eurc" &&
        flushes.map((flush, index) => (
          <Text key={index} fs="p5" color={getToken("text.medium")} data-flush>
            {t(
              status === "credited"
                ? "bank.history.flush.received"
                : "bank.history.flush.sent",
              {
                amount: amount(flush.amount),
                fee: amount(flush.fee),
                payout: amount(flush.payout),
              },
            )}
            {flush.shared && ` ${t("bank.history.flush.shared")}`}
          </Text>
        ))}
    </>
  )
}
