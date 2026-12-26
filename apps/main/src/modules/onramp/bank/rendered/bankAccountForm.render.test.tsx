// @vitest-environment jsdom
/* Reviewer harness (batch 30 review 2). Renders the REAL BankFlow tree
 * (direction "deposit") with the REAL hooks, session store, react-query
 * factories and HTTP client. Only the wallet, the UI kit, i18n and fetch are
 * replaced. fetch answers are scripted per test, and can be held (deferred). */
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

// ---- wallet mock -------------------------------------------------------
type Acc = { rawAddress: string; address: string } | null
const walletState: {
  account: Acc
  signer: unknown
  listeners: Set<() => void>
} = {
  account: null,
  signer: null,
  listeners: new Set(),
}
let snapshot = { account: walletState.account, signer: walletState.signer }
const emit = () => {
  snapshot = { account: walletState.account, signer: walletState.signer }
  walletState.listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  walletState.listeners.add(l)
  return () => walletState.listeners.delete(l)
}
const SIGNATURE = `0x${"11".repeat(65)}`
const CHALLENGE = {
  nonce: `0x${"22".repeat(32)}`,
  message: "add this account",
}
const signed: string[] = []
let signOutcome: () => Promise<string> = async () => SIGNATURE
class FakeEthSigner {
  __eth = true
  constructor(public address: string) {}
  signMessage(message: string) {
    signed.push(message)
    return signOutcome()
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
  getEip1193ErrorCode: (e: unknown) => (e as { code?: number })?.code ?? null,
  EIP1193_USER_REJECTED: 4001,
  useWeb3ConnectModal: () => ({ toggle: () => {} }),
  WalletMode: { EVM: "evm" },
}))
vi.mock("@galacticcouncil/ui/components", () => import("./uiKitStub"))
vi.mock(
  "@galacticcouncil/ui/assets/icons",
  // any icon name is a null component; "then" stays unset so the module is not a thenable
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

import { BankAccountPicker } from "@/modules/onramp/bank/components/BankAccountPicker"
import { BankFlow } from "@/modules/onramp/bank/components/BankFlow"
import { buildFixtureOnboarding } from "@/modules/onramp/bank/config/fixtures"
import { useHbrSessionStore } from "@/modules/onramp/bank/store/useHbrSessionStore"
import { logMutationError, logQueryError } from "@/utils/queryErrorLog"

const A = "0x1111111111111111111111111111111111111111"
const B = "0x2222222222222222222222222222222222222222"
const TOKEN = { [A]: "a".repeat(43), [B]: "b".repeat(43) } as Record<
  string,
  string
>
const walletOfToken = (t: string | null) =>
  Object.keys(TOKEN).find((w) => TOKEN[w] === t) ?? null

const view = (
  currency: string,
  status: string,
  extra: Record<string, unknown> = {},
) => ({
  currency,
  status,
  onrampAvailable: false,
  retryAllowed: false,
  ...extra,
})

const json = (status: number, body: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })

type Answer = () => Response | Promise<Response>
// per wallet, a queue of answers for GET /v1/onramp/accounts; the last one repeats
const onrampQueue: Record<string, Answer[]> = {}
const sent: {
  method: string
  path: string
  wallet: string | null
  body?: unknown
}[] = []
const bankQueue: Answer[] = []
let held: { resolve: (r: Response) => void; wallet: string | null }[] = []

const hold = (): Answer => () =>
  new Promise<Response>((resolve) => held.push({ resolve, wallet: null }))

const fakeFetch = async (url: string, init: RequestInit) => {
  const path = url.replace("https://hbr.test", "")
  const method = init.method ?? "GET"
  const auth = (init.headers as Record<string, string>)?.Authorization
  const wallet = walletOfToken(auth ? auth.replace(/^Bearer /, "") : null)
  const body = init.body ? JSON.parse(init.body as string) : undefined
  sent.push({ method, path, wallet, body })
  if (!wallet) return json(401, { error: "unauthorized" })
  const key = `${method} ${path}`
  switch (key) {
    case "GET /v1/me":
      return json(200, {
        h160: wallet,
        customer: { id: "00000000-0000-4000-8000-000000000001" },
      })
    case "GET /v1/customers/me/onboarding":
      return json(
        200,
        buildFixtureOnboarding({
          type: "individual",
          bound: true,
          status: "active",
          gate: "ok",
        }),
      )
    case "GET /v1/onramp/deposits":
      return json(200, { deposits: [], unattributed: [] })
    case "GET /v1/onramp/accounts": {
      const q = onrampQueue[wallet]!
      const next = q.length > 1 ? q.shift()! : q[0]!
      const r = next()
      if (r instanceof Promise) held[held.length - 1]!.wallet = wallet
      return r
    }
    case "GET /v1/bank-accounts":
      return json(200, { bankAccounts: [] })
    case "POST /v1/bank-accounts/challenge":
      return json(200, CHALLENGE)
    case "POST /v1/bank-accounts": {
      const next = bankQueue.length > 1 ? bankQueue.shift()! : bankQueue[0]!
      return next()
    }
    case "POST /v1/onramp/accounts":
      return json(202, { account: view(body.currency, "preparing") })
    default:
      return json(404, { error: "not_found" })
  }
}

let queryClient: QueryClient
const logs: unknown[][] = []
const setWallet = (w: string | null) => {
  walletState.account = w ? { rawAddress: w, address: w } : null
  walletState.signer = w ? new FakeEthSigner(w) : null
  emit()
}
// Settled = every in-flight query or mutation is one the test holds on
// purpose (a held fetch answer); no fixed sleeps.
const flush = async () => {
  await act(async () => {
    await waitFor(() =>
      expect(queryClient.isFetching() + queryClient.isMutating()).toBe(
        held.length,
      ),
    )
  })
  await act(async () => {})
}
let direction: "deposit" | "withdraw" = "deposit"
const app = () => (
  <QueryClientProvider client={queryClient}>
    <BankFlow direction={direction} />
  </QueryClientProvider>
)
const releaseHeld = async (response: Response) => {
  const h = held.shift()!
  await act(async () => {
    h.resolve(response)
  })
  await flush()
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(fakeFetch))
  queryClient = new QueryClient({
    queryCache: new QueryCache({ onError: logQueryError }),
    mutationCache: new MutationCache({ onError: logMutationError }),
  })
  vi.spyOn(console, "error").mockImplementation((...a: unknown[]) => {
    logs.push(a)
  })
  sent.length = 0
  signed.length = 0
  signOutcome = async () => SIGNATURE
  held = []
  logs.length = 0
  for (const k of Object.keys(onrampQueue)) delete onrampQueue[k]
  useHbrSessionStore.getState().clear()
})
afterEach(() => {
  cleanup()
  queryClient.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const signIn = (w: string) =>
  useHbrSessionStore.getState().setSession({
    token: TOKEN[w]!,
    h160: w,
    expiresAt: "2099-01-01T00:00:00.000Z",
  })

const posts = () =>
  sent.filter((s) => s.method === "POST" && s.path === "/v1/bank-accounts")
const type = async (name: string, value: string) =>
  act(async () => {
    fireEvent.change(document.querySelector(`[name="${name}"]`)!, {
      target: { value },
    })
  })
const fillAch = async (acct = "123456789012") => {
  await type("bankName", "Review Bank")
  await type("accountNumber", acct)
  await type("routingNumber", "021000021")
  await type("streetLine1", "1 Main St")
  await type("city", "New York")
  await type("state", "NY")
  await type("postalCode", "10001")
}
const submit = () =>
  act(async () => {
    fireEvent.submit(document.querySelector("form")!)
  })
const clickText = (text: string) =>
  act(async () => {
    const b = Array.from(document.querySelectorAll("button")).find(
      (x) => x.textContent === text,
    )
    if (!b) throw new Error(`no button ${text}`)
    fireEvent.click(b)
  })
// Figma W03/W04: "Add a bank account" opens the rail choice, then one rail's form.
const clickSel = (selector: string) =>
  act(async () => {
    const el = document.querySelector(selector)
    if (!el) throw new Error(`no ${selector}`)
    fireEvent.click(el)
  })
const chooseRail = async (rail: "ach" | "sepa" = "ach") => {
  await clickSel(`[data-option="bank.accounts.form.rail.${rail}"]`)
  await flush()
}
const openAdd = async (rail: "ach" | "sepa" = "ach") => {
  // Figma W01 -> W02: the amount step's destination row opens the accounts.
  if (document.querySelector('[data-option="bank.cashOut.form.destination"]'))
    await clickSel('[data-option="bank.cashOut.form.destination"]')
  await flush()
  await clickText("bank.accounts.add")
  await flush()
  await chooseRail(rail)
}
/** The header's back: from a rail's form to the rail choice (what was typed is dropped). */
const back = async () => {
  await clickSel("[data-header-back]")
  await flush()
}
const openForm = async () => {
  direction = "withdraw"
  signIn(A)
  setWallet(A)
  render(app())
  await flush()
  await openAdd()
}
const ids = () =>
  posts().map((p) => (p.body as { clientRequestId: string }).clientRequestId)

describe("adding an account needs the wallet's signature", () => {
  it("signs the server's message for the same body, then sends both", async () => {
    bankQueue.length = 0
    bankQueue.push(() => json(502, { error: "outcome_unknown" }))
    await openForm()
    await fillAch()
    await submit()
    await flush()
    const challenge = sent.find((s) => s.path.endsWith("/challenge"))
    expect(signed).toEqual([CHALLENGE.message])
    expect(posts()).toHaveLength(1)
    expect(posts()[0]!.body).toEqual({
      ...(challenge!.body as object),
      authorization: { nonce: CHALLENGE.nonce, signature: SIGNATURE },
    })
    // A retry signs again and keeps its clientRequestId.
    await submit()
    await flush()
    expect(signed).toHaveLength(2)
    expect(new Set(ids()).size).toBe(1)
  })

  it("a declined or failed signature sends no account and says so", async () => {
    bankQueue.length = 0
    await openForm()
    await fillAch()
    signOutcome = () =>
      Promise.reject(Object.assign(new Error(), { code: 4001 }))
    await submit()
    await flush()
    expect(document.body.textContent).toContain(
      "bank.accounts.error.signatureDeclined",
    )
    signOutcome = () => Promise.reject(new Error("locked"))
    await submit()
    await flush()
    expect(document.body.textContent).toContain(
      "bank.accounts.error.signatureFailed",
    )
    expect(posts()).toEqual([])
  })

  it("after an unobserved outcome, a declined retry still reads unconfirmed; other details do not", async () => {
    bankQueue.length = 0
    bankQueue.push(() => json(502, { error: "outcome_unknown" }))
    await openForm()
    await fillAch()
    await submit()
    await flush()
    signOutcome = () => Promise.reject({ code: 4001 })
    await submit()
    await flush()
    expect(document.body.textContent).toContain("bank.accounts.error.uncertain")
    expect(document.body.textContent).not.toContain("signatureDeclined")
    // The retry after the decline is the same submission.
    signOutcome = async () => SIGNATURE
    await submit()
    await flush()
    expect(posts()).toHaveLength(2)
    expect(new Set(ids()).size).toBe(1)
    signOutcome = () => Promise.reject({ code: 4001 })
    await type("accountNumber", "999956789012")
    await submit()
    await flush()
    expect(document.body.textContent).toContain(
      "bank.accounts.error.signatureDeclined",
    )
  })

  it("after an unobserved outcome, the server's refusal of the retry is shown", async () => {
    bankQueue.length = 0
    bankQueue.push(
      () => json(502, { error: "outcome_unknown" }),
      () => json(422, { error: "bank_account_rejected" }),
    )
    await openForm()
    await fillAch()
    await submit()
    await flush()
    await submit()
    await flush()
    expect(document.body.textContent).toContain("bank.accounts.error.rejected")
    expect(document.body.textContent).not.toContain("error.uncertain")
  })

  it("tells the user to check the wallet while the signature is open", async () => {
    await openForm()
    await fillAch()
    let sign: (signature: string) => void = () => {}
    signOutcome = () => new Promise((resolve) => (sign = resolve))
    bankQueue.length = 0
    bankQueue.push(() => json(422, { error: "bank_account_rejected" }))
    expect(document.body.textContent).not.toContain("confirmInWallet")
    await submit()
    await waitFor(() => expect(signed).toHaveLength(1))
    expect(document.body.textContent).toContain(
      "bank.accounts.form.confirmInWallet",
    )
    await act(async () => sign(SIGNATURE))
    await flush()
    expect(document.body.textContent).not.toContain("confirmInWallet")
  })
})

describe("Q2 clientRequestId", () => {
  beforeEach(() => {
    bankQueue.length = 0
    direction = "deposit"
  })
  const created = () =>
    json(201, {
      bankAccount: {
        id: "00000000-0000-4000-8000-0000000000b1",
        externalAccountId: "x",
      },
    })

  it("Q2a double submit before the first resolves", async () => {
    bankQueue.push(hold())
    await openForm()
    await fillAch()
    await act(async () => {
      fireEvent.submit(document.querySelector("form")!)
      fireEvent.submit(document.querySelector("form")!)
    })
    await flush()
    expect(new Set(ids()).size).toBe(1)
    expect(posts().length).toBe(1)
  })

  it("Q2b retry after outcome_unknown reuses the id; Q2c retry after a network error too", async () => {
    bankQueue.push(
      () => json(502, { error: "outcome_unknown" }),
      () => {
        throw new TypeError("network")
      },
      created,
    )
    await openForm()
    await fillAch()
    await submit()
    await flush()
    await submit()
    await flush()
    await submit()
    await flush()
    expect(new Set(ids()).size).toBe(1)
  })

  it("Q2d edit then submit is a new id; edit back to the first body: which id?", async () => {
    bankQueue.push(() => json(502, { error: "outcome_unknown" }))
    await openForm()
    await fillAch("123456789012")
    await submit()
    await flush()
    await type("accountNumber", "999999999999")
    await submit()
    await flush()
    await type("accountNumber", "123456789012")
    await submit()
    await flush()
    const byBody = new Map<string, Set<string>>()
    for (const p of posts()) {
      const { clientRequestId, ...rest } = p.body as {
        clientRequestId: string
      }
      const k = JSON.stringify(rest)
      if (!byBody.has(k)) byBody.set(k, new Set())
      byBody.get(k)!.add(clientRequestId)
    }
    const byId = new Map<string, Set<string>>()
    for (const p of posts()) {
      const { clientRequestId, ...rest } = p.body as {
        clientRequestId: string
      }
      if (!byId.has(clientRequestId)) byId.set(clientRequestId, new Set())
      byId.get(clientRequestId)!.add(JSON.stringify(rest))
    }
    expect([...byId.values()].every((s) => s.size === 1)).toBe(true)
  })

  it("Q2e outcome_unknown, then back, ACH again, same details: the id is lost", async () => {
    bankQueue.push(() => json(502, { error: "outcome_unknown" }))
    await openForm()
    await fillAch()
    await submit()
    await flush()
    await back()
    await chooseRail("ach")
    await fillAch()
    await submit()
    await flush()
    // Whatever ids were used, no id ever went out with two bodies (residual
    // R5: the id itself is not kept across Cancel or a remount).
    const bodiesPerId = new Map<string, Set<string>>()
    for (const p of posts()) {
      const { clientRequestId, ...rest } = p.body as {
        clientRequestId: string
      }
      const set = bodiesPerId.get(clientRequestId) ?? new Set<string>()
      set.add(JSON.stringify(rest))
      bodiesPerId.set(clientRequestId, set)
    }
    expect(posts().length).toBe(2)
    expect([...bodiesPerId.values()].every((b) => b.size === 1)).toBe(true)
  })

  it("Q2f remount mid-submission (wallet away and back while the POST is held)", async () => {
    bankQueue.push(hold(), () => json(502, { error: "outcome_unknown" }))
    await openForm()
    await fillAch()
    await submit()
    await flush()
    await act(async () => setWallet(null))
    await flush()
    await act(async () => setWallet(A))
    await flush()
    await releaseHeld(json(502, { error: "outcome_unknown" }))
    // the bank-account form (the amount step is a form too)
    const formShown = !!document.querySelector('[name="streetLine1"]')
    if (!formShown) await openAdd()
    await fillAch()
    await submit()
    await flush()
    // Whatever ids were used, no id ever went out with two bodies (residual
    // R5: the id itself is not kept across Cancel or a remount).
    const bodiesPerId = new Map<string, Set<string>>()
    for (const p of posts()) {
      const { clientRequestId, ...rest } = p.body as {
        clientRequestId: string
      }
      const set = bodiesPerId.get(clientRequestId) ?? new Set<string>()
      set.add(JSON.stringify(rest))
      bodiesPerId.set(clientRequestId, set)
    }
    expect(posts().length).toBe(2)
    expect([...bodiesPerId.values()].every((b) => b.size === 1)).toBe(true)
  })
  it("Q2g remount while the first POST is still held, then submit again", async () => {
    bankQueue.push(hold())
    await openForm()
    await fillAch()
    await submit()
    await flush()
    await act(async () => setWallet(null))
    await flush()
    await act(async () => setWallet(A))
    await flush()
    if (!document.querySelector('[name="streetLine1"]')) await openAdd()
    await fillAch()
    // D-R2: the remounted form shows the pending POST of this wallet.
    const btn = Array.from(document.querySelectorAll("button")).find(
      (b) => b.getAttribute("type") === "submit",
    ) as HTMLButtonElement
    expect(btn.textContent).toBe("bank.accounts.form.saving")
    expect(btn.disabled).toBe(true)
    await submit()
    await flush()
    expect(posts().length).toBe(1)
  })
})

describe("rail switches (E2E-1)", () => {
  beforeEach(() => {
    bankQueue.length = 0
    bankQueue.push(() =>
      json(201, {
        bankAccount: {
          id: "00000000-0000-4000-8000-0000000000b1",
          externalAccountId: "x",
        },
      }),
    )
  })
  const fillSepa = async (bankName?: string) => {
    await type("iban", "DE89370400440532013000")
    await type("bic", "COBADEFFXXX")
    if (bankName !== undefined) await type("bankName", bankName)
    await type("streetLine1", "Hauptstrasse 1")
    await type("city", "Berlin")
    await type("postalCode", "10115")
    await type("country", "DEU")
  }
  // The rail is its own step now: switching is back to the rail choice, then the other rail.
  const pick = async (rail: "ach" | "sepa") => {
    if (document.querySelector('[name="streetLine1"]')) await back()
    await chooseRail(rail)
  }
  const fieldErrors = () =>
    Array.from(document.querySelectorAll("[data-field-error]")).map(
      (e) => e.textContent ?? "",
    )
  const onlySepaKeys = () => {
    expect(posts()).toHaveLength(1)
    const body = posts()[0]!.body as Record<string, unknown>
    expect(Object.keys(body).sort()).toEqual(
      ["address", "authorization", "bic", "clientRequestId", "iban", "rail"]
        .concat("bankName" in body ? ["bankName"] : [])
        .sort(),
    )
    expect(body.rail).toBe("sepa")
  }

  it("ACH -> SEPA with bank name empty submits one SEPA POST", async () => {
    await openForm()
    await pick("sepa")
    await fillSepa()
    await submit()
    await flush()
    expect(fieldErrors()).toEqual([])
    onlySepaKeys()
  })

  it("ACH -> SEPA with bank name filled submits one SEPA POST", async () => {
    await openForm()
    await pick("sepa")
    await fillSepa("Commerzbank")
    await submit()
    await flush()
    expect(fieldErrors()).toEqual([])
    onlySepaKeys()
    expect((posts()[0]!.body as { bankName?: string }).bankName).toBe(
      "Commerzbank",
    )
  })

  it("SEPA -> ACH -> SEPA submits one SEPA POST", async () => {
    await openForm()
    await pick("sepa")
    await pick("ach")
    await pick("sepa")
    await fillSepa()
    await submit()
    await flush()
    expect(fieldErrors()).toEqual([])
    onlySepaKeys()
  })

  it("ACH -> SEPA -> ACH submits one ACH POST with only ACH keys", async () => {
    await openForm()
    await pick("sepa")
    await pick("ach")
    await fillAch()
    await type("country", "USA")
    await submit()
    await flush()
    expect(fieldErrors()).toEqual([])
    expect(posts()).toHaveLength(1)
    const body = posts()[0]!.body as Record<string, unknown>
    expect(Object.keys(body).sort()).toEqual(
      [
        "accountNumber",
        "address",
        "authorization",
        "bankName",
        "checkingOrSavings",
        "clientRequestId",
        "rail",
        "routingNumber",
      ].sort(),
    )
  })

  it("a refused submit always shows a translated message on a visible field", async () => {
    await openForm()
    await pick("sepa")
    await type("iban", "not-an-iban")
    await submit()
    await flush()
    expect(posts()).toHaveLength(0)
    const errors = fieldErrors()
    expect(errors.length).toBeGreaterThan(0)
    // The form-level summary shows on every refused submit.
    expect(document.body.textContent).toContain(
      "bank.accounts.form.error.summary",
    )
    // The test i18n returns keys: every message is one of ours.
    expect(
      errors.every((e) => e.startsWith("onramp:bank.accounts.form.error.")),
    ).toBe(true)
  })
})

describe("address dropdowns (round 9)", () => {
  beforeEach(() => {
    bankQueue.length = 0
    bankQueue.push(() =>
      json(201, {
        bankAccount: {
          id: "00000000-0000-4000-8000-0000000000b1",
          externalAccountId: "x",
        },
      }),
    )
  })
  // The rail is its own step now: switching is back to the rail choice, then the other rail.
  const pick = async (rail: "ach" | "sepa") => {
    if (document.querySelector('[name="streetLine1"]')) await back()
    await chooseRail(rail)
  }
  const selectValue = (name: string) =>
    (document.querySelector(`select[name="${name}"]`) as HTMLSelectElement)
      .value

  it("SEPA preselects the address country from the IBAN", async () => {
    await openForm()
    await pick("sepa")
    expect(selectValue("country")).toBe("")
    await type("iban", "DE89370400440532013000")
    expect(selectValue("country")).toBe("DEU")
    await type("iban", "NL91ABNA0417164300")
    expect(selectValue("country")).toBe("NLD")
  })

  it("a country the user picked is never overwritten by the IBAN", async () => {
    await openForm()
    await pick("sepa")
    await type("country", "FRA")
    await type("iban", "DE89370400440532013000")
    expect(selectValue("country")).toBe("FRA")
  })

  it("submit sends the codes, not the names", async () => {
    await openForm()
    await pick("sepa")
    await type("iban", "DE89370400440532013000")
    await type("bic", "COBADEFFXXX")
    await type("streetLine1", "Hauptstrasse 1")
    await type("city", "Berlin")
    await type("postalCode", "10115")
    await type("country", "FRA")
    await submit()
    await flush()
    expect(posts()).toHaveLength(1)
    const body = posts()[0]!.body as { address: { country: string } }
    expect(body.address.country).toBe("FRA")
  })

  it("ACH: the state dropdown sends the USPS code", async () => {
    await openForm()
    expect(selectValue("country")).toBe("USA")
    await fillAch()
    await type("state", "CA")
    await submit()
    await flush()
    const body = posts()[0]!.body as {
      address: { country: string; state: string }
    }
    expect(body.address).toMatchObject({ country: "USA", state: "CA" })
  })
})

describe("USD accounts outside the US and the address refusals (#157)", () => {
  const created = () =>
    json(201, {
      bankAccount: {
        id: "00000000-0000-4000-8000-0000000000b1",
        externalAccountId: "x",
      },
    })
  const fieldErrors = () =>
    Array.from(document.querySelectorAll("[data-field-error]")).map(
      (e) => e.textContent ?? "",
    )
  const text = () => document.body.textContent ?? ""
  // Everything but the state and the postal code, the country picked by hand.
  const fillBase = async (country: string) => {
    await type("bankName", "Review Bank")
    await type("accountNumber", "123456789012")
    await type("routingNumber", "021000021")
    await type("streetLine1", "1 Main St")
    await type("city", "Abu Dhabi")
    await type("country", country)
  }
  const addressOfFirstPost = () =>
    (posts()[0]!.body as { address: Record<string, unknown> }).address

  beforeEach(() => {
    bankQueue.length = 0
    bankQueue.push(created)
    direction = "deposit"
  })

  it("a UAE address with no state and no postal code sends neither key", async () => {
    await openForm()
    await fillBase("ARE")
    await submit()
    await flush()
    expect(fieldErrors()).toEqual([])
    expect(posts()).toHaveLength(1)
    expect(addressOfFirstPost()).toEqual({
      streetLine1: "1 Main St",
      city: "Abu Dhabi",
      country: "ARE",
    })
  })

  it("with a state code and a postal code it sends both, the code in capitals", async () => {
    await openForm()
    await fillBase("ARE")
    await type("state", "az")
    await type("postalCode", "00000")
    await submit()
    await flush()
    expect(addressOfFirstPost()).toMatchObject({
      state: "AZ",
      postalCode: "00000",
    })
  })

  it("a US address without a postal code sends nothing", async () => {
    await openForm()
    await fillBase("USA")
    await type("state", "NY")
    await submit()
    await flush()
    expect(posts()).toHaveLength(0)
    expect(fieldErrors()).toContain("onramp:bank.accounts.form.error.text")
  })

  it("a street line over 35 characters sends nothing and says so", async () => {
    await openForm()
    await fillBase("ARE")
    await type("streetLine1", "1".repeat(36))
    await submit()
    await flush()
    expect(posts()).toHaveLength(0)
    expect(fieldErrors()).toContain("onramp:bank.accounts.form.error.street")
  })

  it("422 bank_address_invalid: the address copy; the same body keeps its id; the corrected form is a new id; a repeat of the refusal is 'contact support'", async () => {
    bankQueue.length = 0
    bankQueue.push(() => json(422, { error: "bank_address_invalid" }))
    await openForm()
    await fillBase("ARE")
    await submit()
    await flush()
    expect(text()).toContain("bank.accounts.error.addressInvalid")
    // the same body again: the same id, still the address copy
    await submit()
    await flush()
    expect(new Set(ids()).size).toBe(1)
    expect(text()).toContain("bank.accounts.error.addressInvalid")
    expect(text()).not.toContain("bank.accounts.error.contactSupport")
    // the corrected address is a new submission, a new id
    await type("city", "Dubai")
    await submit()
    await flush()
    expect(new Set(ids()).size).toBe(2)
    // Bridge still refuses (it may treat it as the same account): contact support
    expect(text()).toContain("bank.accounts.error.contactSupport")
    expect(text()).not.toContain("bank.accounts.error.addressInvalid")
  })

  it("an account listed as address_invalid is shown with its copy, never offered for a cash-out, and can be removed", () => {
    const account = {
      id: "00000000-0000-4000-8000-0000000000b1",
      externalAccountId: "x",
      status: "address_invalid" as const,
      currency: "usd" as const,
      accountType: "us" as const,
      last4: "1234",
      bankName: "Review Bank",
    }
    const { container } = render(
      <BankAccountPicker
        accounts={[account]}
        selectedId={undefined}
        onSelect={() => {}}
        onAdd={() => {}}
        onRemove={() => {}}
        isRemoving={false}
        notices={[]}
        onContinue={() => {}}
      />,
    )
    expect(container.textContent).toContain(
      "bank.accounts.row.status.address_invalid",
    )
    expect(container.querySelector('[data-option="Review Bank"]')).toBeNull()
    const cont = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === "bank.flow.continue",
    ) as HTMLButtonElement
    expect(cont.disabled).toBe(true)
    // Remove is the one action offered for it
    expect(
      Array.from(container.querySelectorAll("button")).some(
        (b) => b.textContent === "bank.accounts.remove",
      ),
    ).toBe(true)
  })
})
