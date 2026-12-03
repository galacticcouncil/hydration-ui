import { Minus } from "@galacticcouncil/ui/assets/icons"
import {
  AssetLabel,
  Flex,
  Icon,
  Text,
  Tooltip,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useTranslation } from "react-i18next"

import { XcAssetLogo } from "@/modules/trade/swap/sections/XcSwap/components/ChainAssetSelect/XcLogo"
import { XcAsset } from "@/modules/trade/swap/sections/XcSwap/types"

import { SAssetListItem } from "./AssetListItem.styled"

export type AssetListItemProps = {
  asset: XcAsset
  isSelected: boolean
  onClick: () => void
}

export const AssetListItem: React.FC<AssetListItemProps> = ({
  asset,
  isSelected,
  onClick,
}) => {
  const { t } = useTranslation(["common", "trade"])
  const hasBalance = Number(asset.balance) > 0

  const item = (
    <SAssetListItem
      isSelected={isSelected}
      onClick={asset.isUnavailable ? undefined : onClick}
      as="button"
      aria-disabled={asset.isUnavailable}
      sx={asset.isUnavailable ? { opacity: 0.5, cursor: "not-allowed" } : {}}
    >
      <Flex align="start" gap="base">
        <XcAssetLogo asset={asset} />
        <Text truncate as="div">
          <AssetLabel symbol={asset.symbol} name={asset.name} />
        </Text>
      </Flex>
      <Text
        fs="p4"
        fw={500}
        as="div"
        color={hasBalance ? getToken("text.high") : getToken("text.low")}
      >
        {hasBalance ? (
          <Flex direction="column" align="flex-end">
            <Text fs="p5" lh={1} fw={600}>
              {t("number", {
                value: asset.balance,
              })}
            </Text>
            {asset.balanceUsd && (
              <Text fs="p6" color={getToken("text.low")}>
                {t("currency", {
                  value: asset.balanceUsd,
                })}
              </Text>
            )}
          </Flex>
        ) : (
          <Icon
            as="span"
            display="inline-flex"
            color={getToken("text.low")}
            component={Minus}
            size="m"
          />
        )}
      </Text>
    </SAssetListItem>
  )

  return asset.isUnavailable ? (
    <Tooltip
      text={t("trade:xc.swap.asset.unavailable", { symbol: asset.symbol })}
      asChild
    >
      {item}
    </Tooltip>
  ) : (
    item
  )
}
