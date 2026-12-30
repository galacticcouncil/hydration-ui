import {
  announceAgentSession,
  clearAgentSession,
  createAgentSession,
  getAgentWallet,
  isAgentApproved,
  isAgentRejectedError,
  readAgentSession,
  requestAgentSession,
  storeAgentSession,
  watchAgentSessions,
} from "@galacticcouncil/hyperliquid/agent"
import { createHyperliquidWallet } from "@galacticcouncil/hyperliquid/client"
import {
  createOrderClient,
  getOrderStatuses,
  OrderClient,
  PlaceOrderParams,
  PlaceTpslParams,
} from "@galacticcouncil/hyperliquid/order"
import { hyperliquidQueryKeys } from "@galacticcouncil/hyperliquid/queries"
import { isEthereumSigner, useWallet } from "@galacticcouncil/web3-connect"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { EIP1193Provider } from "viem"

import { HYPERLIQUID } from "@/config/hyperliquid"
import { isErrorStatus } from "@/modules/perps/utils/orders"
import {
  isOrderGoneError,
  TPSL_KINDS,
  TpslKind,
  TpslPlan,
} from "@/modules/perps/utils/tpsl"

const builder = { address: HYPERLIQUID.builder, fee: HYPERLIQUID.fee }

type Signer = { address: string; provider: EIP1193Provider }

/**
 * One client per account, kept for the page's lifetime. Creating one verifies
 * or mints the session key and loads the symbol table — several round-trips,
 * far too slow to repeat on every click. Caching the promise also means two
 * orders racing on an empty cache share one agent approval prompt instead of
 * each asking the wallet for their own.
 */
const clients = new Map<string, Promise<OrderClient>>()

const clientKey = (user: string) =>
  `${HYPERLIQUID.isTestnet}:${user.toLowerCase()}`

// A key approved in another tab cancels the one the cached client signs with.
watchAgentSessions((user) => clients.delete(clientKey(user)))

/** This tab's session key, else another open tab's, else a newly approved one. */
const getAgentSession = async ({ address: user, provider }: Signer) => {
  const { isTestnet } = HYPERLIQUID

  for (const find of [readAgentSession, requestAgentSession]) {
    const session = await find(isTestnet, user)
    if (
      session &&
      (await isAgentApproved(isTestnet, user, session.address, Date.now()))
    )
      return session
  }

  clearAgentSession(isTestnet, user)

  const session = await createAgentSession(
    isTestnet,
    createHyperliquidWallet(user, provider),
    "Hydration",
  )
  storeAgentSession(isTestnet, user, session)
  announceAgentSession(isTestnet, user, session)

  return session
}

const getOrderClient = (signer: Signer) => {
  const key = clientKey(signer.address)
  const cached = clients.get(key)

  if (cached) return cached

  const client = (async () => {
    const { privateKey } = await getAgentSession(signer)

    return createOrderClient(
      HYPERLIQUID.isTestnet,
      getAgentWallet(privateKey),
      builder,
    )
  })()

  clients.set(key, client)
  // A declined approval or a network failure leaves nothing to retry against.
  client.catch(() => clients.delete(key))

  return client
}

/** Drops a client whose agent Hyperliquid no longer accepts, so the next order mints a new one. */
const forgetOrderClient = (user: string) => {
  clients.delete(clientKey(user))
  clearAgentSession(HYPERLIQUID.isTestnet, user)
}

/**
 * Session handling is identical for every write, so orders, leverage changes
 * and cancels all go through this rather than each re-implementing it.
 */
const useOrderAction = <TArgs, TResult>(
  run: (client: OrderClient, args: TArgs) => Promise<TResult>,
) => {
  const wallet = useWallet()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (args: TArgs) => {
      const signer = wallet?.signer

      if (!isEthereumSigner(signer)) {
        throw new Error("An EVM-compatible account is required to trade")
      }

      const client = await getOrderClient(signer)

      try {
        return await run(client, args)
      } catch (error) {
        // Per-order statuses mean the action was carried out, at least in part.
        if (!isAgentRejectedError(error) || getOrderStatuses(error)) throw error

        // Another browser or device approved its own key and cancelled ours.
        // Nothing was carried out, so the action is safe to send again.
        forgetOrderClient(signer.address)
        return run(await getOrderClient(signer), args)
      }
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: hyperliquidQueryKeys.all }),
  })
}

export const useSetLeverage = () =>
  useOrderAction(
    (
      client,
      {
        symbol,
        leverage,
        isCross,
      }: { symbol: string; leverage: number; isCross: boolean },
    ) => client.setLeverage(symbol, leverage, isCross),
  )

/** `amount` in USDC: positive adds margin to the isolated position, negative removes it. */
export const useUpdateIsolatedMargin = () =>
  useOrderAction(
    (client, { symbol, amount }: { symbol: string; amount: number }) =>
      client.updateIsolatedMargin(symbol, amount),
  )

export const useCancelOrder = () =>
  useOrderAction((client, { symbol, oid }: { symbol: string; oid: number }) =>
    client.cancelOrder(symbol, oid),
  )

export const usePlaceOrder = () =>
  useOrderAction((client, params: PlaceOrderParams) =>
    client.placeOrder(params),
  )

export type TpslUpdate = Pick<
  PlaceTpslParams,
  "symbol" | "isLong" | "size" | "scope"
> &
  TpslPlan

/** A side that didn't go through while the rest of the update did. */
export type TpslIssue = { kind: TpslKind; error: string }

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error)

/**
 * Places the new sides first, then cancels the old orders (spec §10.4), so a
 * position is never left without its stop. A side whose replacement was
 * rejected keeps its old order. Throws only when nothing changed; otherwise
 * resolves with the sides that failed.
 */
export const useUpdateTpsl = () =>
  useOrderAction(
    async (
      client,
      { place, cancel, ...params }: TpslUpdate,
    ): Promise<TpslIssue[]> => {
      const issues: TpslIssue[] = []
      const placing = TPSL_KINDS.filter((kind) => place[kind])

      if (placing.length) {
        const leg = (kind: TpslKind) => {
          const trigger = place[kind]
          return (
            trigger && {
              triggerPx: trigger.triggerPx,
              limitPx: trigger.limitPx ?? undefined,
            }
          )
        }

        try {
          await client.placeTpsl({ ...params, tp: leg("tp"), sl: leg("sl") })
        } catch (error) {
          const statuses = getOrderStatuses(error)
          if (!statuses) throw error

          placing.forEach((kind, i) => {
            const status = statuses[i]
            if (isErrorStatus(status))
              issues.push({ kind, error: status.error })
          })
          // Nothing went through: leave every old order in place.
          if (issues.length === placing.length) throw error
        }
      }

      for (const { kind, oid } of cancel) {
        if (issues.some((issue) => issue.kind === kind)) continue
        try {
          await client.cancelOrder(params.symbol, oid)
        } catch (error) {
          const message = errorMessage(error)
          if (!isOrderGoneError(message)) issues.push({ kind, error: message })
        }
      }

      return issues
    },
  )
