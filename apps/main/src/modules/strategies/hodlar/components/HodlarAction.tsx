import {
  Alert,
  AssetInput,
  Box,
  LoadingButton,
  Paper,
  Separator,
  Stack,
  Summary,
  SummaryRow,
  Text,
  ToggleGroup,
  ToggleGroupItem,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import Big from "big.js"
import { type FC, useState } from "react"
import { Controller, FormProvider } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { isAddressEqual } from "viem"

import { AssetLogo } from "@/components/AssetLogo"
import { AuthorizedAction } from "@/components/AuthorizedAction/AuthorizedAction"
import { HODLAR, STABLES } from "@/modules/strategies/hodlar/config/deployment"
import {
  type HodlarState,
  useHodlarWallet,
} from "@/modules/strategies/hodlar/hooks/useHodlar"
import { useHodlarWrite } from "@/modules/strategies/hodlar/hooks/useHodlarWrite"
import {
  depositLimit,
  minimumShares,
  sharesFor,
  valueOf,
} from "@/modules/strategies/hodlar/utils/quote"
import { TransactionClosedError } from "@/states/transactions"
import { scaleHuman } from "@/utils/formatting"

import { parseAmount, useHodlarActionForm } from "./HodlarAction.form"
import { HodlarLogo } from "./HodlarLogo"

type HodlarActionProps = { vault: HodlarState }

export const HodlarAction: FC<HodlarActionProps> = ({ vault }) => {
  const { t } = useTranslation(["strategies", "common"])
  const [mode, setMode] = useState("deposit")
  const [id, setId] = useState<string>(STABLES[0].id)
  const withdraw = mode === "withdraw"
  const stable = STABLES.find((item) => item.id === id) ?? STABLES[0]
  const asset = withdraw ? HODLAR : stable
  const output = withdraw ? STABLES[2] : HODLAR
  const wallet = useHodlarWallet(asset)
  const write = useHodlarWrite()
  const form = useHodlarActionForm(asset.decimals)
  const { control, handleSubmit, watch, reset, formState } = form
  const amount = watch("amount")
  const raw = parseAmount(amount, asset.decimals)
  const value = raw * 10n ** BigInt(18 - asset.decimals)
  const quote = withdraw
    ? valueOf(raw, vault.active, vault.supply)
    : sharesFor(value, vault.active, vault.supply)
  const balance = wallet.data?.balance ?? 0n
  const isHollar = stable.id === STABLES[2].id
  const limit = withdraw
    ? vault.supply
    : depositLimit(
        vault.available,
        stable.decimals,
        isHollar ? vault.debt : undefined,
      )
  const max = balance < limit ? balance : limit
  const approve = (wallet.data?.allowance ?? 0n) < raw
  const disabledReason = () => {
    if (wallet.isError) return t("hodlar.walletRead")
    if (withdraw) return ""
    if (vault.paused & 1) return t("hodlar.depositsPaused")
    if (
      !isHollar &&
      !vault.stables.some((a) => isAddressEqual(a, stable.address))
    )
      return t("hodlar.unsupported")
    if (isHollar && !vault.debt) return t("hodlar.noDebt")
    if (!limit) return t("hodlar.full")
    return ""
  }
  const reason = disabledReason()
  const inputError = () => {
    if (!raw) return ""
    if ((withdraw ? quote : value) < vault.minimum)
      return t("hodlar.minimum", { value: scaleHuman(vault.minimum, 18) })
    if (raw > limit)
      return t("hodlar.exceeds", {
        value: scaleHuman(limit, asset.decimals),
        symbol: asset.symbol,
      })
    if (wallet.data && raw > balance) return t("common:error.maxBalance")
    return ""
  }
  const error = inputError()
  const ready =
    !!wallet.data &&
    formState.isValid &&
    !!raw &&
    !!quote &&
    !reason &&
    !error &&
    !write.isPending
  const submit = handleSubmit(() => {
    if (!ready) return
    if (approve) write.mutate({ kind: "approve", asset, amount: raw })
    else
      write.mutate(
        withdraw
          ? { kind: "request", amount: raw }
          : { kind: "deposit", asset: stable, amount: raw, quote },
        { onSuccess: () => reset() },
      )
  })
  const clear = () => {
    reset()
    write.reset()
  }
  return (
    <Paper p="xl">
      <FormProvider {...form}>
        <form onSubmit={submit}>
          <Stack gap="l">
            <ToggleGroup
              type="single"
              fullWidth
              value={mode}
              disabled={write.isPending}
              onValueChange={(v) => {
                if (v) {
                  setMode(v)
                  clear()
                }
              }}
            >
              <ToggleGroupItem value="deposit">
                {t("common:deposit")}
              </ToggleGroupItem>
              <ToggleGroupItem value="withdraw">
                {t("common:withdraw")}
              </ToggleGroupItem>
            </ToggleGroup>
            {!withdraw && (
              <ToggleGroup
                type="single"
                fullWidth
                value={id}
                disabled={write.isPending}
                onValueChange={(v) => {
                  if (v) {
                    setId(v)
                    clear()
                  }
                }}
              >
                {STABLES.map((item) => (
                  <ToggleGroupItem key={item.id} value={item.id}>
                    {item.symbol}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
            <Controller
              control={control}
              name="amount"
              render={({ field, fieldState }) => (
                <AssetInput
                  label={
                    withdraw ? t("hodlar.requestAmount") : t("bil.deposit.your")
                  }
                  asset={{
                    symbol: asset.symbol,
                    icon: withdraw ? (
                      <HodlarLogo size={32} />
                    ) : (
                      <AssetLogo id={asset.id} />
                    ),
                  }}
                  value={field.value}
                  onChange={(v) => {
                    field.onChange(v)
                    if (write.isError) write.reset()
                  }}
                  isDisabled={write.isPending}
                  balance={
                    wallet.data
                      ? {
                          label: t("common:balance"),
                          value: t("common:number", {
                            value: scaleHuman(balance, asset.decimals),
                          }),
                          onMax: () =>
                            field.onChange(scaleHuman(max, asset.decimals)),
                          isMaxDisabled: !max,
                        }
                      : undefined
                  }
                  amountError={fieldState.error?.message || error}
                  displayValue={
                    !withdraw && !isHollar ? t("hodlar.origin") : undefined
                  }
                />
              )}
            />
            <Separator />
            <AssetInput
              label={
                withdraw ? t("hodlar.claimAmount") : t("bil.deposit.youReceive")
              }
              asset={{
                symbol: output.symbol,
                icon: withdraw ? (
                  <AssetLogo id={output.id} />
                ) : (
                  <HodlarLogo size={32} />
                ),
              }}
              value={Big(scaleHuman(quote, 18))
                .round(6, Big.roundDown)
                .toFixed()}
              isReadOnly
            />
            <Box>
              <Summary>
                {withdraw ? (
                  <SummaryRow
                    label={t("hodlar.wait")}
                    content={t("hodlar.delay", {
                      hours: Number(vault.delay) / 3600,
                    })}
                  />
                ) : (
                  <>
                    <SummaryRow
                      label={t("hodlar.apr")}
                      content={t("common:percent", {
                        value: Number(vault.apr) / 100,
                      })}
                    />
                    <SummaryRow
                      label={t("hodlar.minimumReceived")}
                      content={t("hodlar.shares", {
                        value: scaleHuman(minimumShares(quote), 18),
                      })}
                    />
                  </>
                )}
              </Summary>
            </Box>
            {withdraw && (
              <Text fs="p5" color={getToken("text.medium")}>
                {t("hodlar.stopInterest")}
              </Text>
            )}
            {reason && <Alert variant="warning" description={reason} />}
            {write.isError &&
              !(write.error instanceof TransactionClosedError) && (
                <Alert
                  variant="warning"
                  description={t("hodlar.writeFailed")}
                />
              )}
            <AuthorizedAction size="large" width="100%">
              <LoadingButton
                type="submit"
                width="100%"
                size="large"
                isLoading={write.isPending}
                disabled={!ready}
                disabledVariant="muted"
              >
                {approve
                  ? t("hodlar.approve", { symbol: asset.symbol })
                  : withdraw
                    ? t("hodlar.request")
                    : t("common:deposit")}
              </LoadingButton>
            </AuthorizedAction>
          </Stack>
        </form>
      </FormProvider>
    </Paper>
  )
}
