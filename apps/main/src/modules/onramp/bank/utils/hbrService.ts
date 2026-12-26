import z from "zod/v4"

import {
  bankAccountAuthorizationSchema,
  bankAccountChallengeResponseSchema,
  bindChallengeResponseSchema,
  bindVerifyRequestSchema,
  bindVerifyResponseSchema,
  challengeRequestSchema,
  ChallengeResponse,
  challengeResponseSchema,
  createBankAccountRequestSchema,
  createBankAccountResponseSchema,
  createCustomerRequestSchema,
  createCustomerResponseSchema,
  CustomerType,
  deleteBankAccountResponseSchema,
  depositsResponseSchema,
  errorBodySchema,
  listBankAccountsResponseSchema,
  listRampsResponseSchema,
  meResponseSchema,
  onboardingResponseSchema,
  onrampAccountRequestSchema,
  onrampAccountResponseSchema,
  onrampAccountsResponseSchema,
  OnrampCurrency,
  rampBuildResponseSchema,
  rampQuoteResponseSchema,
  rampReportRequestSchema,
  rampRequestSchema,
  rampResponseSchema,
  sessionRequestSchema,
  sessionResponseSchema,
  setEmailRequestSchema,
  setEmailResponseSchema,
} from "@/modules/onramp/bank/config/schemas"
import {
  HbrApiError,
  HbrNetworkError,
  HbrResponseError,
  HbrTimeoutError,
} from "@/modules/onramp/bank/utils/hbrErrors"

type Out<S extends z.ZodType> = z.output<S>
type In<S extends z.ZodType> = z.input<S>
type Signed = { nonce: string; signature: string }

/**
 * One method per `/v1` route of the HBR API (API doc section 4). Every
 * authenticated route is reached through `forWallet(h160)`: it sends a token
 * only when the live session belongs to that wallet, so a call started for
 * one wallet never goes out under another wallet's session.
 */
export type HbrService = {
  readonly mode: "http" | "fixture"
  createChallenge: (h160: string) => Promise<ChallengeResponse>
  openSession: (body: Signed) => Promise<Out<typeof sessionResponseSchema>>
  forWallet: (h160: string) => HbrWalletApi
}

export type HbrWalletApi = {
  /**
   * Resolves on 204 and on 401 (a 401 after logout counts as done). Sign-out
   * passes the token it captured before it dropped the local session; without
   * one the call reads the store as every other route does.
   */
  closeSession: (token?: string) => Promise<void>
  getMe: () => Promise<Out<typeof meResponseSchema>>
  createCustomer: (
    type: CustomerType,
  ) => Promise<Out<typeof createCustomerResponseSchema>>
  createBindChallenge: () => Promise<Out<typeof bindChallengeResponseSchema>>
  verifyBind: (body: Signed) => Promise<Out<typeof bindVerifyResponseSchema>>
  getOnboarding: () => Promise<Out<typeof onboardingResponseSchema>>
  /** The email goes to Bridge; the app keeps it in the form's state only. */
  setEmail: (email: string) => Promise<Out<typeof setEmailResponseSchema>>
  /** The message the wallet signs before `createBankAccount` of the same body. */
  createBankAccountChallenge: (
    body: In<typeof createBankAccountRequestSchema>,
  ) => Promise<Out<typeof bankAccountChallengeResponseSchema>>
  createBankAccount: (
    body: In<typeof createBankAccountRequestSchema>,
    authorization: Signed,
  ) => Promise<Out<typeof createBankAccountResponseSchema>>
  listBankAccounts: () => Promise<Out<typeof listBankAccountsResponseSchema>>
  /** The message the wallet signs before `deleteBankAccount` of the same id. */
  createBankAccountRemovalChallenge: (
    id: string,
  ) => Promise<Out<typeof bankAccountChallengeResponseSchema>>
  deleteBankAccount: (
    id: string,
    authorization: Signed,
  ) => Promise<Out<typeof deleteBankAccountResponseSchema>>
  quoteRamp: (
    body: In<typeof rampRequestSchema>,
  ) => Promise<Out<typeof rampQuoteResponseSchema>>
  buildRamp: (
    body: In<typeof rampRequestSchema>,
  ) => Promise<Out<typeof rampBuildResponseSchema>>
  reportRamp: (
    id: string,
    txHash: string,
  ) => Promise<Out<typeof rampResponseSchema>>
  listRamps: () => Promise<Out<typeof listRampsResponseSchema>>
  getRamp: (id: string) => Promise<Out<typeof rampResponseSchema>>
  requestOnrampAccount: (
    currency: OnrampCurrency,
  ) => Promise<Out<typeof onrampAccountResponseSchema>>
  listOnrampAccounts: () => Promise<Out<typeof onrampAccountsResponseSchema>>
  retryOnrampAccount: (
    currency: OnrampCurrency,
  ) => Promise<Out<typeof onrampAccountResponseSchema>>
  listDeposits: () => Promise<Out<typeof depositsResponseSchema>>
}

/** Where the service reads the bearer token and reports that it died. */
export type HbrSessionAccess = {
  /** The live token when the session's wallet is `h160` (lowercase), else null. */
  getToken: (h160: string) => string | null
  /** Called with the token a 401 refused; the caller discards it and returns to sign-in. */
  onUnauthorized: (token: string) => void
}

type RequestOptions<S extends z.ZodType | null> = {
  /** The wallet whose session must carry the call, or false for a sign-in route. */
  auth: string | false
  /** A token captured by the caller, used instead of the store's (sign-out only). */
  token?: string
  body?: unknown
  schema: S
}

/**
 * Client timeouts. Reads: 20 s, so a hung read becomes a failed read and rule
 * 5 hides instructions within one poll interval plus 20 s; cutting a slow but
 * good read only hides instructions until the next read (the safe direction).
 * Writes: 60 s. This does NOT order the client after the server: POST
 * /v1/bank-accounts can make up to four sequential Bridge calls at the
 * server's own 15 s Bridge timeout (hydration-ramp
 * server/lib/bridge/bridgeClient.mjs:376) plus a Base RPC read, so the client
 * can give up while the server is still working. Safety rests on two things
 * only: a timed-out write is unknown (HbrTimeoutError, never "failed"), and a
 * bank-account create is repeated with the same clientRequestId.
 */
export const HBR_READ_TIMEOUT_MS = 20_000
export const HBR_WRITE_TIMEOUT_MS = 60_000

/** The code of the refusal raised before sending when no session of the wallet exists. */
export const NO_SESSION = "no_session"

// Path segments the client puts in a URL are our own row ids or a currency.
const segment = (value: string) => encodeURIComponent(value)

export const createHbrHttpService = (args: {
  baseUrl: string
  session: HbrSessionAccess
  fetchFn?: typeof fetch
}): HbrService => {
  const baseUrl = args.baseUrl.replace(/\/+$/, "")
  const fetchFn = args.fetchFn ?? ((...a) => fetch(...a))
  const { session } = args

  async function request<S extends z.ZodType>(
    method: string,
    path: string,
    options: RequestOptions<S>,
  ): Promise<z.output<S>>
  async function request(
    method: string,
    path: string,
    options: RequestOptions<null>,
  ): Promise<undefined>
  async function request(
    method: string,
    path: string,
    options: RequestOptions<z.ZodType | null>,
  ): Promise<unknown> {
    const headers: Record<string, string> = {}
    let token: string | null = null
    if (options.auth !== false) {
      token = options.token ?? session.getToken(options.auth.toLowerCase())
      // Nothing sent: no session of this wallet (none, or another wallet's).
      if (!token) throw new HbrApiError(401, NO_SESSION)
      headers.Authorization = `Bearer ${token}`
    }
    if (options.body !== undefined) headers["Content-Type"] = "application/json"

    const send = async (signal: AbortSignal): Promise<unknown> => {
      let res: Response
      try {
        res = await fetchFn(`${baseUrl}${path}`, {
          method,
          headers,
          body:
            options.body === undefined
              ? undefined
              : JSON.stringify(options.body),
          cache: "no-store",
          credentials: "omit",
          // The token never follows a redirect to another host.
          redirect: "error",
          signal,
        })
      } catch {
        throw new HbrNetworkError()
      }

      // Rule 12: a 401 ends the session; the call is not repeated with this token.
      if (res.status === 401 && token) session.onUnauthorized(token)

      if (!res.ok) {
        const json: unknown = await res.json().catch(() => null)
        const code = errorBodySchema.safeParse(json).data?.error ?? "unknown"
        throw new HbrApiError(res.status, code, json)
      }
      if (options.schema === null) return undefined

      const json: unknown = await res.json().catch(() => undefined)
      const parsed = options.schema.safeParse(json)
      if (!parsed.success) throw new HbrResponseError(res.status)
      return parsed.data
    }

    // A hung request ends as HbrTimeoutError (the race does not rely on the
    // fetch honouring the abort).
    const timeoutMs =
      method === "GET" ? HBR_READ_TIMEOUT_MS : HBR_WRITE_TIMEOUT_MS
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const timedOut = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort()
        reject(new HbrTimeoutError(timeoutMs))
      }, timeoutMs)
    })
    try {
      return await Promise.race([send(controller.signal), timedOut])
    } finally {
      clearTimeout(timer)
    }
  }

  return {
    mode: "http",
    createChallenge: (h160) =>
      request("POST", "/v1/auth/challenge", {
        auth: false,
        body: challengeRequestSchema.parse({ h160 }),
        schema: challengeResponseSchema,
      }),
    openSession: (body) =>
      request("POST", "/v1/auth/session", {
        auth: false,
        body: sessionRequestSchema.parse(body),
        schema: sessionResponseSchema,
      }),
    forWallet: (wallet) => ({
      closeSession: async (token) => {
        try {
          await request("DELETE", "/v1/auth/session", {
            auth: wallet,
            token,
            schema: null,
          })
        } catch (error) {
          if (error instanceof HbrApiError && error.status === 401) return
          throw error
        }
      },
      getMe: () =>
        request("GET", "/v1/me", { auth: wallet, schema: meResponseSchema }),
      createCustomer: (type) =>
        request("POST", "/v1/customers", {
          auth: wallet,
          body: createCustomerRequestSchema.parse({ type }),
          schema: createCustomerResponseSchema,
        }),
      createBindChallenge: () =>
        request("POST", "/v1/customers/me/bind/challenge", {
          auth: wallet,
          body: {},
          schema: bindChallengeResponseSchema,
        }),
      verifyBind: (body) =>
        request("POST", "/v1/customers/me/bind/verify", {
          auth: wallet,
          body: bindVerifyRequestSchema.parse(body),
          schema: bindVerifyResponseSchema,
        }),
      getOnboarding: () =>
        request("GET", "/v1/customers/me/onboarding", {
          auth: wallet,
          schema: onboardingResponseSchema,
        }),
      setEmail: (email) =>
        request("POST", "/v1/customers/me/email", {
          auth: wallet,
          body: setEmailRequestSchema.parse({ email }),
          schema: setEmailResponseSchema,
        }),
      createBankAccountChallenge: (body) =>
        request("POST", "/v1/bank-accounts/challenge", {
          auth: wallet,
          body: createBankAccountRequestSchema.parse(body),
          schema: bankAccountChallengeResponseSchema,
        }),
      createBankAccount: (body, authorization) =>
        request("POST", "/v1/bank-accounts", {
          auth: wallet,
          body: {
            ...createBankAccountRequestSchema.parse(body),
            authorization: bankAccountAuthorizationSchema.parse(authorization),
          },
          schema: createBankAccountResponseSchema,
        }),
      listBankAccounts: () =>
        request("GET", "/v1/bank-accounts", {
          auth: wallet,
          schema: listBankAccountsResponseSchema,
        }),
      createBankAccountRemovalChallenge: (id) =>
        request("POST", `/v1/bank-accounts/${segment(id)}/removal-challenge`, {
          auth: wallet,
          schema: bankAccountChallengeResponseSchema,
        }),
      deleteBankAccount: (id, authorization) =>
        request("DELETE", `/v1/bank-accounts/${segment(id)}`, {
          auth: wallet,
          body: bankAccountAuthorizationSchema.parse(authorization),
          schema: deleteBankAccountResponseSchema,
        }),
      quoteRamp: (body) =>
        request("POST", "/v1/ramps/quote", {
          auth: wallet,
          body: rampRequestSchema.parse(body),
          schema: rampQuoteResponseSchema,
        }),
      buildRamp: (body) =>
        request("POST", "/v1/ramps", {
          auth: wallet,
          body: rampRequestSchema.parse(body),
          schema: rampBuildResponseSchema,
        }),
      reportRamp: (id, txHash) =>
        request("POST", `/v1/ramps/${segment(id)}/report`, {
          auth: wallet,
          body: rampReportRequestSchema.parse({ txHash }),
          schema: rampResponseSchema,
        }),
      listRamps: () =>
        request("GET", "/v1/ramps", {
          auth: wallet,
          schema: listRampsResponseSchema,
        }),
      getRamp: (id) =>
        request("GET", `/v1/ramps/${segment(id)}`, {
          auth: wallet,
          schema: rampResponseSchema,
        }),
      requestOnrampAccount: (currency) =>
        request("POST", "/v1/onramp/accounts", {
          auth: wallet,
          body: onrampAccountRequestSchema.parse({ currency }),
          schema: onrampAccountResponseSchema,
        }),
      listOnrampAccounts: () =>
        request("GET", "/v1/onramp/accounts", {
          auth: wallet,
          schema: onrampAccountsResponseSchema,
        }),
      retryOnrampAccount: (currency) =>
        request("POST", `/v1/onramp/accounts/${segment(currency)}/retry`, {
          auth: wallet,
          schema: onrampAccountResponseSchema,
        }),
      listDeposits: () =>
        request("GET", "/v1/onramp/deposits", {
          auth: wallet,
          schema: depositsResponseSchema,
        }),
    }),
  }
}
