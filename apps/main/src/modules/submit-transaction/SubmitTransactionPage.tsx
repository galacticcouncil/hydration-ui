import {
  Alert,
  Button,
  Flex,
  FormError,
  SectionHeader,
  Stack,
  TextArea,
} from "@galacticcouncil/ui/components"
import { useNow } from "@galacticcouncil/utils"
import {
  useAccount,
  useWeb3Connect,
  Web3ConnectButton,
} from "@galacticcouncil/web3-connect"
import { WalletProviderType } from "@galacticcouncil/web3-connect/src/config/providers"
import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { useQuery } from "@tanstack/react-query"
import { useLocation } from "@tanstack/react-router"
import { Binary } from "polkadot-api"
import { Controller, useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"
import z from "zod"

import { Papi } from "@/api/rpcClient"
import {
  isHodlarEnabled,
  verifyDeployment,
} from "@/modules/strategies/hodlar/hooks/useHodlar"
import { loadPrimeQuote } from "@/modules/strategies/hodlar/utils/prime"
import { type AnyTransaction } from "@/modules/transactions/types"
import { isPapiTransaction } from "@/modules/transactions/utils/polkadot"
import { useRpcProvider } from "@/providers/rpcProvider"
import {
  TransactionClosedError,
  useTransactionsStore,
} from "@/states/transactions"
import { required } from "@/utils/validators"

const validateHex = async (papi: Papi, hex: string) => {
  try {
    const tx = await papi.txFromCallData(Binary.fromHex(hex))

    return !!tx
  } catch (error) {
    return false
  }
}

export const SubmitTransactionPage = () => {
  const { t } = useTranslation("common")
  const hash = useLocation({ select: (location) => location.hash })
  return (
    <Stack width={["auto", "auto", "80%", "50%"]} mx="auto">
      <SectionHeader title={t("submitTransaction.title")} noTopPadding />
      {hash.startsWith("hodlar=") ? (
        <HodlarSubmission key={hash} hash={hash.slice("hodlar=".length)} />
      ) : (
        <SubmitTransactionForm />
      )}
    </Stack>
  )
}

const HodlarSubmission = ({ hash }: { hash: string }) => {
  const { t } = useTranslation("common")
  const rpc = useRpcProvider()
  const now = useNow()
  const { data, isError } = useQuery({
    queryKey: ["hodlar", "prime", rpc.genesisHash, hash],
    enabled: rpc.isReady && isHodlarEnabled(rpc),
    queryFn: () => loadPrimeQuote(rpc.papi, hash),
    retry: 1,
    gcTime: 0,
  })
  if (rpc.isReady && !isHodlarEnabled(rpc))
    return (
      <Alert variant="error" title={t("submitTransaction.hodlar.network")} />
    )
  if (isError || (data && data.deadline * 1000 <= now.getTime()))
    return (
      <Alert
        variant="warning"
        title={t("submitTransaction.hodlar.unavailable")}
      />
    )
  if (!rpc.isReady || !data)
    return <Alert title={t("submitTransaction.hodlar.loading")} />
  return <SubmitTransactionForm order={data} />
}

type PrimeOrder = Awaited<ReturnType<typeof loadPrimeQuote>>

const SubmitTransactionForm = ({ order }: { order?: PrimeOrder }) => {
  const { t } = useTranslation("common")
  const rpc = useRpcProvider()
  const { papi } = rpc
  const { account } = useAccount()
  const wrongAccount =
    order &&
    account &&
    (account.publicKey !== order.signer ||
      account.isMultisig ||
      account.provider === WalletProviderType.ExternalWallet)
  const createTransaction = useTransactionsStore((s) => s.createTransaction)

  const form = useForm<{ tx: string }>({
    mode: "onSubmit",
    defaultValues: {
      tx: order?.call ?? "",
    },
    resolver: standardSchemaResolver(
      z.object({
        tx: required.refine(
          (value) => validateHex(papi, value),
          t("submitTransaction.validation"),
        ),
      }),
    ),
  })

  const onSubmit = async (data: { tx: string }) => {
    if (wrongAccount) return
    const tx = await papi.txFromCallData(Binary.fromHex(data.tx))

    if (!tx) {
      throw new Error("The encoded tx is missing")
    }

    const verifyOrder = async (candidate: AnyTransaction) => {
      if (!order) return
      try {
        if (!isPapiTransaction(candidate))
          throw new Error("Expected a native call")
        const [live, encoded] = await Promise.all([
          loadPrimeQuote(papi, order.hash),
          candidate.getEncodedData(),
          verifyDeployment(rpc),
        ])
        const current = useWeb3Connect.getState().account
        if (
          live.call !== data.tx ||
          Binary.toHex(encoded) !== order.call ||
          order.deadline * 1000 <= Date.now() ||
          current?.publicKey !== order.signer ||
          current.isMultisig ||
          current.provider === WalletProviderType.ExternalWallet
        )
          throw new Error("HODLAR proposal or signer changed")
      } catch {
        throw new Error(t("submitTransaction.hodlar.unavailable"))
      }
    }

    try {
      if (order) await verifyOrder(tx)
      await createTransaction({
        tx,
        beforeSign: order ? verifyOrder : undefined,
        title: order ? t("submitTransaction.hodlar.title") : undefined,
        description: order
          ? t("submitTransaction.hodlar.expiry", {
              deadline: new Date(order.deadline * 1000),
            })
          : undefined,
        toasts: {
          submitted: t("submitTransaction.toasts.submitted"),
          success: t("submitTransaction.toasts.success"),
        },
      })
    } catch (error) {
      if (error instanceof TransactionClosedError) return
      form.setError("tx", {
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  return (
    <Flex direction="column" gap="xl" asChild>
      <form onSubmit={form.handleSubmit(onSubmit)} autoComplete="off">
        {order && (
          <Alert
            title={t("submitTransaction.hodlar.title")}
            description={t("submitTransaction.hodlar.description", {
              output: order.output,
              deadline: new Date(order.deadline * 1000),
            })}
          />
        )}
        <Controller
          name="tx"
          control={form.control}
          render={({
            field: { value, name, onChange },
            fieldState: { error },
          }) => (
            <Flex direction="column" gap="s">
              <TextArea
                readOnly={!!order}
                autoSize={!order}
                rows={order ? 5 : undefined}
                label={t("submitTransaction.form.label")}
                name={name}
                value={value}
                onChange={onChange}
              />
              {error && <FormError>{error.message}</FormError>}
            </Flex>
          )}
        />

        {wrongAccount && (
          <Alert
            variant="warning"
            title={t("submitTransaction.hodlar.signer")}
          />
        )}
        {account ? (
          <Button
            type="submit"
            disabled={!!wrongAccount || form.formState.isSubmitting}
            width="100%"
            size="large"
          >
            {order ? t("submitTransaction.hodlar.review") : t("submit")}
          </Button>
        ) : (
          <Web3ConnectButton size="large" />
        )}

        <Alert
          variant="warning"
          title={t(
            order
              ? "submitTransaction.hodlar.warning"
              : "submitTransaction.warning",
          )}
        />
      </form>
    </Flex>
  )
}
