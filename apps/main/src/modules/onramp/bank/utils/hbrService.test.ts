import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  FIXTURE_DEMO_CONTINUE_HASH,
  FIXTURE_DEMO_RAMP_WALK,
  FIXTURE_QUOTE,
  FIXTURE_RAMP_LIST,
} from "@/modules/onramp/bank/config/fixtures"
import {
  hbrSessionAccess,
  liveSessionFor,
  useHbrSessionStore,
} from "@/modules/onramp/bank/store/useHbrSessionStore"
import {
  classifyCreateBankAccountError,
  classifyRemoveBankAccount,
  isBankAccountSubmissionDone,
} from "@/modules/onramp/bank/utils/bankAccounts"
import { toPreparedCashOut } from "@/modules/onramp/bank/utils/cashOut"
import {
  buildCashOutTransaction,
  FixtureCashOutRefusal,
  isFixtureCashOut,
} from "@/modules/onramp/bank/utils/cashOutTransaction"
import { createHbrService } from "@/modules/onramp/bank/utils/createHbrService"
import {
  HbrApiError,
  HbrNetworkError,
  HbrTimeoutError,
} from "@/modules/onramp/bank/utils/hbrErrors"
import { createHbrFixtureService } from "@/modules/onramp/bank/utils/hbrFixtureService"
import {
  HBR_READ_TIMEOUT_MS,
  HBR_WRITE_TIMEOUT_MS,
} from "@/modules/onramp/bank/utils/hbrService"
import {
  classifyBankError,
  classifyCreateCustomerError,
  getOpenRails,
} from "@/modules/onramp/bank/utils/onboarding"
import { classifyOnrampError } from "@/modules/onramp/bank/utils/onramp"
import { classifySignError } from "@/modules/onramp/bank/utils/signing"

vi.mock("@galacticcouncil/web3-connect", () => ({
  EIP1193_USER_REJECTED: 4001,
  getEip1193ErrorCode: () => null,
}))

const TOKEN = "A".repeat(43)
const OTHER_TOKEN = "B".repeat(43)
const H160 = "0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed"
const SIGNATURE = `0x${"11".repeat(65)}`

// The same wiring the app uses (hooks/useHbr.ts), against the real store.
const session = hbrSessionAccess

const signIn = (token = TOKEN) =>
  useHbrSessionStore
    .getState()
    .setSession({ token, h160: H160, expiresAt: "2026-10-23T00:00:00.000Z" })

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })

beforeEach(() => useHbrSessionStore.getState().clear())

type WalletApi = ReturnType<
  ReturnType<typeof createHbrFixtureService>["forWallet"]
>
const addAccount = async (
  api: WalletApi,
  body: Parameters<WalletApi["createBankAccount"]>[0],
) => {
  const { nonce } = await api.createBankAccountChallenge(body)
  return api.createBankAccount(body, { nonce, signature: SIGNATURE })
}

describe("HBR HTTP client session", () => {
  it("a 401 discards the token and is not repeated", async () => {
    signIn()
    const fetchFn = vi.fn(async () =>
      jsonResponse(401, { error: "unauthorized" }),
    )
    const service = createHbrService({ baseUrl: "/hbr", session, fetchFn })

    const error = await service
      .forWallet(H160)
      .getMe()
      .catch((e: unknown) => e)

    expect(error).toBeInstanceOf(HbrApiError)
    expect((error as HbrApiError).status).toBe(401)
    expect(useHbrSessionStore.getState().session).toBeNull()
    expect(fetchFn).toHaveBeenCalledTimes(1)
  })

  it("a late 401 of an older token keeps the newer session", async () => {
    signIn(TOKEN)
    const fetchFn = vi.fn(async () => {
      signIn(OTHER_TOKEN) // a new sign-in lands while the old call is in flight
      return jsonResponse(401, { error: "unauthorized" })
    })
    const service = createHbrService({ baseUrl: "/hbr", session, fetchFn })

    await service
      .forWallet(H160)
      .getMe()
      .catch(() => undefined)

    expect(useHbrSessionStore.getState().session?.token).toBe(OTHER_TOKEN)
  })

  it("sends the bearer token, no credentials and refuses redirects", async () => {
    signIn()
    const fetchFn = vi.fn(async (..._args: Parameters<typeof fetch>) =>
      jsonResponse(200, { h160: H160, customer: null }),
    )
    const service = createHbrService({
      baseUrl: "https://hbr.example.org/",
      session,
      fetchFn,
    })

    await expect(service.forWallet(H160).getMe()).resolves.toEqual({
      h160: H160,
      customer: null,
    })
    const [url, init] = fetchFn.mock.calls[0] ?? []
    expect(url).toBe("https://hbr.example.org/v1/me")
    expect(init?.headers).toEqual({ Authorization: `Bearer ${TOKEN}` })
    expect(init?.redirect).toBe("error")
    expect(init?.credentials).toBe("omit")
  })

  it("without a token nothing is sent", async () => {
    const fetchFn = vi.fn()
    const service = createHbrService({ baseUrl: "/hbr", session, fetchFn })

    await expect(
      service.forWallet(H160).getOnboarding(),
    ).rejects.toBeInstanceOf(HbrApiError)
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it("sign-out treats a 401 as done", async () => {
    signIn()
    const fetchFn = vi.fn(async () =>
      jsonResponse(401, { error: "unauthorized" }),
    )
    const service = createHbrService({ baseUrl: "/hbr", session, fetchFn })

    await expect(
      service.forWallet(H160).closeSession(),
    ).resolves.toBeUndefined()
  })
})

describe("HBR fixture service", () => {
  it("is chosen when no API base is configured", () => {
    expect(createHbrService({ baseUrl: undefined, session }).mode).toBe(
      "fixture",
    )
    expect(createHbrService({ baseUrl: "/hbr", session }).mode).toBe("http")
  })

  it("walks the whole onboarding: sign-in, customer (bound by the sign-in's link grant, #132), KYC pending to approved", async () => {
    const service = createHbrFixtureService({ session, delayMs: 0 })

    const challenge = await service.createChallenge(H160)
    expect(challenge.message).toContain(
      "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed",
    )
    const opened = await service.openSession({
      nonce: challenge.nonce,
      signature: SIGNATURE,
    })
    useHbrSessionStore.getState().setSession(opened)
    expect((await service.forWallet(H160).getMe()).customer).toBeNull()

    await expect(service.forWallet(H160).getOnboarding()).rejects.toMatchObject(
      {
        status: 404,
        code: "customer_not_found",
      },
    )
    expect(challenge.message).toContain(
      "this also links it to the ramp account you open with it before this message expires",
    )
    await service.forWallet(H160).createCustomer("business")
    // One signature: the create bound the new wallet; the bind says already_bound.
    expect((await service.forWallet(H160).getMe()).customer).not.toBeNull()
    await expect(
      service.forWallet(H160).createBindChallenge(),
    ).rejects.toMatchObject({ status: 409, code: "already_bound" })

    // Bridge holds no email yet: the walk waits on its first read, however
    // often it is read, and says so with emailOnFile false.
    for (let i = 0; i < 3; i++) {
      const before = await service.forWallet(H160).getOnboarding()
      expect(before.status).toBe("tos_pending")
      expect(before.emailOnFile).toBe(false)
    }
    await service.forWallet(H160).setEmail("holder@example.org")
    const reads = []
    for (let i = 0; i < 4; i++)
      reads.push(await service.forWallet(H160).getOnboarding())
    expect(reads.map((r) => r.status)).toEqual([
      "tos_pending",
      "kyc_under_review",
      "active",
      "active",
    ])
    expect(reads.map((r) => getOpenRails(r.rails).usd)).toEqual([
      false,
      false,
      true,
      true,
    ])
    expect(reads[0]?.customer.type).toBe("business")
  })

  it("an expired grant binds nothing; a wallet that already had a customer at sign-in gets no grant and binds with the two-step v3 bind", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    try {
      vi.setSystemTime(new Date("2026-11-14T12:00:00.000Z"))
      const service = createHbrFixtureService({ session, delayMs: 0 })
      const open = async () => {
        const challenge = await service.createChallenge(H160)
        useHbrSessionStore.getState().setSession(
          await service.openSession({
            nonce: challenge.nonce,
            signature: SIGNATURE,
          }),
        )
      }
      await open()
      // the create comes when the signed message has expired: no bind
      vi.setSystemTime(new Date("2026-11-14T12:10:00.000Z"))
      await service.forWallet(H160).createCustomer("individual")
      expect((await service.forWallet(H160).getMe()).customer).toBeNull()
      // a new sign-in of a wallet with a customer holds no grant
      await open()
      await service.forWallet(H160).createCustomer("individual")
      expect((await service.forWallet(H160).getMe()).customer).toBeNull()
      const bind = await service.forWallet(H160).createBindChallenge()
      expect(bind.message.split("\n")[0]).toBe(
        "Hydration Ramp wallet binding (v3)",
      )
      await service
        .forWallet(H160)
        .verifyBind({ nonce: bind.nonce, signature: SIGNATURE })
      expect((await service.forWallet(H160).getMe()).customer).not.toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it("refuses a reused sign-in nonce and an unknown token", async () => {
    const service = createHbrFixtureService({ session, delayMs: 0 })
    const challenge = await service.createChallenge(H160)
    const body = { nonce: challenge.nonce, signature: SIGNATURE }
    await service.openSession(body)
    await expect(service.openSession(body)).rejects.toMatchObject({
      status: 401,
    })

    signIn(OTHER_TOKEN)
    await expect(service.forWallet(H160).getMe()).rejects.toMatchObject({
      status: 401,
    })
    expect(useHbrSessionStore.getState().session).toBeNull()
  })

  // The 503 ramp_build_unavailable this test pinned is replaced by the
  // display-only demonstration (owner decision 2026-11-24); its pins are in
  // "the fixture cash-out is a demonstration" below.
})

describe("HBR calls are bound to the session's wallet", () => {
  const WALLET_B = "0x0000000000000000000000000000000000000b0b"

  it("a session matches its own wallet in any case, never another", () => {
    signIn()
    const live = useHbrSessionStore.getState().session
    expect(liveSessionFor(live, H160.toUpperCase().replace("0X", "0x"))).toBe(
      live,
    )
    expect(liveSessionFor(live, WALLET_B)).toBeNull()
    expect(liveSessionFor(null, H160)).toBeNull()
  })

  it("a call made for wallet A under B's session sends nothing and keeps B's session", async () => {
    useHbrSessionStore.getState().setSession({
      token: OTHER_TOKEN,
      h160: WALLET_B,
      expiresAt: "2026-10-23T00:00:00.000Z",
    })
    const fetchFn = vi.fn()
    const service = createHbrService({ baseUrl: "/hbr", session, fetchFn })

    await expect(service.forWallet(H160).getMe()).rejects.toMatchObject({
      status: 401,
    })
    await expect(service.forWallet(H160).getOnboarding()).rejects.toMatchObject(
      { status: 401 },
    )
    expect(fetchFn).not.toHaveBeenCalled()
    expect(useHbrSessionStore.getState().session?.token).toBe(OTHER_TOKEN)
  })
})

describe("HBR fixture service, stage 2 walk", () => {
  const signedIn = async () => {
    const service = createHbrFixtureService({ session, delayMs: 0 })
    const challenge = await service.createChallenge(H160)
    useHbrSessionStore.getState().setSession(
      await service.openSession({
        nonce: challenge.nonce,
        signature: SIGNATURE,
      }),
    )
    const api = service.forWallet(H160)
    // #132: the create binds the new wallet (the sign-in's link grant)
    await api.createCustomer("individual")
    return api
  }
  const ACH = {
    clientRequestId: "00000000-0000-4000-8000-0000000000a1",
    rail: "ach" as const,
    bankName: "<placeholder bank>",
    accountNumber: "1234567890",
    routingNumber: "123456789",
    checkingOrSavings: "checking" as const,
    address: {
      streetLine1: "<placeholder> 1",
      city: "<placeholder>",
      state: "NY",
      postalCode: "<placeholder>",
      country: "USA",
    },
  }

  describe("the fixture cash-out is a demonstration", () => {
    // The facilitator proxy on Hydration (hydration-ramp CLAUDE.md).
    const FACILITATOR = "0xda30cfdf3647c291cb3b0eed6ac5f0fea7f393c4"

    it("invariant 2a: the build carries the binding quote and no usable transaction", async () => {
      const api = await signedIn()
      const account = await addAccount(api, ACH)
      const before = Date.now()
      const build = await api.buildRamp({
        bankAccountId: account.bankAccount.id,
        usdcAmount: "25.5",
      })
      expect(build.quote).toEqual(FIXTURE_QUOTE.quote)
      expect(build.ramp).toMatchObject({
        bankAccountId: account.bankAccount.id,
        usdcAmount: "25500000",
        status: "built",
      })
      expect(Date.parse(build.validUntil)).toBeGreaterThan(before)
      expect(build.hollarBurn).toBe("25500000000000000000")
      for (const tx of [build.approveTx, build.redeemTx]) {
        expect(tx).toEqual({
          chainId: 222222,
          from: H160,
          to: "0x0000000000000000000000000000000000000000",
          data: "0x",
          value: "0x0",
        })
        expect(tx?.to.toLowerCase()).not.toBe(FACILITATOR)
      }
      // 2b on the very build the service answers
      const prepared = toPreparedCashOut(build)
      expect(isFixtureCashOut(prepared)).toBe(true)
      expect(() =>
        buildCashOutTransaction({
          prepared,
          sessionAddress: H160,
          onRedeemHash: () => {},
          copy: {
            approveStep: "",
            redeemStep: "",
            approveTitle: "",
            redeemTitle: "",
            toasts: { submitted: "", success: "" },
          },
        }),
      ).toThrow(FixtureCashOutRefusal)
    })

    it("stays built until Continue reports it, then walks to paid over successive reads; the list shows it first without walking it", async () => {
      const api = await signedIn()
      const account = await addAccount(api, ACH)
      const { ramp } = await api.buildRamp({
        bankAccountId: account.bankAccount.id,
        usdcAmount: "25.5",
      })
      const listed = async () => (await api.listRamps()).ramps[0]
      expect(await listed()).toMatchObject({ id: ramp.id, status: "built" })
      // R7 (fix round 1): reads alone never start the walk (Not now, Back)
      for (let i = 0; i < 3; i++)
        expect((await api.getRamp(ramp.id)).ramp.status).toBe("built")
      // the demo's Continue
      const reported = await api.reportRamp(ramp.id, FIXTURE_DEMO_CONTINUE_HASH)
      expect(reported.ramp.status).toBe("submitted")
      const reads = []
      for (let i = 0; i < FIXTURE_DEMO_RAMP_WALK.length; i++)
        reads.push((await api.getRamp(ramp.id)).ramp)
      expect(reads.map((r) => r.status)).toEqual([
        ...FIXTURE_DEMO_RAMP_WALK.slice(1).map((w) => w.status),
        "paid",
      ])
      expect(reads.at(-1)).toMatchObject({ label: "Paid", tone: "success" })
      // a repeated report keeps the step reached
      expect(
        (await api.reportRamp(ramp.id, FIXTURE_DEMO_CONTINUE_HASH)).ramp.status,
      ).toBe("paid")
      expect(await listed()).toMatchObject({ id: ramp.id, status: "paid" })
      // the doc's example list still follows
      expect((await api.listRamps()).ramps).toHaveLength(
        1 + FIXTURE_RAMP_LIST.length,
      )
      // a report for any other ramp is not found
      await expect(
        api.reportRamp(FIXTURE_RAMP_LIST[0]!.id, `0x${"ab".repeat(32)}`),
      ).rejects.toMatchObject({ status: 404, code: "ramp_not_found" })
    })

    it("refuses an account it does not list and an amount below the floor", async () => {
      const api = await signedIn()
      const account = await addAccount(api, ACH)
      await expect(
        api.buildRamp({
          bankAccountId: "00000000-0000-4000-8000-0000000000b9",
          usdcAmount: "25",
        }),
      ).rejects.toMatchObject({ status: 404, code: "bank_account_not_found" })
      await expect(
        api.buildRamp({
          bankAccountId: account.bankAccount.id,
          usdcAmount: "2",
        }),
      ).rejects.toMatchObject({ status: 422, code: "below_floor" })
      expect((await api.listRamps()).ramps).toHaveLength(
        FIXTURE_RAMP_LIST.length,
      )
    })
  })

  it("adds, lists and removes a bank account; a retry converges", async () => {
    const api = await signedIn()
    expect((await api.listBankAccounts()).bankAccounts).toEqual([])
    const created = await addAccount(api, ACH)
    expect((await addAccount(api, ACH)).bankAccount.id).toBe(
      created.bankAccount.id,
    )
    await expect(
      addAccount(api, { ...ACH, accountNumber: "1234567891" }),
    ).rejects.toMatchObject({ code: "client_request_id_reused" })
    const listed = (await api.listBankAccounts()).bankAccounts
    expect(listed).toHaveLength(1)
    expect(listed[0]).toMatchObject({ currency: "usd", last4: "7890" })
    const id = created.bankAccount.id
    // Without the wallet's signature for this exact change, nothing changes.
    const other = await api.createBankAccountChallenge(ACH)
    await expect(
      api.createBankAccount(
        { ...ACH, accountNumber: "1234567891" },
        { nonce: other.nonce, signature: SIGNATURE },
      ),
    ).rejects.toMatchObject({ code: "bank_account_consent_refused" })
    await expect(
      api.deleteBankAccount(id, { nonce: other.nonce, signature: SIGNATURE }),
    ).rejects.toMatchObject({ code: "bank_account_consent_refused" })
    expect((await api.listBankAccounts()).bankAccounts).toHaveLength(1)
    const { nonce } = await api.createBankAccountRemovalChallenge(id)
    await api.deleteBankAccount(id, { nonce, signature: SIGNATURE })
    expect((await api.listBankAccounts()).bankAccounts).toEqual([])
  })

  it("walks on-ramp pending to ready, EUR refused then re-armed, and deposits", async () => {
    const api = await signedIn()
    expect((await api.listDeposits()).deposits).toEqual([])
    await api.requestOnrampAccount("usd")
    const eur = await api.requestOnrampAccount("eur")
    expect(eur.account).toMatchObject({
      status: "refused",
      retryAllowed: true,
    })

    const statuses = []
    for (let i = 0; i < 3; i++)
      statuses.push((await api.listOnrampAccounts()).accounts[0]?.status)
    expect(statuses).toEqual(["preparing", "preparing", "ready"])

    expect((await api.retryOnrampAccount("eur")).account.status).toBe(
      "preparing",
    )
    const deposits = await api.listDeposits()
    expect(new Set(deposits.deposits.map((d) => d.status))).toEqual(
      new Set([
        "waiting_deposit_limit",
        "credited",
        "queued_on_hydration",
        "received_by_bridge",
        "checking",
        "needs_attention",
      ]),
    )
  })
})

describe("HBR HTTP client timeouts", () => {
  afterEach(() => vi.useRealTimers())

  const hung = () =>
    vi.fn(
      (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Promise<Response>(() => {}),
    )

  it("a hung GET fails as HbrTimeoutError after HBR_READ_TIMEOUT_MS, not before", async () => {
    vi.useFakeTimers()
    signIn()
    const fetchFn = hung()
    const service = createHbrService({ baseUrl: "/hbr", session, fetchFn })
    const outcome = service
      .forWallet(H160)
      .listOnrampAccounts()
      .catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(HBR_READ_TIMEOUT_MS - 1)
    let settled = false
    void outcome.then(() => (settled = true))
    await Promise.resolve()
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    const error = await outcome
    expect(error).toBeInstanceOf(HbrTimeoutError)
    expect(error).toBeInstanceOf(HbrNetworkError)
    expect(fetchFn.mock.calls[0]?.[1]?.signal?.aborted).toBe(true)
  })

  it("a hung POST or DELETE fails as HbrTimeoutError after HBR_WRITE_TIMEOUT_MS", async () => {
    vi.useFakeTimers()
    signIn()
    const service = createHbrService({
      baseUrl: "/hbr",
      session,
      fetchFn: hung(),
    })
    let postDone = false
    let delDone = false
    const post = service
      .forWallet(H160)
      .requestOnrampAccount("usd")
      .catch((e: unknown) => e)
      .finally(() => (postDone = true))
    const del = service
      .forWallet(H160)
      .deleteBankAccount("00000000-0000-4000-8000-0000000000b1", {
        nonce: `0x${"22".repeat(32)}`,
        signature: SIGNATURE,
      })
      .catch((e: unknown) => e)
      .finally(() => (delDone = true))
    // Past the read timeout, a write is still waiting.
    await vi.advanceTimersByTimeAsync(HBR_READ_TIMEOUT_MS + 1000)
    await vi.advanceTimersByTimeAsync(0)
    expect([postDone, delDone]).toEqual([false, false])
    await vi.advanceTimersByTimeAsync(
      HBR_WRITE_TIMEOUT_MS - HBR_READ_TIMEOUT_MS,
    )
    expect(await post).toBeInstanceOf(HbrTimeoutError)
    expect(await del).toBeInstanceOf(HbrTimeoutError)
  })

  it("a body that never finishes also times out", async () => {
    vi.useFakeTimers()
    signIn()
    const fetchFn = vi.fn(async () => {
      const res = new Response(null, { status: 200 })
      Object.defineProperty(res, "json", {
        value: () => new Promise(() => {}),
      })
      return res
    })
    const service = createHbrService({ baseUrl: "/hbr", session, fetchFn })
    const outcome = service
      .forWallet(H160)
      .getMe()
      .catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(HBR_READ_TIMEOUT_MS)
    expect(await outcome).toBeInstanceOf(HbrTimeoutError)
  })
})

describe("a timed-out write reads as unknown, never failed or not sent", () => {
  const timeout = new HbrTimeoutError(HBR_WRITE_TIMEOUT_MS)

  it("bank-account create: uncertain, and the clientRequestId is kept for the retry", () => {
    expect(classifyCreateBankAccountError(timeout)).toEqual({
      kind: "uncertain",
    })
    expect(isBankAccountSubmissionDone(timeout)).toBe(false)
  })

  it("every other mutation reads could not confirm", () => {
    expect(classifyOnrampError(timeout)).toEqual({ kind: "unconfirmed" })
    expect(classifyRemoveBankAccount({ error: timeout })).toBe("unconfirmed")
    expect(classifySignError(timeout)).toBe("unconfirmed")
    expect(classifyCreateCustomerError(timeout)).toBe("uncertain")
  })

  it("a timed-out read is a failed read (instructions hidden)", () => {
    const read = new HbrTimeoutError(HBR_READ_TIMEOUT_MS)
    expect(classifyBankError(read)).toBe("unavailable")
  })
})

describe("POST /v1/customers/me/email", () => {
  const ANSWER = {
    customer: {
      id: "00000000-0000-4000-8000-000000000001",
      type: "individual",
    },
  }

  it("sends exactly { email } to the email route under the bearer token", async () => {
    signIn()
    const fetchFn = vi.fn(async (..._args: Parameters<typeof fetch>) =>
      jsonResponse(200, ANSWER),
    )
    const service = createHbrService({ baseUrl: "/hbr", session, fetchFn })

    await expect(
      service.forWallet(H160).setEmail("holder@example.org"),
    ).resolves.toEqual(ANSWER)

    const [url, init] = fetchFn.mock.calls[0] ?? []
    expect(url).toBe("/hbr/v1/customers/me/email")
    expect(init?.method).toBe("POST")
    expect(JSON.parse(String(init?.body))).toEqual({
      email: "holder@example.org",
    })
    expect(init?.headers).toMatchObject({ Authorization: `Bearer ${TOKEN}` })
  })

  it("an error answer keeps its code and never echoes the email in the error message", async () => {
    signIn()
    const fetchFn = vi.fn(async () =>
      jsonResponse(409, { error: "email_in_use" }),
    )
    const service = createHbrService({ baseUrl: "/hbr", session, fetchFn })

    const error = await service
      .forWallet(H160)
      .setEmail("holder@example.org")
      .catch((e: unknown) => e)

    expect(error).toBeInstanceOf(HbrApiError)
    expect(error).toMatchObject({ status: 409, code: "email_in_use" })
    expect((error as HbrApiError).message).not.toContain("holder@")
  })

  it("the fixture service: holds no email until set, refuses a bad one, and a second set is email_already_set", async () => {
    const service = createHbrFixtureService({ session, delayMs: 0 })
    const challenge = await service.createChallenge(H160)
    useHbrSessionStore.getState().setSession(
      await service.openSession({
        nonce: challenge.nonce,
        signature: SIGNATURE,
      }),
    )
    const api = service.forWallet(H160)
    await api.createCustomer("individual")
    expect((await api.getOnboarding()).emailOnFile).toBe(false)

    await expect(api.setEmail("not an email")).rejects.toMatchObject({
      status: 400,
      code: "email_invalid",
    })
    expect((await api.getOnboarding()).emailOnFile).toBe(false)

    await expect(api.setEmail("holder@example.org")).resolves.toMatchObject({
      customer: { type: "individual" },
    })
    expect((await api.getOnboarding()).emailOnFile).toBe(true)
    await expect(api.setEmail("other@example.org")).rejects.toMatchObject({
      status: 409,
      code: "email_already_set",
    })
  })
})
