import { MoveUpRight } from "@galacticcouncil/ui/assets/icons"
import {
  ExternalLink,
  Flex,
  Icon,
  Stack,
  Text,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { getAssetIdFromAddress, PRIME_ASSET_ID } from "@galacticcouncil/utils"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { AssetLogo } from "@/components/AssetLogo"
import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import { useActivityLink } from "@/modules/strategies/looper/hooks/useActivityLink"
import { type PositionActivityRow } from "@/modules/strategies/looper/hooks/usePositionPnlHistory"
import { type ClosedLooperPositionRow } from "@/modules/strategies/looper/utils/positions"
import { stallKey } from "@/modules/strategies/looper/utils/status"
import { getShownLeverage } from "@/modules/strategies/looper/utils/trade"
import { useAssets } from "@/providers/assetsProvider"

type Token = { symbol: string; decimals: number }

export type LooperActivityDescriptionProps = {
  activity: PositionActivityRow
  row: Pick<ClosedLooperPositionRow, "collateral" | "debt"> & {
    position: Pick<ClosedLooperPositionRow["position"], "address" | "pair">
  }
}

export const LooperActivityDescription: React.FC<
  LooperActivityDescriptionProps
> = ({ activity, row: { position, collateral, debt } }) => {
  const { t } = useTranslation(["strategies", "common"])
  const { getAssetWithFallback } = useAssets()
  const { amount, usd } = activity
  const link = useActivityLink(position.address, activity)

  const formatAmount = (value: bigint, { symbol, decimals }: Token) =>
    t("common:currency", {
      value: Number(formatUnits(value, decimals)),
      symbol,
    })

  const getDetail = () => {
    switch (activity.type) {
      case "Opened":
      case "Added":
      case "Re-opened":
        if (activity.building) return t("looper.action.building")
        return activity.leverage === undefined
          ? null
          : t("looper.activity.leverageBuilt", {
              value: getShownLeverage(
                position.pair,
                Number(formatUnits(activity.leverage, WAD_DECIMALS)),
              ),
            })
      case "Withdrawn":
        if (activity.paid === undefined) return t("looper.action.withdrawing")
        return activity.paid === activity.requested
          ? null
          : t("looper.activity.withdrawal", {
              requested: formatAmount(activity.requested, collateral),
              paid: formatAmount(activity.paid, collateral),
            })
      case "Closed": {
        if (activity.pending) return t("looper.action.closing")
        if (!activity.payout) return null
        const { payout } = activity
        const others = [
          { amount: payout.debt, token: debt },
          ...payout.refunds.map(({ token, amount }) => ({
            amount,
            token: getAssetWithFallback(getAssetIdFromAddress(token)),
          })),
        ].filter(({ amount }) => amount > 0n)
        if (!others.length) return null
        return t("looper.activity.payout", {
          amounts: others
            .map(({ amount, token }) => formatAmount(amount, token))
            .join(" + "),
        })
      }
      case "Paused":
        return t(`looper.stall.${stallKey(activity.reason)}`)
      case "Liquidated":
        return t("looper.activity.liquidation", {
          amount: formatAmount(activity.repaid, debt),
        })
      case "Cancelled":
      case "Resumed":
      case "PrimeClaimed":
        return null
    }
  }

  const isPrimeClaim = activity.type === "PrimeClaimed"
  const token = isPrimeClaim ? getAssetWithFallback(PRIME_ASSET_ID) : collateral
  const detail = getDetail()

  return (
    <Flex align="center" justify={["end", "space-between"]} gap="m">
      <Stack gap="xs">
        {amount !== null && (
          <Flex align="center" justify={["end", "start"]} gap="s" wrap>
            <AssetLogo
              id={isPrimeClaim ? PRIME_ASSET_ID : collateral.logoId}
              size="extra-small"
            />
            <Text fs="p4" fw={500} color={getToken("text.high")}>
              {formatAmount(amount, token)}
            </Text>
            {usd !== null && (
              <Text fs="p4" color={getToken("text.medium")}>
                {t("common:parenthesized", {
                  value: t("common:currency", { value: usd }),
                })}
              </Text>
            )}
          </Flex>
        )}
        {detail && (
          <Text fs="p5" color={getToken("text.medium")}>
            {detail}
          </Text>
        )}
      </Stack>
      <Tooltip text={t("common:openInExplorer")} size="small" asChild>
        <ExternalLink
          href={link}
          underlined={false}
          aria-label={t("common:openInExplorer")}
        >
          <Icon
            component={MoveUpRight}
            size="s"
            color={getToken("text.medium")}
          />
        </ExternalLink>
      </Tooltip>
    </Flex>
  )
}
