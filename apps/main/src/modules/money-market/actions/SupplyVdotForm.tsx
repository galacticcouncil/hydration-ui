import {
  Alert,
  Button,
  LoadingButton,
  Separator,
  Stack,
  Summary,
  SummaryRow,
} from "@galacticcouncil/ui/components"
import { DOT_ASSET_ID, VDOT_ASSET_ID } from "@galacticcouncil/utils"
import { FC } from "react"
import { Controller, FormProvider } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { Address } from "viem"

import { TAssetData, TErc20AToken } from "@/api/assets"
import { useAccountBalances } from "@/api/balances"
import { AssetSelect } from "@/components/AssetSelect/AssetSelect"
import {
  TAssetWithBalance,
  useAssetSelectModalAssets,
} from "@/components/AssetSelectModal/AssetSelectModal.utils"
import { AuthorizedAction } from "@/components/AuthorizedAction/AuthorizedAction"
import { AssetSelectFormField } from "@/form/AssetSelectFormField"
import { FindingsList } from "@/modules/money-market/actions/FindingsList"
import { HealthFactorChange } from "@/modules/money-market/actions/HealthFactorChange"
import {
  SupplyVdotFormValues,
  useSupplyVdot,
} from "@/modules/money-market/actions/SupplyVdotForm.utils"
import { ReserveApyCell } from "@/modules/money-market/table/cells"
import { useAssets } from "@/providers/assetsProvider"

type Props = {
  /** vDOT's reserve address */
  readonly asset: Address
  readonly onSubmitted: () => void
}

const Divider = () => <Separator mx="var(--modal-content-inset)" />

/**
 * Supplies vDOT from the wallet, or mints it from DOT through Bifrost and
 * supplies it, picked in the amount field.
 */
export const SupplyVdotForm: FC<Props> = ({ asset, onSubmitted }) => {
  const { getAsset, getRelatedAToken, isErc20AToken } = useAssets()
  const { getTransferableBalance } = useAccountBalances()

  const dot = getAsset(DOT_ASSET_ID)
  const vdot = getAsset(VDOT_ASSET_ID)
  const relatedAToken = getRelatedAToken(VDOT_ASSET_ID)
  const aToken =
    relatedAToken && isErc20AToken(relatedAToken) ? relatedAToken : undefined

  const selectableAssets = useAssetSelectModalAssets({
    assets: [dot, vdot].filter((asset) => !!asset),
    search: "",
  })

  if (!dot || !vdot || !aToken || selectableAssets.isLoading) {
    return <SupplyVdotFormSkeleton />
  }

  const hasVdot = getTransferableBalance(VDOT_ASSET_ID) > 0n

  return (
    <SupplyVdotFormBody
      reserveAsset={asset}
      initialAsset={hasVdot ? vdot : dot}
      vdot={vdot}
      aToken={aToken}
      selectableAssets={selectableAssets.sortedAssets}
      onSubmitted={onSubmitted}
    />
  )
}

type BodyProps = {
  reserveAsset: Address
  initialAsset: TAssetData
  vdot: TAssetData
  aToken: TErc20AToken
  selectableAssets: TAssetWithBalance[]
  onSubmitted: () => void
}

const SupplyVdotFormBody: FC<BodyProps> = ({ selectableAssets, ...props }) => {
  const { t } = useTranslation(["borrow", "common"])
  const {
    form,
    isMint,
    maxBalance,
    onSubmit,
    summary,
    findings,
    isAssessing,
    currentHealthFactor,
    projectedHealthFactor,
    isHealthFactorLoading,
    isCollateral,
    isQuoteLoading,
    isQuoted,
    suppliedHuman,
    routeFees,
    mintErrorMessage,
    isFeeShortfall,
    canSubmit,
    hasUser,
  } = useSupplyVdot(props)

  const symbol = props.vdot.symbol
  const assetSymbol = form.watch("asset").symbol
  const resetAcknowledged = () => form.setValue("acknowledged", false)

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} autoComplete="off">
        <AssetSelectFormField<SupplyVdotFormValues>
          label={t("common:asset")}
          assetFieldName="asset"
          amountFieldName="amount"
          sortedAssets={selectableAssets}
          assets={[]}
          balance={{ value: maxBalance }}
          onAssetChange={resetAcknowledged}
          onAmountChange={resetAcknowledged}
        />
        <Summary mt="xl" withLeadingSeparator separator={<Divider />}>
          <SummaryRow
            label={t("summary.supplyApy")}
            content={
              summary && <ReserveApyCell reserve={summary} side="supply" />
            }
            loading={!summary}
          />
          <SummaryRow
            label={t("supply.vdot.supplied")}
            loading={isQuoteLoading}
            content={
              isQuoted
                ? t("common:currency", { value: suppliedHuman, symbol })
                : "-"
            }
          />
          {isMint && (
            <SummaryRow
              label={t("supply.vdot.routeFees")}
              loading={isQuoteLoading}
              content={
                routeFees
                  ? t("common:currency", {
                      value: routeFees,
                      symbol: assetSymbol,
                    })
                  : "-"
              }
            />
          )}
          <SummaryRow
            label={t("summary.collateral")}
            content={isCollateral ? t("collateral.yes") : t("collateral.no")}
            loading={isAssessing}
          />
          {hasUser && (
            <SummaryRow
              label={t("summary.healthFactor")}
              content={
                <HealthFactorChange
                  current={currentHealthFactor}
                  projected={projectedHealthFactor}
                />
              }
              loading={isHealthFactorLoading}
            />
          )}
          {(isMint || isFeeShortfall || findings.length > 0) && (
            <Stack gap="base" py="base">
              {isMint && (
                <Alert
                  variant={mintErrorMessage ? "error" : "info"}
                  description={
                    mintErrorMessage ??
                    t("supply.vdot.mintDescription", { symbol })
                  }
                />
              )}
              {isFeeShortfall && (
                <Alert
                  variant="warning"
                  description={t("supply.vdot.feeShortfall", {
                    symbol: assetSymbol,
                  })}
                />
              )}
              {findings.length > 0 && (
                <Controller
                  control={form.control}
                  name="acknowledged"
                  render={({ field }) => (
                    <FindingsList
                      findings={findings}
                      acknowledged={field.value}
                      onAcknowledgedChange={field.onChange}
                    />
                  )}
                />
              )}
            </Stack>
          )}
        </Summary>
        <Divider />
        <Stack gap="base" pt="xl">
          <AuthorizedAction size="large" width="100%">
            <LoadingButton
              type="submit"
              size="large"
              width="100%"
              isLoading={
                (isQuoteLoading && !!form.watch("amount")) ||
                form.formState.isSubmitting
              }
              disabled={!canSubmit}
            >
              {t("supply")}
            </LoadingButton>
          </AuthorizedAction>
        </Stack>
      </form>
    </FormProvider>
  )
}

const SupplyVdotFormSkeleton: FC = () => {
  const { t } = useTranslation(["borrow", "common"])

  return (
    <>
      <AssetSelect
        label={t("common:asset")}
        isDisabled
        isLoading
        assets={[]}
        selectedAsset={undefined}
      />
      <Summary mt="xl" withLeadingSeparator separator={<Divider />}>
        <SummaryRow label={t("summary.supplyApy")} content="" loading />
        <SummaryRow label={t("supply.vdot.supplied")} content="" loading />
        <SummaryRow label={t("summary.healthFactor")} content="" loading />
      </Summary>
      <Divider />
      <Stack gap="base" pt="xl">
        <Button type="button" size="large" width="100%" disabled>
          {t("supply")}
        </Button>
      </Stack>
    </>
  )
}
