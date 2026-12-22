import { Flex, Stack, Text } from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { Minus, Plus } from "lucide-react"
import { Trans, useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { type AssetDisplay } from "@/modules/money-market/reserves/useReserveDisplay"
import { type CostChange } from "@/modules/strategies/looper/utils/pnlHistory"

// an extra-small AssetLogo's
const SIGN_SIZE = 12

type LooperPnlHistoryTooltipProps = {
  // ms
  time: number
  // each comes with its own time
  changes: CostChange[]
  collateral: Pick<AssetDisplay, "symbol" | "logoId">
}

export const LooperPnlHistoryTooltip: React.FC<
  LooperPnlHistoryTooltipProps
> = ({ time, changes, collateral }) => {
  const { t } = useTranslation(["strategies", "common"])

  const renderDate = (value: number) => (
    <Text fs="p6" lh={1} whiteSpace="nowrap" color={getToken("text.medium")}>
      {t("common:date.daytime", { value: new Date(value) })}
    </Text>
  )

  const renderSign = (kind: CostChange["kind"]) => {
    const Sign = kind === "deposit" ? Plus : Minus
    return (
      <Flex
        size={pxToRem(SIGN_SIZE)}
        align="center"
        justify="center"
        borderRadius="full"
        bg={getToken("text.high")}
        color={getToken("surfaces.themeBasePalette.surfaceHigh")}
      >
        <Sign size={8} strokeWidth={4} />
      </Flex>
    )
  }

  return (
    <Stack gap="base" p="base">
      {changes.length
        ? changes.map((change) => (
            <Stack key={change.time} gap="s">
              {renderDate(change.time)}
              <Flex align="center" gap="s">
                {renderSign(change.kind)}
                <AssetLogo id={collateral.logoId} size="extra-small" />
                <Text fs="p6" fw={500} lh={1} whiteSpace="nowrap">
                  <Trans
                    t={t}
                    i18nKey={`strategies:looper.pnlHistory.${change.kind}`}
                    values={{
                      amount: change.amount,
                      asset: collateral.symbol,
                      usd: change.usd,
                    }}
                  >
                    <Text as="span" fs="p6" color={getToken("text.medium")} />
                  </Trans>
                </Text>
              </Flex>
            </Stack>
          ))
        : renderDate(time)}
    </Stack>
  )
}
