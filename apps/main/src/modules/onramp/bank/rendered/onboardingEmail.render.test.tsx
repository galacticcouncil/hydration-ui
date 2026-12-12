// @vitest-environment jsdom
/*
 * Stage 4 (Figma Bank v3 / Mobile bank): the navigation of the bank modal and
 * the Portfolio, Deposits tiles, rendered with the REAL BankFlow and
 * BankPortfolio, hooks, session store, react-query factories and HTTP client.
 * Replaced: the wallet, the UI kit (stub), i18n (keys) and fetch (a scripted
 * HBR whose onboarding and on-ramp answers each test sets).
 */
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query"
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react"
import { useSyncExternalStore } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// Node's own (file-less) localStorage shadows jsdom's: a memory Storage, so a
// write would be seen.
const storage = vi.hoisted(() => {
  const data = new Map<string, string>()
  const s = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size
    },
  }
  Object.defineProperty(globalThis, "localStorage", {
    value: s,
    configurable: true,
  })
  return s
})

type Acc = { rawAddress: string; address: string } | null
const walletState: {
  account: Acc
  signer: unknown
  listeners: Set<() => void>
} = { account: null, signer: null, listeners: new Set() }
let snapshot = { account: walletState.account, signer: walletState.signer }
const emit = () => {
  snapshot = { account: walletState.account, signer: walletState.signer }
  walletState.listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  walletState.listeners.add(l)
  return () => walletState.listeners.delete(l)
}
class FakeEthSigner {
  __eth = true
  constructor(public address: string) {}
  signMessage() {
    return new Promise<string>(() => {})
  }
}
vi.mock("@galacticcouncil/web3-connect", () => ({
  useAccount: () => ({
    account: useSyncExternalStore(subscribe, () => snapshot).account,
  }),
  useWallet: () => ({
    signer: useSyncExternalStore(subscribe, () => snapshot).signer,
  }),
  isEthereumSigner: (s: unknown) =>
    !!s && (s as { __eth?: boolean }).__eth === true,
  getEip1193ErrorCode: () => null,
  EIP1193_USER_REJECTED: 4001,
  useWeb3ConnectModal: () => ({ toggle: () => {} }),
  WalletMode: { EVM: "evm" },
}))
vi.mock("@galacticcouncil/ui/components", () => import("./uiKitStub"))
vi.mock(
  "@galacticcouncil/ui/assets/icons",
  () =>
    new Proxy(
      {},
      {
        get: (_t, key) => (key === "then" ? undefined : () => null),
        has: (_t, key) => key !== "then",
      },
    ),
)
vi.mock("@galacticcouncil/ui/utils", () => ({
  getToken: () => "",
  pxToRem: (px: number) => `${px / 16}rem`,
}))
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: unknown) => (o ? `${k} ${JSON.stringify(o)}` : k),
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}))
vi.mock("@/i18n", () => ({ default: { t: (k: string) => k } }))
vi.mock("@/config/env", () => ({
  ENV: { VITE_BANK_FLOW_ENABLED: true, VITE_HBR_API_URL: "https://hbr.test" },
}))

import onramp from "@/i18n/locales/en/onramp.json"
import { BankFlow } from "@/modules/onramp/bank/components/BankFlow"
import { buildFixtureOnboarding } from "@/modules/onramp/bank/config/fixtures"
import { useBankEntryStore } from "@/modules/onramp/bank/store/useBankEntryStore"
import { useHbrSessionStore } from "@/modules/onramp/bank/store/useHbrSessionStore"
import { logMutationError, logQueryError } from "@/utils/queryErrorLog"

const A = "0x1111111111111111111111111111111111111111"
const TOKEN = "a".repeat(43)
const EMAIL = "holder.secret@example.org"

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })

// The scripted server: what the onboarding read says, and how the email route
// answers (a status and body, or a thrown network error).
let emailOnFile: boolean | null
let status: string
let gate: string
// When set, the usd rail reads this gate instead (the eur rail keeps `gate`).
let usdGate: string | undefined
let emailAnswer: () => Response
let onboardingReads = 0
let emailBodies: unknown[] = []
const onboarding = () => {
  const body = buildFixtureOnboarding({
    type: "individual",
    bound: true,
    status,
    gate,
    emailOnFile,
  })
  if (usdGate !== undefined) body.rails.usd.gate = usdGate
  return json(200, body)
}

const fakeFetch = async (url: string, init: RequestInit) => {
  const path = url.replace("https://hbr.test", "")
  switch (`${init.method ?? "GET"} ${path}`) {
    case "GET /v1/me":
      return json(200, { h160: A, customer: null })
    case "GET /v1/customers/me/onboarding":
      onboardingReads += 1
      return onboarding()
    case "POST /v1/customers/me/email":
      emailBodies.push(JSON.parse(init.body as string))
      return emailAnswer()
  }
  return json(404, { error: "not_found" })
}

let client: QueryClient
const flush = async () => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0))
  })
  await act(async () => {})
}
const text = () => document.body.textContent ?? ""
const type = async (value: string) => {
  const input = document.querySelector("input[type=email]")
  if (!input) throw new Error("no email input")
  await act(async () => {
    fireEvent.change(input, { target: { value } })
  })
}
const submit = async () => {
  const form = document.querySelector("form")
  if (!form) throw new Error("no form")
  await act(async () => {
    fireEvent.submit(form)
  })
  await flush()
}
const mountFlow = () =>
  render(
    <QueryClientProvider client={client}>
      <BankFlow direction="deposit" />
    </QueryClientProvider>,
  )
const open = async () => {
  useHbrSessionStore.getState().setSession({
    token: TOKEN,
    h160: A.toLowerCase(),
    expiresAt: "2099-01-01T00:00:00.000Z",
  })
  mountFlow()
  await waitFor(() => expect(onboardingReads).toBeGreaterThan(0))
  await flush()
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(fakeFetch))
  client = new QueryClient({
    queryCache: new QueryCache({ onError: logQueryError }),
    mutationCache: new MutationCache({ onError: logMutationError }),
  })
  vi.spyOn(console, "error").mockImplementation(() => {})
  useHbrSessionStore.getState().clear()
  useBankEntryStore.getState().clear()
  emailOnFile = false
  status = "tos_pending"
  gate = "endorsement_absent"
  usdGate = undefined
  emailAnswer = () => json(200, { customer: { id: "x", type: "individual" } })
  onboardingReads = 0
  emailBodies = []
  walletState.account = { rawAddress: A, address: A }
  walletState.signer = new FakeEthSigner(A)
  emit()
})
afterEach(() => {
  cleanup()
  client.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const MIXED = "Holder.Secret+Tag@Example.ORG"
const buttonTexts = () =>
  Array.from(document.querySelectorAll("button")).map((b) => b.textContent)
const formButtons = () =>
  Array.from(document.querySelectorAll("form button")).map((b) => b.textContent)
const click = async (label: string) => {
  const b = Array.from(document.querySelectorAll("button")).find(
    (x) => x.textContent === label,
  )
  if (!b) throw new Error(`no button ${label}`)
  await act(async () => {
    fireEvent.click(b)
  })
  await flush()
}
const formShown = () => text().includes("bank.email.title")
const linksShown = () => text().includes("bank.verify.kycCta")

describe("the email screen shows when, and only when, emailOnFile is false", () => {
  it("false at the action stage, before any answer: the form, and no way on to Bridge's links", async () => {
    await open()
    expect(formShown()).toBe(true)
    expect(linksShown()).toBe(false)
    expect(text()).not.toContain("bank.verify.tosCta")
  })

  it("true: no form, the hosted links as before", async () => {
    emailOnFile = true
    await open()
    expect(formShown()).toBe(false)
    expect(linksShown()).toBe(true)
  })

  it("null (could not be read): no form, the links stay", async () => {
    emailOnFile = null
    await open()
    expect(formShown()).toBe(false)
    expect(linksShown()).toBe(true)
  })

  it("email_required after KYC with false: the form; with null: no form, not available yet", async () => {
    status = "active"
    gate = "email_required"
    await open()
    expect(formShown()).toBe(true)
    cleanup()
    client.clear()
    emailOnFile = null
    await open()
    expect(formShown()).toBe(false)
    expect(text()).toContain("bank.verify.notAvailableYet.title")
  })
})

describe("sending the email", () => {
  it("a malformed email sends nothing and says so", async () => {
    await open()
    await type("not an email")
    await submit()
    expect(emailBodies).toEqual([])
    expect(text()).toContain("bank.email.error.invalid")
  })

  it("sends the email as typed: no lowercasing, nothing else changed", async () => {
    await open()
    await type(MIXED)
    await submit()
    expect(emailBodies).toEqual([{ email: MIXED }])
  })

  it.each([
    [409, "email_in_use", "inUse"],
    [422, "email_rejected", "rejected"],
    [502, "bridge_refused", "refused"],
  ])(
    "%s %s: Continue to Bridge shows the hosted links, and no second POST is sent",
    async (code, error, kind) => {
      emailAnswer = () => json(code, { error })
      await open()
      expect(buttonTexts()).not.toContain("bank.email.continue")
      await type(EMAIL)
      await submit()
      expect(text()).toContain(`bank.email.error.${kind}`)
      expect(linksShown()).toBe(false)
      await click("bank.email.continue")
      expect(linksShown()).toBe(true)
      expect(formShown()).toBe(false)
      expect(emailBodies).toHaveLength(1)
    },
  )

  it("before any answer there is no skip: the form has one button and the links stay hidden", async () => {
    await open()
    expect(text()).toContain("bank.email.description")
    expect(formButtons()).toEqual(["bank.email.cta"])
    expect(linksShown()).toBe(false)
    expect(emailBodies).toEqual([])
  })

  it.each([
    [400, "email_invalid", "invalid"],
    [409, "email_already_set", "alreadySet"],
    [409, "email_update_in_progress", "inProgress"],
    [429, "rate_limited", "rateLimited"],
    [502, "bridge_unavailable", "unavailable"],
    [502, "email_uncertain", "uncertain"],
  ])("%s %s (%s) offers no way past the form", async (code, error, kind) => {
    emailAnswer = () => json(code, { error })
    await open()
    await type(EMAIL)
    await submit()
    expect(text()).toContain(`bank.email.error.${kind}`)
    expect(buttonTexts()).not.toContain("bank.email.continue")
    expect(linksShown()).toBe(false)
  })

  it("a refusal, then an answer that is not one: the skip goes away again", async () => {
    emailAnswer = () => json(409, { error: "email_in_use" })
    await open()
    await type(EMAIL)
    await submit()
    expect(buttonTexts()).toContain("bank.email.continue")
    emailAnswer = () => json(409, { error: "email_update_in_progress" })
    await submit()
    expect(text()).toContain("bank.email.error.inProgress")
    expect(buttonTexts()).not.toContain("bank.email.continue")
    expect(linksShown()).toBe(false)
  })

  it("while saving: the saving line and label, and no skip", async () => {
    await open()
    let release: () => void = () => {}
    const gateOpen = new Promise<void>((r) => (release = r))
    const original = globalThis.fetch
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        if (url.endsWith("/v1/customers/me/email")) await gateOpen
        return (original as unknown as typeof fakeFetch)(url, init)
      }),
    )
    await type(EMAIL)
    await submit()
    expect(text()).toContain("bank.email.saving")
    expect(formButtons()).toEqual(["bank.email.savingCta"])
    release()
    await flush()
  })

  it("mandatory (email_required): the follow-up copy, Save email, and no skip", async () => {
    status = "active"
    gate = "email_required"
    await open()
    expect(formShown()).toBe(true)
    expect(text()).toContain("bank.email.descriptionRequired")
    expect(formButtons()).toEqual(["bank.email.ctaRequired"])
  })

  it("the skip ends once a read says emailOnFile is not false: a later false shows the form again", async () => {
    emailAnswer = () => json(409, { error: "email_in_use" })
    await open()
    await type(EMAIL)
    await submit()
    await click("bank.email.continue")
    expect(linksShown()).toBe(true)
    const reread = async () => {
      await act(async () => {
        await client.invalidateQueries({ queryKey: ["hbr"] })
      })
      await flush()
    }
    emailOnFile = true
    await reread()
    expect(linksShown()).toBe(true)
    emailOnFile = false
    await reread()
    expect(formShown()).toBe(true)
    expect(linksShown()).toBe(false)
  })

  // The stage can still be an action stage while the gate reads email_required
  // (API doc 4 onboarding: "status stays the stage (for example
  // kyc_incomplete); branch on the gate, not on the stage").
  it.each(["active", "kyc_incomplete", "kyc_not_started"])(
    "a skip set before the gate appears does not hide the form once the gate reads email_required (%s)",
    async (laterStatus) => {
      emailAnswer = () => json(409, { error: "email_in_use" })
      await open()
      await type(EMAIL)
      await submit()
      await click("bank.email.continue")
      expect(linksShown()).toBe(true)
      status = laterStatus
      gate = "email_required"
      await act(async () => {
        await client.invalidateQueries({ queryKey: ["hbr"] })
      })
      await flush()
      expect(formShown()).toBe(true)
      expect(linksShown()).toBe(false)
      expect(buttonTexts()).not.toContain("bank.email.continue")
    },
  )

  // email_required on the eur rail alone (the usd rail reads another non-ok
  // gate): the form shows and no skip is offered, the same as on usd.
  it.each(["active", "kyc_incomplete", "kyc_not_started"])(
    "email_required on the eur rail alone: the form, and the refusal offers no skip (%s)",
    async (gateStatus) => {
      status = gateStatus
      gate = "email_required"
      usdGate = "endorsement_absent"
      emailAnswer = () => json(409, { error: "email_in_use" })
      await open()
      expect(formShown()).toBe(true)
      expect(linksShown()).toBe(false)
      await type(EMAIL)
      await submit()
      expect(text()).toContain("bank.email.error.inUse")
      expect(buttonTexts()).not.toContain("bank.email.continue")
      expect(formShown()).toBe(true)
      expect(linksShown()).toBe(false)
    },
  )

  it.each(["active", "kyc_incomplete", "kyc_not_started"])(
    "with the gate already at email_required the refusal offers no skip: the form stays (%s)",
    async (gateStatus) => {
      status = gateStatus
      gate = "email_required"
      emailAnswer = () => json(409, { error: "email_in_use" })
      await open()
      expect(formShown()).toBe(true)
      await type(EMAIL)
      await submit()
      expect(text()).toContain("bank.email.error.inUse")
      expect(buttonTexts()).not.toContain("bank.email.continue")
      expect(formShown()).toBe(true)
      expect(linksShown()).toBe(false)
    },
  )

  it("sends exactly { email }, reads onboarding again, and the links appear once Bridge holds it", async () => {
    await open()
    const readsBefore = onboardingReads
    emailAnswer = () => {
      emailOnFile = true
      return json(200, { customer: { id: "x", type: "individual" } })
    }
    await type(EMAIL)
    await submit()
    expect(emailBodies).toEqual([{ email: EMAIL }])
    await waitFor(() => expect(linksShown()).toBe(true))
    expect(onboardingReads).toBeGreaterThan(readsBefore)
    expect(formShown()).toBe(false)
  })

  it("a double submit sends one request", async () => {
    await open()
    let release: () => void = () => {}
    emailAnswer = () => json(200, { customer: { id: "x", type: "individual" } })
    const gateOpen = new Promise<void>((r) => (release = r))
    const original = globalThis.fetch
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        if (url.endsWith("/v1/customers/me/email")) await gateOpen
        return (original as unknown as typeof fakeFetch)(url, init)
      }),
    )
    await type(EMAIL)
    await submit()
    await submit()
    release()
    await flush()
    expect(emailBodies).toHaveLength(1)
  })

  it("409 email_in_use keeps the form and says the email is used, with the reference's words", async () => {
    emailAnswer = () => json(409, { error: "email_in_use" })
    await open()
    await type(EMAIL)
    await submit()
    expect(formShown()).toBe(true)
    expect(text()).toContain("bank.email.error.inUse")
    expect(onramp["bank.email.error.inUse"]).toBe(
      "This email is already used with Bridge. Use another email.",
    )
    // the user can try a different one
    emailAnswer = () => json(409, { error: "email_in_use" })
    await type("other@example.org")
    await submit()
    expect(emailBodies).toEqual([
      { email: EMAIL },
      { email: "other@example.org" },
    ])
  })

  it.each([
    [400, "email_invalid", "invalid"],
    [422, "email_rejected", "rejected"],
    [409, "email_already_set", "alreadySet"],
    [409, "email_update_in_progress", "inProgress"],
    [502, "bridge_refused", "refused"],
    [502, "bridge_unavailable", "unavailable"],
    [502, "email_uncertain", "uncertain"],
  ])(
    "%s %s reads bank.email.error.%s and onboarding is read again",
    async (code, error, kind) => {
      emailAnswer = () => json(code, { error })
      await open()
      const readsBefore = onboardingReads
      await type(EMAIL)
      await submit()
      expect(text()).toContain(`bank.email.error.${kind}`)
      await waitFor(() => expect(onboardingReads).toBeGreaterThan(readsBefore))
    },
  )

  it("no answer reads checking, never failed", async () => {
    await open()
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        if (url.endsWith("/v1/customers/me/email")) {
          emailBodies.push(JSON.parse(init.body as string))
          throw new TypeError("network")
        }
        return fakeFetch(url, init)
      }),
    )
    await type(EMAIL)
    await submit()
    expect(text()).toContain("bank.email.error.uncertain")
  })

  it("the email is not logged and not stored by the app, whatever the answer", async () => {
    const logged = vi.mocked(console.error)
    emailAnswer = () => json(409, { error: "email_in_use" })
    await open()
    await type(EMAIL)
    await submit()
    await flush()
    const everything = JSON.stringify(logged.mock.calls)
    expect(everything).not.toContain("holder.secret")
    expect(storage.getItem("hbr-session:" + A)).toBeNull()
    for (let i = 0; i < storage.length; i++)
      expect(storage.getItem(storage.key(i) ?? "") ?? "").not.toContain(
        "holder.secret",
      )
    expect(window.location.href).not.toContain("holder.secret")
  })
})
