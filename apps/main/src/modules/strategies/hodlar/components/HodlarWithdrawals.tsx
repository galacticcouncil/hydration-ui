import {
  Alert,
  Button,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  Flex,
  LoadingButton,
  Stack,
  Text,
} from "@galacticcouncil/ui/components"
import { getToken } from "@galacticcouncil/ui/utils"
import { useEvmAddress } from "@galacticcouncil/web3-connect"
import { queryOptions, useQuery } from "@tanstack/react-query"
import { type FC, useState } from "react"
import { useTranslation } from "react-i18next"
import { getContract, isAddress, isAddressEqual } from "viem"

import {
  HODLAR_ABI,
  HODLAR_VAULT,
} from "@/modules/strategies/hodlar/config/deployment"
import {
  HODLAR_KEY,
  type HodlarState,
  isHodlarEnabled,
} from "@/modules/strategies/hodlar/hooks/useHodlar"
import { useHodlarWrite } from "@/modules/strategies/hodlar/hooks/useHodlarWrite"
import { type TProviderContext, useRpcProvider } from "@/providers/rpcProvider"
import { TransactionClosedError } from "@/states/transactions"
import { scaleHuman } from "@/utils/formatting"

const PAGE_SIZE = 10n
const requestsQuery = (
  rpc: TProviderContext,
  owner: string | undefined,
  last: bigint,
) =>
  queryOptions({
    queryKey: [
      ...HODLAR_KEY,
      "requests",
      rpc.genesisHash,
      owner,
      last.toString(),
    ],
    enabled: rpc.isReady && isHodlarEnabled(rpc) && !!owner && last > 0n,
    queryFn: async () => {
      if (!owner || !isAddress(owner)) throw new Error("Missing wallet")
      const vault = getContract({
        address: HODLAR_VAULT,
        abi: HODLAR_ABI,
        client: rpc.evm,
      })
      const ids = Array.from(
        { length: Number(last < PAGE_SIZE ? last : PAGE_SIZE) },
        (_, i) => last - BigInt(i),
      )
      const page = await Promise.all(
        ids.map(async (id) => ({ id, ...(await vault.read.getRequest([id])) })),
      )
      return Promise.all(
        page
          .filter((row) => row.owed > 0n && isAddressEqual(row.owner, owner))
          .map(async (row) => ({
            ...row,
            ready: await vault.read.claimable([row.id]),
          })),
      )
    },
  })

type HodlarWithdrawalsProps = { vault: HodlarState }

export const HodlarWithdrawals: FC<HodlarWithdrawalsProps> = ({ vault }) => {
  const { t } = useTranslation(["strategies", "common"])
  const owner = useEvmAddress()
  const [page, setPage] = useState(0n)
  const last = vault.lastRequest - page * PAGE_SIZE
  const { data, isError, isPending } = useQuery(
    requestsQuery(useRpcProvider(), owner, last),
  )
  const write = useHodlarWrite()
  if (!owner || !vault.lastRequest) return null
  const paused = !!(vault.paused & 2)
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("hodlar.withdrawals")}</CardTitle>
      </CardHeader>
      <CardBody>
        <Stack gap="l">
          {(isError ||
            (write.isError &&
              !(write.error instanceof TransactionClosedError))) && (
            <Alert
              variant="warning"
              description={t(
                isError ? "hodlar.walletRead" : "hodlar.writeFailed",
              )}
            />
          )}
          {paused && (
            <Alert variant="warning" description={t("hodlar.claimsPaused")} />
          )}
          {isPending ? (
            <Text>…</Text>
          ) : data?.length === 0 ? (
            <Text fs="p4">{t("hodlar.empty")}</Text>
          ) : (
            data?.map((row) => (
              <Stack gap="s" key={row.id.toString()}>
                <Flex justify="space-between" align="center" gap="s" wrap>
                  <Text fw={600}>
                    {t("hodlar.hollar", { value: scaleHuman(row.owed, 18) })}
                  </Text>
                  <LoadingButton
                    size="small"
                    disabled={
                      paused || !row.ready || write.isPending || isError
                    }
                    isLoading={
                      write.isPending &&
                      write.variables?.kind === "claim" &&
                      write.variables.id === row.id
                    }
                    onClick={() => write.mutate({ kind: "claim", id: row.id })}
                  >
                    {t("common:claim")}
                  </LoadingButton>
                </Flex>
                {!row.ready && (
                  <Text fs="p5" color={getToken("text.medium")}>
                    {vault.timestamp < row.claimableAt
                      ? t("hodlar.readyAt", {
                          time: new Date(
                            Number(row.claimableAt) * 1000,
                          ).toLocaleString(),
                        })
                      : t("hodlar.waitingLiquidity")}
                  </Text>
                )}
              </Stack>
            ))
          )}
          {vault.lastRequest > PAGE_SIZE && (
            <Flex justify="space-between">
              <Button
                size="small"
                disabled={!page}
                onClick={() => setPage(page - 1n)}
              >
                {t("hodlar.newer")}
              </Button>
              <Button
                size="small"
                disabled={last <= PAGE_SIZE}
                onClick={() => setPage(page + 1n)}
              >
                {t("hodlar.older")}
              </Button>
            </Flex>
          )}
        </Stack>
      </CardBody>
    </Card>
  )
}
