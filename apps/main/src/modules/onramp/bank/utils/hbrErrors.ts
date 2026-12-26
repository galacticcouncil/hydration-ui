/** The server answered with an error status. `code` is the body's `error`. */
export class HbrApiError extends Error {
  readonly status: number
  readonly code: string
  readonly body: unknown

  constructor(status: number, code: string, body: unknown = null) {
    super(`HBR ${status} ${code}`)
    this.name = "HbrApiError"
    this.status = status
    this.code = code
    this.body = body
  }
}

/**
 * No answer was observed (network failure, CORS, a refused redirect). The
 * request may have reached the server: the outcome is unknown, never "failed".
 */
export class HbrNetworkError extends Error {
  constructor() {
    super("HBR request got no answer")
    this.name = "HbrNetworkError"
  }
}

/**
 * No complete answer within the client's timeout (HBR_READ_TIMEOUT_MS /
 * HBR_WRITE_TIMEOUT_MS). Like every HbrNetworkError the outcome is unknown: a
 * timed-out read is a failed read; a timed-out POST or DELETE may have been
 * carried out, so it reads "could not confirm", never "failed" or "not sent".
 */
export class HbrTimeoutError extends HbrNetworkError {
  readonly timeoutMs: number

  constructor(timeoutMs: number) {
    super()
    this.name = "HbrTimeoutError"
    this.message = `HBR request got no answer within ${timeoutMs} ms`
    this.timeoutMs = timeoutMs
  }
}

/** A success status whose body did not match the schema; nothing is assumed from it. */
export class HbrResponseError extends Error {
  readonly status: number

  constructor(status: number) {
    super(`HBR ${status} answer did not match its schema`)
    this.name = "HbrResponseError"
    this.status = status
  }
}

export const isHbrApiError = (
  error: unknown,
  status?: number,
  code?: string,
): error is HbrApiError =>
  error instanceof HbrApiError &&
  (status === undefined || error.status === status) &&
  (code === undefined || error.code === code)

/**
 * The wallet did not sign a message, so the request that needs the signature
 * was not sent. Carries no provider text (it goes to the error log).
 */
export class WalletSignatureError extends Error {
  readonly declined: boolean

  constructor(declined: boolean) {
    super(declined ? "wallet_signature_declined" : "wallet_signature_failed")
    this.name = "WalletSignatureError"
    this.declined = declined
  }
}
