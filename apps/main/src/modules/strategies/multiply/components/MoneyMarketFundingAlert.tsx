import {
  hasAcknowledgement,
  hasBlocker,
} from "@galacticcouncil/money-market/core"
import {
  Alert,
  Flex,
  Stack,
  type StackProps,
  Text,
  Toggle,
} from "@galacticcouncil/ui/components"
import Big from "big.js"
import { useTranslation } from "react-i18next"

import { FindingsList } from "@/modules/money-market/actions/FindingsList"
import { type MoneyMarketFunding } from "@/modules/strategies/multiply/hooks/useMoneyMarketFunding"

const HF_CODES = ["healthFactorBelowOne", "healthFactorRisk"]

type Props = {
  funding: MoneyMarketFunding
  symbol: string
  pt?: StackProps["pt"]
}

/**
 * What withdrawing the money-market part does to the main account: one alert
 * with its health factor, an info until the money market asks for
 * acknowledgement (warning, with the toggle) or blocks (error).
 */
export const MoneyMarketFundingAlert: React.FC<Props> = ({
  funding,
  symbol,
  pt,
}) => {
  const { t } = useTranslation(["strategies", "borrow"])
  const { findings, healthFactor, acknowledged, setAcknowledged } = funding
  const hfFindings = findings.filter((f) => HF_CODES.includes(f.code))
  const others = findings.filter((f) => !HF_CODES.includes(f.code))
  const isBlocked = hasBlocker(hfFindings)
  const needsAck = hasAcknowledgement(hfFindings)

  if (!healthFactor && !hfFindings.length && !others.length) return null

  const description = [
    healthFactor &&
      t("multiply.moneyMarketHealthFactor", {
        amount: funding.fromMoneyMarket,
        symbol,
        current: Number(Big(healthFactor.current).toFixed(2)),
        projected: Number(Big(healthFactor.projected).toFixed(2)),
      }),
    ...hfFindings.map((f) => t(`borrow:finding.${f.code}`)),
  ]
    .filter(Boolean)
    .join(" ")

  return (
    <Stack gap="base" pt={pt}>
      {description && (
        <Alert
          variant={isBlocked ? "error" : needsAck ? "warning" : "info"}
          description={description}
          action={
            !isBlocked &&
            needsAck && (
              <Flex align="center" as="label" gap="base">
                <Toggle
                  size="large"
                  checked={acknowledged}
                  onCheckedChange={setAcknowledged}
                />
                <Text fs="p4" lh={1.3} fw={600}>
                  {t("borrow:acknowledgeRisks")}
                </Text>
              </Flex>
            )
          }
        />
      )}
      {others.length > 0 && <FindingsList findings={others} />}
    </Stack>
  )
}
