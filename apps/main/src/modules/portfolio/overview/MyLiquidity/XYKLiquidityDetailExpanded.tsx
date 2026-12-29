import { Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { bigShift } from "@galacticcouncil/utils"
import Big from "big.js"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { useIsolatedPoolFarms } from "@/api/farms"
import { useDepositAprs } from "@/modules/liquidity/components/Farms/Farms.utils"
import { useXYKFarmMinShares } from "@/modules/liquidity/components/JoinFarms/JoinFarms.utils"
import { LiquidityPositionActions } from "@/modules/portfolio/overview/MyLiquidity/LiquidityPositionActions"
import { LiquidityPositionAction } from "@/modules/portfolio/overview/MyLiquidity/LiquidityPositionMoreActions"
import { LiquidityPositionsTable } from "@/modules/portfolio/overview/MyLiquidity/LiquidityPositionsTable"
import { type LiquidityPositionRow } from "@/modules/portfolio/overview/MyLiquidity/LiquidityPositionsTable.columns"
import { TShareToken } from "@/providers/assetsProvider"
import { AccountOmnipoolPosition } from "@/states/account"

import {
  isXYKPositionDeposit,
  XYKPosition,
  XYKPositionDeposit,
} from "./MyIsolatedPoolsLiquidity.data"
import { XYKSharesPositionActions } from "./XYKSharesPositionActions"

type Props = {
  readonly asset: TShareToken
  readonly positions: ReadonlyArray<XYKPosition>
  readonly onLiquidityAction: (
    action: LiquidityPositionAction.Remove | LiquidityPositionAction.Join,
    position: AccountOmnipoolPosition | XYKPositionDeposit,
    assetId: string,
  ) => void
  readonly onXykSharesAction: (
    action: LiquidityPositionAction.Remove | LiquidityPositionAction.Join,
    position: XYKPosition,
  ) => void
}

export const XYKLiquidityDetailExpanded: FC<Props> = ({
  asset,
  positions,
  onLiquidityAction,
  onXykSharesAction,
}) => {
  const { t } = useTranslation(["wallet", "common"])
  const getDepositAprs = useDepositAprs()
  const { data: activeFarms = [] } = useIsolatedPoolFarms(asset.id)
  const farms = activeFarms.filter((farm) => farm.apr !== "0")
  const minJoinAmount = useXYKFarmMinShares(asset.poolAddress, farms)

  const rows = positions.map((position, index): LiquidityPositionRow => {
    const sharesHuman = bigShift(
      position.shares.toString(),
      -position.meta.decimals,
    )
    const canJoinFarms = Big(position.shares.toString()).gt(minJoinAmount ?? 0)
    const current = {
      value: t("common:currency", {
        value: sharesHuman,
        symbol: t("common:shares"),
      }),
      displayValue: t("common:currency", {
        value: sharesHuman.times(position.price).toString(),
      }),
    }

    if (!isXYKPositionDeposit(position)) {
      return {
        name: (
          <Text fs="p4" fw={500} color={getToken("text.tint.secondary")}>
            {t("common:shares")}
          </Text>
        ),
        current,
        actions: (
          <XYKSharesPositionActions
            farmsToJoin={canJoinFarms ? farms : []}
            onAction={(action) => onXykSharesAction(action, position)}
          />
        ),
      }
    }

    const { aprsByRewardAsset, joinedFarms, farmsToJoin } = getDepositAprs(
      position,
      farms,
    )

    return {
      name: (
        <Text fs="p4" fw={500} color={getToken("text.high")}>
          {t("myLiquidity.position.name", { number: index + 1 })}
        </Text>
      ),
      current,
      farms: {
        rewardAssetIds: joinedFarms.map(({ farm }) =>
          farm.rewardCurrency.toString(),
        ),
        aprs: aprsByRewardAsset.map(({ apr }) => apr),
      },
      actions: (
        <LiquidityPositionActions
          position={position}
          farmsToJoin={canJoinFarms ? farmsToJoin : []}
          onAction={(action) =>
            onLiquidityAction(action, position, position.meta.id)
          }
        />
      ),
    }
  })

  return <LiquidityPositionsTable rows={rows} />
}
