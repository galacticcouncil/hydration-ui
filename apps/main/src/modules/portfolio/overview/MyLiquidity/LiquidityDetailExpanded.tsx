import { SuppliedLiquidityIcon } from "@galacticcouncil/ui/assets/icons"
import { Flex, Icon, Text } from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import Big from "big.js"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { TAssetData } from "@/api/assets"
import { useOmnipoolActiveFarm } from "@/api/farms"
import { useDepositAprs } from "@/modules/liquidity/components/Farms/Farms.utils"
import { useMinOmnipoolFarmJoin } from "@/modules/liquidity/components/JoinFarms/JoinFarms.utils"
import { LiquidityPositionActions } from "@/modules/portfolio/overview/MyLiquidity/LiquidityPositionActions"
import { LiquidityPositionAction } from "@/modules/portfolio/overview/MyLiquidity/LiquidityPositionMoreActions"
import { LiquidityPositionsTable } from "@/modules/portfolio/overview/MyLiquidity/LiquidityPositionsTable"
import { type LiquidityPositionRow } from "@/modules/portfolio/overview/MyLiquidity/LiquidityPositionsTable.columns"
import { AccountOmnipoolPosition } from "@/states/account"
import { useFormatOmnipoolPositionData } from "@/states/liquidity"

import { XYKPositionDeposit } from "./MyIsolatedPoolsLiquidity.data"
import {
  isStableswapPosition,
  OmnipoolLiquidityByAsset,
  StableswapPosition,
} from "./MyLiquidityTable.data"
import { StableswapPositionActions } from "./StableswapPositionActions"

type Props = {
  readonly asset: TAssetData
  readonly positions: OmnipoolLiquidityByAsset["positions"]
  readonly onLiquidityAction: (
    action: LiquidityPositionAction.Remove | LiquidityPositionAction.Join,
    position: AccountOmnipoolPosition | XYKPositionDeposit,
    assetId: string,
  ) => void
  readonly onStableSwapAction: (
    action: LiquidityPositionAction.Remove | LiquidityPositionAction.Add,
    position: StableswapPosition,
  ) => void
}

export const LiquidityDetailExpanded: FC<Props> = ({
  asset,
  positions,
  onLiquidityAction,
  onStableSwapAction,
}) => {
  const { t } = useTranslation(["wallet", "common", "liquidity"])
  const format = useFormatOmnipoolPositionData()
  const getDepositAprs = useDepositAprs()
  const { data: activeFarms = [] } = useOmnipoolActiveFarm(asset.id)
  const farms = activeFarms.filter((farm) => farm.apr !== "0")
  const minJoinAmount = useMinOmnipoolFarmJoin(farms, asset)

  const rows = positions.map((position, index): LiquidityPositionRow => {
    const current = {
      value: format(position.data),
      displayValue: t("common:currency", {
        value: position.data.currentTotalDisplay,
      }),
    }

    if (isStableswapPosition(position)) {
      return {
        name: (
          <Flex align="center" gap="xs">
            <Icon
              component={SuppliedLiquidityIcon}
              size="xs"
              color={getToken("text.tint.secondary")}
            />
            <Text fs="p4" fw={500} color={getToken("text.tint.secondary")}>
              {t("liquidity:stablepoolShares")}
            </Text>
          </Flex>
        ),
        current,
        actions: (
          <StableswapPositionActions
            onAction={(action) => onStableSwapAction(action, position)}
          />
        ),
      }
    }

    const { aprsByRewardAsset, joinedFarms, farmsToJoin } = getDepositAprs(
      position,
      farms,
    )
    const canJoinFarms = Big(position.data.currentTotalValueHuman).gt(
      minJoinAmount ?? 0,
    )

    return {
      name: (
        <Text fs="p4" fw={500} color={getToken("text.high")}>
          {t("myLiquidity.position.name", { number: index + 1 })}
        </Text>
      ),
      initial: {
        value: t("common:currency", {
          value: position.data.initialValueHuman,
          symbol: position.data.meta.symbol,
        }),
        displayValue: t("common:currency", {
          value: position.data.initialDisplay,
        }),
      },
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
          onAction={(action) => onLiquidityAction(action, position, asset.id)}
        />
      ),
    }
  })

  return <LiquidityPositionsTable rows={rows} />
}
