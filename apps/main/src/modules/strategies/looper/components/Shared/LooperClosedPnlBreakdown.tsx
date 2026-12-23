import { Stack, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { AssetLogo } from "@/components/AssetLogo"
import { PnlBreakdownList } from "@/modules/strategies/looper/components/Shared/PnlBreakdownList"
import { useLooperRewards } from "@/modules/strategies/looper/hooks/useLooperRewards"
import { type ClosedLooperPositionRow } from "@/modules/strategies/looper/utils/positions"

type LooperClosedPnlBreakdownProps = {
  row: ClosedLooperPositionRow
  result: NonNullable<ClosedLooperPositionRow["result"]>
}

export const LooperClosedPnlBreakdown: React.FC<
  LooperClosedPnlBreakdownProps
> = ({ row: { collateral, debt, rewards, total }, result }) => {
  const { t } = useTranslation(["strategies", "common"])
  const { prime } = useLooperRewards()
  const { deposited, paid } = result
  const hasRewards = total.parts.rewards.usd !== 0

  const renderValue = (usd: number, amount: number, symbol: string) => (
    <Stack align="flex-end">
      {t("common:currency", { value: usd })}
      <Text as="span" fs="p7" lh={1} color={getToken("text.medium")}>
        {t("common:currency", { value: amount, symbol })}
      </Text>
    </Stack>
  )
  const paidRow = (
    { symbol, logoId }: typeof collateral,
    { usd, amount }: typeof deposited,
  ) => ({
    key: `paid-${symbol}`,
    icon: <AssetLogo id={logoId} size="extra-small" hideChain collapsed />,
    label: t("looper.closed.paidOut", { symbol }),
    value: renderValue(usd, amount, symbol),
  })

  return (
    <PnlBreakdownList
      rows={[
        {
          key: "deposited",
          icon: (
            <AssetLogo
              id={collateral.logoId}
              size="extra-small"
              hideChain
              collapsed
            />
          ),
          label: t("looper.positions.deposited"),
          value: renderValue(
            -deposited.usd,
            deposited.amount,
            collateral.symbol,
          ),
        },
        paidRow(collateral, paid.collateral),
        ...(paid.debt.amount > 0 ? [paidRow(debt, paid.debt)] : []),
        ...(hasRewards
          ? [
              {
                key: "rewards",
                icon: prime && (
                  <AssetLogo
                    id={prime.id}
                    size="extra-small"
                    hideChain
                    collapsed
                  />
                ),
                label: t("looper.positions.rewards"),
                value:
                  rewards && prime
                    ? renderValue(rewards.usd, rewards.amount, prime.symbol)
                    : t("common:notAvailable"),
              },
            ]
          : []),
      ]}
      totalLabel={t("looper.positions.totalPnl")}
      total={total}
      notes={[
        t("looper.closed.tooltip"),
        ...(hasRewards && prime
          ? [t("looper.positions.rewardsTooltip", { symbol: prime.symbol })]
          : []),
      ]}
    />
  )
}
