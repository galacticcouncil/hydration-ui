import { Flex, Text, Toggle } from "@galacticcouncil/ui/components"
import Big from "big.js"
import { useTranslation } from "react-i18next"

import {
  type AppFinding,
  toInterpolation,
} from "@/modules/money-market/actions/FindingsList"
import { type MoneyMarketFunding } from "@/modules/strategies/multiply/hooks/useMoneyMarketFunding"
import { type FormAlert } from "@/modules/strategies/multiply/utils/alerts"

const HF_CODES = ["healthFactorBelowOne", "healthFactorRisk"]

/**
 * What withdrawing the money-market part does to the main account, most
 * serious first for `pickAlerts`: a blocker, then one alert accepting every
 * acknowledgement (the funding has a single toggle), then the health factor
 * and notices as infos.
 */
export const useMoneyMarketFundingAlerts = (
  funding: MoneyMarketFunding,
  symbol: string,
): FormAlert[] => {
  const { t } = useTranslation(["strategies", "borrow"])
  const { findings, healthFactor, acknowledged, setAcknowledged } = funding
  const describe = (f: AppFinding) =>
    t(`borrow:finding.${f.code}`, toInterpolation(f.params))
  const hfText = healthFactor
    ? t("multiply.moneyMarketHealthFactor", {
        amount: funding.fromMoneyMarket,
        symbol,
        current: Number(Big(healthFactor.current).toFixed(2)),
        projected: Number(Big(healthFactor.projected).toFixed(2)),
      })
    : ""
  // the health factor sentence leads whichever alert is about it
  const withHf = (list: AppFinding[]) => {
    const hf = list.some((f) => HF_CODES.includes(f.code))
    return [hf && hfText, ...list.map(describe)].filter(Boolean).join(" ")
  }

  const blocker = findings.find((f) => f.kind === "blocker")
  const acks = findings.filter((f) => f.kind === "acknowledgement")
  const notices = findings.filter((f) => f.kind === "notice")
  const hfInfo = !!hfText && !acks.some((f) => HF_CODES.includes(f.code))

  const alerts: (FormAlert | false)[] = [
    !!blocker && {
      blocks: true,
      variant: "error",
      description: withHf([blocker]),
    },
    acks.length > 0 && {
      blocks: true,
      variant: "warning",
      description: withHf(acks),
      action: (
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
      ),
    },
    hfInfo && { blocks: false, variant: "info", description: hfText },
    ...notices.map((f) => ({
      blocks: false,
      variant: f.kind === "notice" ? f.tone : "info",
      description: describe(f),
    })),
  ]
  return alerts.filter((a) => a !== false)
}
