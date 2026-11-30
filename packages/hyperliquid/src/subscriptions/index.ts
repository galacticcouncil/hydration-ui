import { SubscriptionClient, WebSocketTransport } from "@nktkas/hyperliquid"

const transports = new Map<boolean, WebSocketTransport>()

/**
 * One socket per network, shared by every subscriber. `resubscribe` puts the
 * streams back after a reconnect, which matters on a page that can sit open
 * for hours.
 */
export const getSubscriptionTransport = (isTestnet: boolean) => {
  const cached = transports.get(isTestnet)

  if (cached) return cached

  const transport = new WebSocketTransport({ isTestnet, resubscribe: true })
  transports.set(isTestnet, transport)

  return transport
}

export type ConnectionState = "connected" | "reconnecting" | "disconnected"

/**
 * The socket retries forever, so it is only "disconnected" once terminated or
 * while the browser itself is offline; any other closed socket is on its way back.
 */
export const getConnectionState = (isTestnet: boolean): ConnectionState => {
  const { socket } = getSubscriptionTransport(isTestnet)

  if (socket.terminationSignal.aborted || !navigator.onLine)
    return "disconnected"

  return socket.readyState === socket.OPEN ? "connected" : "reconnecting"
}

/** Calls `onChange` whenever the socket opens or closes, or the browser goes on- or offline. */
export const watchConnectionState = (
  isTestnet: boolean,
  onChange: () => void,
) => {
  const { socket } = getSubscriptionTransport(isTestnet)

  socket.addEventListener("open", onChange)
  socket.addEventListener("close", onChange)
  window.addEventListener("online", onChange)
  window.addEventListener("offline", onChange)

  return () => {
    socket.removeEventListener("open", onChange)
    socket.removeEventListener("close", onChange)
    window.removeEventListener("online", onChange)
    window.removeEventListener("offline", onChange)
  }
}

export const getSubscriptionClient = (isTestnet: boolean) =>
  new SubscriptionClient({ transport: getSubscriptionTransport(isTestnet) })

export type {
  ActiveAssetDataEvent,
  AssetCtxsEvent,
  CandleEvent,
  ClearinghouseStateEvent,
  OpenOrdersEvent,
  SpotAssetCtxsEvent,
  SpotStateEvent,
} from "@nktkas/hyperliquid/api/subscription"
