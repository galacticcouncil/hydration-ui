import {
  Chip,
  type ChipProps,
  Flex,
  Icon,
  Skeleton,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { getToken, pxToRem } from "@galacticcouncil/ui/utils"
import { Heart } from "lucide-react"
import { useTranslation } from "react-i18next"
import { formatUnits } from "viem"

import { HF_UNBOUNDED } from "@/modules/money-market/health-factor/HealthFactorNumber"
import { useFormattedHealthFactor } from "@/modules/money-market/health-factor/useFormattedHealthFactor"
import { LooperHealthFactor } from "@/modules/strategies/looper/components/Shared/LooperHealthFactor"
import { NetApyBreakdown } from "@/modules/strategies/looper/components/Shared/NetApyBreakdown"
import { WAD_DECIMALS } from "@/modules/strategies/looper/config/constants"
import { type LooperPositionRow } from "@/modules/strategies/looper/utils/positions"
import { getShownLeverage } from "@/modules/strategies/looper/utils/trade"

const healthFactorVariant: Record<
  ReturnType<typeof useFormattedHealthFactor>["healthFactorLevel"],
  ChipProps["variant"]
> = {
  none: "green",
  good: "green",
  warning: "orange",
  danger: "red",
}

type LooperPositionBadgesProps = {
  row: LooperPositionRow
  size?: ChipProps["size"]
}

export const LooperPositionBadges: React.FC<LooperPositionBadgesProps> = ({
  row,
  size = "small",
}) => {
  const { t } = useTranslation(["looper", "strategies", "common"])
  const { netApy, supplyApy, borrowApy, healthFactor, side, shownLeverage } =
    row
  const { healthFactorLevel } = useFormattedHealthFactor(
    Number.isFinite(healthFactor) ? String(healthFactor) : HF_UNBOUNDED,
  )
  const leverage = t("strategies:cards.looper.leverage", {
    value: shownLeverage,
  })
  const target = Number(formatUnits(row.position.targetLeverage, WAD_DECIMALS))

  return (
    <Flex gap="xs" borderRadius="xl" sx={{ overflow: "hidden" }}>
      {row.isApyLoading ? (
        <Chip variant="green" size={size} sx={{ borderRadius: "none" }}>
          <Skeleton width="6em" height="1em" />
        </Chip>
      ) : (
        netApy !== null &&
        supplyApy !== null &&
        borrowApy !== null && (
          <Chip
            variant={netApy < 0 ? "red" : "green"}
            size={size}
            sx={{ borderRadius: "none" }}
          >
            {t("positionPage.netApy", { value: netApy * 100 })}
            <Tooltip
              text={
                <NetApyBreakdown
                  leverage={row.leverage}
                  collateral={row.collateral}
                  debt={row.debt}
                  supplyApy={supplyApy}
                  borrowApy={borrowApy}
                  netApy={netApy}
                />
              }
              side="bottom"
              maxWidth={pxToRem(288)}
              iconColor="currentColor"
            />
          </Chip>
        )
      )}
      <Tooltip
        text={t("common:healthFactor")}
        size="small"
        side="bottom"
        delayDuration={0}
        asChild
      >
        <Chip
          variant={healthFactorVariant[healthFactorLevel]}
          size={size}
          sx={{ borderRadius: "none" }}
        >
          <Icon
            component={Heart}
            size="1em"
            color={getToken("accents.danger.emphasis")}
            sx={{ svg: { fill: "currentColor" } }}
            role="img"
            aria-label={t("common:healthFactor")}
          />
          <LooperHealthFactor value={healthFactor} />
        </Chip>
      </Tooltip>
      <Tooltip
        text={
          row.status !== "closing" &&
          t("positionPage.targetLeverage", {
            value: t("strategies:cards.looper.leverage", {
              value: getShownLeverage(row.pair, target),
            }),
          })
        }
        size="small"
        side="bottom"
        delayDuration={0}
        asChild
      >
        <Chip
          variant={!side ? "blue" : side === "short" ? "red" : "green"}
          size={size}
          sx={{ borderRadius: "none" }}
        >
          {side
            ? t("positions.leverageSide", {
                leverage,
                side: t(`group.${side}`),
              })
            : leverage}
        </Chip>
      </Tooltip>
    </Flex>
  )
}
