import {
  CoinsIcon,
  Hourglass,
  Landmark,
  Target,
} from "@galacticcouncil/ui/assets/icons"
import { Amount } from "@galacticcouncil/ui/components"
import Big from "big.js"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { useAccountTokenReserves } from "@/api/balances"
import { SAssetDetailMobileSeparator } from "@/modules/portfolio/overview/MyAssets/AssetDetailNativeMobileModal.styled"
import { MyAsset } from "@/modules/portfolio/overview/MyAssets/MyAssetsTable.columns"
import { useAssetPrice } from "@/states/displayAsset"
import { scaleHuman } from "@/utils/formatting"

type Props = {
  readonly asset: MyAsset
}

export const AssetDetailMobileModalBalances: FC<Props> = ({ asset }) => {
  const { t } = useTranslation(["wallet", "common"])

  const { data: reserves } = useAccountTokenReserves(asset.id)
  const { twap = 0n, limit = 0n, otc = 0n, xcm = 0n } = reserves ?? {}
  const twapAmountHuman = scaleHuman(twap, asset.decimals)
  const limitAmountHuman = scaleHuman(limit, asset.decimals)
  const otcAmountHuman = scaleHuman(otc, asset.decimals)
  const xcmAmountHuman = scaleHuman(xcm, asset.decimals)

  const { price: assetPrice, isValid } = useAssetPrice(asset.id)

  return (
    <>
      <Amount
        variant="horizontalLabel"
        label={t("myAssets.expandedNative.transferrable")}
        value={t("common:number", {
          value: asset.transferable,
        })}
        displayValue={
          isValid
            ? t("common:currency", {
                value: asset.transferableDisplay,
              })
            : "-"
        }
      />
      <SAssetDetailMobileSeparator />
      <Amount
        variant="horizontalLabel"
        label={t("myAssets.expandedNative.lockedInDCA")}
        labelIcon={Landmark}
        value={t("common:number", {
          value: twapAmountHuman,
        })}
        displayValue={
          isValid
            ? t("common:currency", {
                value: Big(twapAmountHuman).times(assetPrice).toString(),
              })
            : "-"
        }
      />
      {limit > 0n && (
        <>
          <SAssetDetailMobileSeparator />
          <Amount
            variant="horizontalLabel"
            label={t("myAssets.expandedNative.lockedInLimit")}
            labelIcon={Target}
            value={t("common:number", {
              value: limitAmountHuman,
            })}
            displayValue={
              isValid
                ? t("common:currency", {
                    value: Big(limitAmountHuman).times(assetPrice).toString(),
                  })
                : "-"
            }
          />
        </>
      )}
      {otc > 0n && (
        <>
          <SAssetDetailMobileSeparator />
          <Amount
            variant="horizontalLabel"
            label={t("myAssets.expandedNative.lockedInOTC")}
            labelIcon={CoinsIcon}
            value={t("common:number", {
              value: otcAmountHuman,
            })}
            displayValue={
              isValid
                ? t("common:currency", {
                    value: Big(otcAmountHuman).times(assetPrice).toString(),
                  })
                : "-"
            }
          />
        </>
      )}
      {xcm > 0n && (
        <>
          <SAssetDetailMobileSeparator />
          <Amount
            variant="horizontalLabel"
            label={t("myAssets.expandedNative.lockedInXCM")}
            description={t("myAssets.expandedNative.lockedInXCM.description")}
            labelIcon={Hourglass}
            value={t("common:number", {
              value: xcmAmountHuman,
            })}
            displayValue={
              isValid
                ? t("common:currency", {
                    value: Big(xcmAmountHuman).times(assetPrice).toString(),
                  })
                : "-"
            }
          />
        </>
      )}
    </>
  )
}
