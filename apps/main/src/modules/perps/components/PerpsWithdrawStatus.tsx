import {
  Alert,
  Button,
  ExternalLink,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import {
  getHypercoreDepositLink,
  hypercoreDepositStatusQuery,
  resolveHypercoreDeposit,
} from "@/api/hypercoreDeposit"
import { LINKS } from "@/config/navigation"
import { USDC_FORMAT } from "@/modules/perps/components/PerpsWithdraw.utils"
import { PerpsWithdrawal } from "@/modules/perps/store/usePerpsWithdrawStore"

const POLL_MS = 5_000
const FINAL_STATUSES = ["SUCCESS", "REFUNDED", "FAILED"]

/** The cross-chain page, set up for the second leg: Ethereum USDC → Hydration. */
const TO_HYDRATION = {
  srcChain: "ethereum",
  srcAsset: "usdc",
  destChain: "hydration",
  destAsset: "usdc_wh",
}

type PerpsWithdrawStatusProps = {
  readonly withdrawal: PerpsWithdrawal
  readonly onDone: () => void
}

/** Follows the 1Click leg until the USDC is on Ethereum, then hands over to the bridge. */
export const PerpsWithdrawStatus: FC<PerpsWithdrawStatusProps> = ({
  withdrawal: { depositAddress, amount, amountOut, sentAt, isConfirmed },
  onDone,
}) => {
  const { t } = useTranslation(["perps", "common"])
  const { data: status = null, dataUpdatedAt } = useQuery({
    ...hypercoreDepositStatusQuery(depositAddress),
    refetchInterval: (query) =>
      FINAL_STATUSES.includes(query.state.data ?? "") ? false : POLL_MS,
  })

  // A send whose answer was lost may never have landed: past the quote's
  // deadline, 1Click not knowing the address means it got nothing.
  const isUnseen =
    resolveHypercoreDeposit(status, (dataUpdatedAt - sentAt) / 60_000) ===
    "error"

  // Once 1Click has the deposit, the send landed whatever became of the answer.
  const isUnconfirmed =
    !isConfirmed && (status === null || status === "PENDING_DEPOSIT")

  const sent = { value: amount, ...USDC_FORMAT }
  const received = { value: amountOut, ...USDC_FORMAT }

  const renderStatus = () => {
    switch (status) {
      case "SUCCESS":
        return (
          <Alert
            variant="success"
            title={t("withdraw.status.success", received)}
            description={t("withdraw.status.success.description")}
          />
        )
      case "REFUNDED":
        return <Alert variant="warning" title={t("withdraw.status.refunded")} />
      case "FAILED":
        return <Alert variant="error" title={t("withdraw.status.failed")} />
      default:
        if (isUnseen) {
          return <Alert variant="warning" title={t("withdraw.status.unseen")} />
        }

        return (
          <Text fs="p5" color={getToken("text.medium")}>
            {t(
              isUnconfirmed
                ? "withdraw.status.unconfirmed"
                : "withdraw.status.pending",
              sent,
            )}
          </Text>
        )
    }
  }

  return (
    <Stack gap="m">
      {renderStatus()}

      <ExternalLink href={getHypercoreDepositLink(depositAddress)}>
        {t("withdraw.status.track")}
      </ExternalLink>

      {status === "SUCCESS" && (
        <Button asChild size="large">
          <Link to={LINKS.crossChain} search={TO_HYDRATION}>
            {t("withdraw.continue")}
          </Link>
        </Button>
      )}

      <Button variant="muted" onClick={onDone}>
        {t("withdraw.again")}
      </Button>
    </Stack>
  )
}
