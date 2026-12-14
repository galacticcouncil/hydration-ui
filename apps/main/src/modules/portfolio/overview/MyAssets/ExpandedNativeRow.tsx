import {
  CoinsIcon,
  Hourglass,
  Landmark,
  Layers,
  LockOpen,
  Target,
  User,
} from "@galacticcouncil/ui/assets/icons"
import { Amount, Flex } from "@galacticcouncil/ui/components"
import { getIdentityQuery, useAccount } from "@galacticcouncil/web3-connect"
import { useQuery } from "@tanstack/react-query"
import Big from "big.js"
import { FC } from "react"
import { useTranslation } from "react-i18next"

import { useAccountTokenReserves } from "@/api/balances"
import { useUnlockableNativeTokens } from "@/api/locks"
import { AssetDetailUnlock } from "@/modules/portfolio/overview/MyAssets/AssetDetailUnlock"
import { useNativeAssetLocks } from "@/modules/portfolio/overview/MyAssets/ExpandedNativeRow.data"
import { ExpandedRowSeparator } from "@/modules/portfolio/overview/MyAssets/ExpandedRowSeparator"
import { MyAsset } from "@/modules/portfolio/overview/MyAssets/MyAssetsTable.columns"
import { useRpcProvider } from "@/providers/rpcProvider"
import { useAssetPrice } from "@/states/displayAsset"
import { scaleHuman } from "@/utils/formatting"

type Props = {
  readonly asset: MyAsset
}

export const ExpandedNativeRow: FC<Props> = ({ asset }) => {
  const { t } = useTranslation(["wallet", "common"])
  const rpc = useRpcProvider()
  const { account } = useAccount()

  const locks = useNativeAssetLocks()
  const unlockable = useUnlockableNativeTokens()

  const { data: reserves } = useAccountTokenReserves(asset.id)

  const { data: identity } = useQuery({
    ...getIdentityQuery(rpc.papi, account?.address ?? ""),
    enabled: !!account?.address,
  })

  const identityReserves = identity?.deposit ?? 0n
  const assetPrice = useAssetPrice(asset.id).price || "0"

  const { twap = 0n, limit = 0n, otc = 0n, xcm = 0n } = reserves ?? {}
  const xcmAmountHuman = scaleHuman(xcm, asset.decimals)
  const twapAmountHuman = scaleHuman(twap, asset.decimals)
  const limitAmountHuman = scaleHuman(limit, asset.decimals)
  const otcAmountHuman = scaleHuman(otc, asset.decimals)
  const identityAmountHuman = scaleHuman(identityReserves, asset.decimals)

  return (
    <Flex direction="column" gap="xl">
      <Amount
        variant="horizontalLabel"
        label={t("myAssets.expandedNative.lockedInDCA")}
        labelIcon={Landmark}
        value={t("common:number", {
          value: twapAmountHuman,
        })}
        displayValue={t("common:currency", {
          value: Big(twapAmountHuman).times(assetPrice).toString(),
        })}
      />
      {limit > 0n && (
        <>
          <ExpandedRowSeparator />
          <Amount
            variant="horizontalLabel"
            label={t("myAssets.expandedNative.lockedInLimit")}
            labelIcon={Target}
            value={t("common:number", {
              value: limitAmountHuman,
            })}
            displayValue={t("common:currency", {
              value: Big(limitAmountHuman).times(assetPrice).toString(),
            })}
          />
        </>
      )}
      {otc > 0n && (
        <>
          <ExpandedRowSeparator />
          <Amount
            variant="horizontalLabel"
            label={t("myAssets.expandedNative.lockedInOTC")}
            labelIcon={CoinsIcon}
            value={t("common:number", {
              value: otcAmountHuman,
            })}
            displayValue={t("common:currency", {
              value: Big(otcAmountHuman).times(assetPrice).toString(),
            })}
          />
        </>
      )}
      {identityReserves > 0n && (
        <>
          <ExpandedRowSeparator />
          <Amount
            variant="horizontalLabel"
            label={t("myAssets.expandedNative.lockedInIdentity")}
            labelIcon={User}
            value={t("common:number", {
              value: identityAmountHuman,
            })}
            displayValue={t("common:currency", {
              value: Big(identityAmountHuman).times(assetPrice).toString(),
            })}
          />
        </>
      )}
      {xcm > 0n && (
        <>
          <ExpandedRowSeparator />
          <Amount
            variant="horizontalLabel"
            label={t("myAssets.expandedNative.lockedInXCM")}
            labelIcon={Hourglass}
            value={t("common:number", {
              value: xcmAmountHuman,
            })}
            displayValue={t("common:currency", {
              value: Big(xcmAmountHuman).times(assetPrice).toString(),
            })}
          />
        </>
      )}
      <ExpandedRowSeparator />
      <Amount
        variant="horizontalLabel"
        label={t("myAssets.expandedNative.lockedInStaking")}
        labelIcon={Layers}
        value={t("common:number", {
          value: locks.lockedInStaking,
        })}
        displayValue={t("common:currency", {
          value: locks.lockedInStakingDisplay,
        })}
      />
      {new Big(locks.lockedInGigaStaking).gt(0) && (
        <>
          <ExpandedRowSeparator />
          <Amount
            variant="horizontalLabel"
            label={t("myAssets.expandedNative.lockedInGigaStaking")}
            value={t("common:number", {
              value: locks.lockedInGigaStaking,
            })}
            displayValue={t("common:currency", {
              value: locks.lockedInGigaStakingDisplay,
            })}
          />
        </>
      )}
      {Big(locks.lockedInDemocracy).gt(0) && (
        <>
          <ExpandedRowSeparator />
          <Amount
            variant="horizontalLabel"
            label={t("myAssets.expandedNative.lockedInDemocracy")}
            value={t("common:number", {
              value: locks.lockedInDemocracy,
            })}
            displayValue={t("common:currency", {
              value: locks.lockedInDemocracyDisplay,
            })}
          />
        </>
      )}
      {Big(locks.lockedInOpenGov).gt(0) && (
        <>
          <ExpandedRowSeparator />
          <Amount
            variant="horizontalLabel"
            label={t("myAssets.expandedNative.lockedInReferenda")}
            value={t("common:number", {
              value: locks.lockedInOpenGov,
            })}
            displayValue={t("common:currency", {
              value: locks.lockedInOpenGovDisplay,
            })}
          />
        </>
      )}
      <ExpandedRowSeparator />

      <Flex align="center" gap="m">
        <Amount
          css={{ flex: 1 }}
          variant="horizontalLabel"
          color="tint"
          label={t("myAssets.expandedNative.unlockable")}
          labelIcon={LockOpen}
          value={t("common:number", {
            value: unlockable.maxUnlockable,
          })}
          displayValue={unlockable.displayMaxUnlockable}
        />
        <AssetDetailUnlock
          votesToRemove={unlockable.votesToRemove}
          pendingPositions={unlockable.unlockableGigaPendingPositions}
          classIds={unlockable.classIds}
          value={unlockable.maxUnlockable}
        />
      </Flex>

      {new Big(locks.lockedInVesting).gt(0) && (
        <>
          <ExpandedRowSeparator />
          <Amount
            variant="horizontalLabel"
            label={t("myAssets.expandedNative.lockedInVesting")}
            value={t("common:number", {
              value: locks.lockedInVesting,
            })}
            displayValue={t("common:currency", {
              value: locks.lockedInVestingDisplay,
            })}
          />
        </>
      )}
    </Flex>
  )
}
