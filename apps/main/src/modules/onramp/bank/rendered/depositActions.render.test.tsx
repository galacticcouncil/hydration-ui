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
class FakeEthSigner {
  __eth = true
  constructor(public address: string) {}
  // A removal needs the wallet's signature; this wallet gives it at once.
  signMessage() {
    return Promise.resolve(`0x${"11".repeat(65)}`)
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

import onrampCopy from "@/i18n/locales/en/onramp.json"
import { BankFlow } from "@/modules/onramp/bank/components/BankFlow"
import {
  buildFixtureOnboarding,
  FIXTURE_BANK_ACCOUNTS,
  FIXTURE_DEPOSIT_HISTORY,
} from "@/modules/onramp/bank/config/fixtures"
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

const usdReady = (tag: string) => ({
  currency: "usd",
  status: "ready",
  onrampAvailable: true,
  retryAllowed: false,
  instructions: {
    accountNumber: `ACCT-${tag}`,
    routingNumber: `ROUT-${tag}`,
    bankName: `BANK-${tag}`,
    beneficiaryName: `BENE-${tag}`,
    paymentRails: ["ach_push"],
  },
  minimumDeposit: "1000000",
})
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
const delQueue: Answer[] = []
let depositsAnswer: unknown = { deposits: [], unattributed: [] }
let bankList: unknown = { bankAccounts: [] }
let held: { resolve: (r: Response) => void; wallet: string | null }[] = []
let onrampRequestAnswer: Answer | null = null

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
      return json(200, depositsAnswer)
    case "GET /v1/onramp/accounts": {
      const q = onrampQueue[wallet]!
      const next = q.length > 1 ? q.shift()! : q[0]!
      const r = next()
      if (r instanceof Promise) held[held.length - 1]!.wallet = wallet
      return r
    }
    case "GET /v1/bank-accounts":
      return json(200, bankList)
    case "POST /v1/bank-accounts": {
      const next = bankQueue.length > 1 ? bankQueue.shift()! : bankQueue[0]!
      return next()
    }
    default:
      if (method === "POST" && path.endsWith("/removal-challenge"))
        return json(200, { nonce: `0x${"22".repeat(32)}`, message: "remove" })
      if (method === "DELETE" && path.startsWith("/v1/bank-accounts/")) {
        const next = delQueue.length > 1 ? delQueue.shift()! : delQueue[0]!
        return next()
      }
      if (
        method === "POST" &&
        /^\/v1\/onramp\/accounts\/(usd|eur)\/retry$/.test(path)
      )
        return json(202, { account: view(path.split("/")[4]!, "preparing") })
      break
    case "POST /v1/onramp/accounts":
      if (onrampRequestAnswer) return onrampRequestAnswer()
      return json(202, { account: view(body.currency, "preparing") })
  }
  return json(404, { error: "not_found" })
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
// A read can start only after the previous one settled and re-rendered (the
// onboarding read, then the on-ramp read), so "settled" is checked again after
// a macrotask until it holds twice in a row (a loaded run opened that gap).
const flush = async () => {
  const settled = () =>
    queryClient.isFetching() + queryClient.isMutating() === held.length
  for (let stable = 0; stable < 2; ) {
    await act(async () => {
      await waitFor(() => expect(settled()).toBe(true))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    stable = settled() ? stable + 1 : 0
  }
}
let direction: "deposit" | "withdraw" = "deposit"
const app = () => (
  <QueryClientProvider client={queryClient}>
    <BankFlow direction={direction} />
  </QueryClientProvider>
)
const pickCurrency = (c: "usd" | "eur") =>
  act(async () => {
    fireEvent.click(document.querySelector(`[data-toggle-item="${c}"]`)!)
  })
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
  held = []
  logs.length = 0
  for (const k of Object.keys(onrampQueue)) delete onrampQueue[k]
  onrampRequestAnswer = null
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

const clickText = (text: string) =>
  act(async () => {
    const b = Array.from(document.querySelectorAll("button")).find(
      (x) => x.textContent === text,
    )
    if (!b) throw new Error(`no button ${text}`)
    fireEvent.click(b)
  })
const buttons = () =>
  Array.from(document.querySelectorAll("button")).map((b) => b.textContent)
const alerts = () =>
  Array.from(document.querySelectorAll("[data-alert]")).map(
    (a) => a.textContent,
  )

describe("Q6 deposit history, builder's own fixture", () => {
  it("H1 renders FIXTURE_DEPOSIT_HISTORY", async () => {
    depositsAnswer = FIXTURE_DEPOSIT_HISTORY
    signIn(A)
    onrampQueue[A] = [
      () =>
        json(200, { accounts: [usdReady("A1"), view("eur", "not_requested")] }),
    ]
    setWallet(A)
    render(app())
    await flush()
    // Figma D06 -> Transfer step: the history is one step after the details.
    await clickText("bank.deposit.viewDeposits")
    await flush()
    const text = document.body.textContent ?? ""
    // the funds_scheduled entry (f5): status checking, receivedAt null
    const spans = Array.from(document.querySelectorAll("span")).map(
      (s) => s.textContent ?? "",
    )
    const i = spans.findIndex((t) =>
      t.includes("bank.history.detail.funds_scheduled"),
    )
    const f5 = JSON.stringify(spans.slice(Math.max(0, i - 4), i + 1))
    expect(f5).not.toContain("receivedUsd")
    expect(f5).toContain("transferUsd")
    const j = spans.findIndex((t) => t === "Received by Bridge")
    expect(JSON.stringify(spans.slice(j, j + 3))).toContain("receivedUsd")
    expect(text).not.toContain("90.00")
  })
})

describe("Q4 remove", () => {
  beforeEach(() => {
    delQueue.length = 0
    bankList = FIXTURE_BANK_ACCOUNTS
    depositsAnswer = { deposits: [], unattributed: [] }
  })
  // Figma W01 -> W02: the amount step's destination row opens the accounts.
  const open = async () => {
    direction = "withdraw"
    signIn(A)
    setWallet(A)
    render(app())
    await flush()
    await act(async () => {
      fireEvent.click(
        document.querySelector(
          '[data-option="bank.cashOut.form.destination"]',
        )!,
      )
    })
    await flush()
  }
  // Figma W02: the saved accounts are rows and adding is a row too; the
  // footer's Continue (to the cash-out) stays the screen's primary action.
  const continueButton = () =>
    Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent === "bank.flow.continue",
    ) as HTMLButtonElement | undefined
  it("with no bank account, adding one is the only action (Continue disabled)", async () => {
    bankList = { bankAccounts: [] }
    await open()
    expect(
      document.querySelector('[data-option="bank.accounts.add"]'),
    ).not.toBeNull()
    expect(buttons()).not.toContain("bank.accounts.addAnother")
    expect(continueButton()?.disabled).toBe(true)
  })

  it("with an account listed, it is selected, Continue is primary and 'Add another bank account' is a row", async () => {
    await open()
    expect(
      document.querySelector('[data-option="bank.accounts.addAnother"]'),
    ).not.toBeNull()
    expect(buttons()).not.toContain("bank.accounts.add")
    expect(
      document
        .querySelector('[data-option="<placeholder bank>"]')
        ?.getAttribute("data-active"),
    ).toBe("1")
    expect(continueButton()?.disabled).toBe(false)
    expect(continueButton()?.getAttribute("data-variant")).toBe("primary")
  })

  it("R1 the row stays until the server answers; 202 reads removing; list re-read", async () => {
    delQueue.push(hold())
    await open()
    expect(document.body.textContent).toContain("1234")
    await clickText("bank.accounts.remove")
    await clickText("bank.accounts.removeConfirm.confirm")
    await flush()
    expect(alerts()).toContain("bank.accounts.removeConfirmInWallet")
    // While the DELETE is held the row stays and remove is disabled.
    expect(document.body.textContent ?? "").toContain("1234")
    expect(
      (
        Array.from(document.querySelectorAll("button")).find(
          (b) => b.textContent === "bank.accounts.remove",
        ) as HTMLButtonElement
      ).disabled,
    ).toBe(true)
    const listsBefore = sent.filter(
      (s) => s.method === "GET" && s.path === "/v1/bank-accounts",
    ).length
    bankList = { bankAccounts: [] }
    await releaseHeld(
      json(202, {
        status: "deactivation_pending",
        bankAccount: {
          id: "00000000-0000-4000-8000-0000000000b1",
          state: "revoked",
        },
      }),
    )
    const listsAfter = sent.filter(
      (s) => s.method === "GET" && s.path === "/v1/bank-accounts",
    ).length
    expect(alerts()).toContain("bank.accounts.removeResult.removing")
    expect(listsAfter - listsBefore).toBe(1)
    // The row is gone only from the re-read list.
    expect(document.body.textContent ?? "").not.toContain("1234")
  })
  it("R2 ramp_in_flight: try later, no automatic second DELETE", async () => {
    delQueue.push(() =>
      json(409, {
        error: "ramp_in_flight",
        ramp: { id: "00000000-0000-4000-8000-0000000000d1" },
        validUntil: "2026-10-22T12:30:00.000Z",
        retryAfter: "2026-10-22T12:30:00.000Z",
      }),
    )
    await open()
    await clickText("bank.accounts.remove")
    await clickText("bank.accounts.removeConfirm.confirm")
    await flush()
    vi.useFakeTimers()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_600_000)
    })
    vi.useRealTimers()
    expect(alerts()).toContain("bank.accounts.removeResult.inFlight")
    expect(sent.filter((s) => s.method === "DELETE").length).toBe(1)
    expect(document.body.textContent ?? "").toContain("1234")
  })
  it("R3 a 200 with an unknown status is not read as removed", async () => {
    delQueue.push(() =>
      json(200, {
        status: "weird",
        bankAccount: { id: "00000000-0000-4000-8000-0000000000b1", state: "x" },
      }),
    )
    await open()
    await clickText("bank.accounts.remove")
    await clickText("bank.accounts.removeConfirm.confirm")
    await flush()
    expect(alerts()).toContain("bank.accounts.removeResult.unknown")
    expect(alerts()).not.toContain("bank.accounts.removeResult.removed")
  })
})

// A confirm before a saved bank account is removed. The menu item opens it;
// only its confirm button sends the DELETE, once, for the account whose menu
// opened it. The stub draws the dialog's X, Escape and an outside click as
// three controls; the real kit (Radix) reports each as onOpenChange(false).
describe("Q4b remove asks first", () => {
  const SECOND = {
    id: "00000000-0000-4000-8000-0000000000b2",
    externalAccountId: "ea_synthetic_second",
    status: "active",
    currency: "eur",
    accountType: "iban",
    last4: "9876",
    bankName: "<placeholder bank 2>",
  }
  const UNREAD = {
    id: "00000000-0000-4000-8000-0000000000b3",
    externalAccountId: "ea_synthetic_unread",
    status: "unknown",
    currency: null,
    accountType: null,
    last4: "4321",
    bankName: "<placeholder bank 3>",
  }
  const FIRST = FIXTURE_BANK_ACCOUNTS.bankAccounts[0]!
  beforeEach(() => {
    delQueue.length = 0
    delQueue.push(() =>
      json(200, {
        status: "deactivated",
        bankAccount: { id: FIRST.id, state: "revoked" },
      }),
    )
    bankList = { bankAccounts: [FIRST, SECOND] }
    depositsAnswer = { deposits: [], unattributed: [] }
  })
  const open = async () => {
    direction = "withdraw"
    signIn(A)
    setWallet(A)
    render(app())
    await flush()
    await act(async () => {
      fireEvent.click(
        document.querySelector(
          '[data-option="bank.cashOut.form.destination"]',
        )!,
      )
    })
    await flush()
  }
  const dialog = () => document.querySelector("[data-dialog]")
  const deletes = () =>
    sent.filter((s) => s.method === "DELETE").map((s) => s.path)
  // The menu item of the row at `index` (saved rows first, then the others).
  const removeItem = (index: number) =>
    Array.from(document.querySelectorAll("button")).filter(
      (b) => b.textContent === "bank.accounts.remove",
    )[index] as HTMLButtonElement
  const openConfirm = async (index: number) => {
    await act(async () => {
      fireEvent.click(removeItem(index))
    })
    expect(dialog()).not.toBeNull()
  }
  const inDialog = (label: string) =>
    Array.from(dialog()?.querySelectorAll("button") ?? []).find(
      (b) => b.textContent === label,
    ) as HTMLButtonElement | undefined
  const confirm = () => inDialog("bank.accounts.removeConfirm.confirm")
  const listText = () =>
    Array.from(document.querySelectorAll("[data-option]")).map((o) =>
      o.getAttribute("data-option"),
    )

  it("C1 the menu item only opens the confirm; its button sends one DELETE for that account", async () => {
    await open()
    await openConfirm(0)
    await flush()
    expect(deletes()).toEqual([])
    expect(dialog()?.textContent).toContain("bank.accounts.removeConfirm.title")
    expect(dialog()?.textContent).toContain(
      "bank.accounts.removeConfirm.description",
    )
    expect(confirm()?.getAttribute("data-variant")).toBe("danger")
    expect(inDialog("common:cancel")).toBeDefined()
    await act(async () => {
      fireEvent.click(confirm()!)
    })
    await flush()
    expect(deletes()).toEqual([`/v1/bank-accounts/${FIRST.id}`])
    expect(dialog()).toBeNull()
    // The answer, not the confirm, says what happened.
    expect(alerts()).toContain("bank.accounts.removeResult.removed")
  })

  it.each([
    ["Cancel", () => inDialog("common:cancel")!],
    ["the X", () => dialog()!.querySelector("[data-dialog-close]")!],
    [
      "an outside click",
      () => dialog()!.querySelector("[data-dialog-outside]")!,
    ],
  ])(
    "C2 %s closes the confirm and sends nothing; the list is unchanged",
    async (_name, target) => {
      await open()
      const before = listText()
      await openConfirm(0)
      await act(async () => {
        fireEvent.click(target())
      })
      await flush()
      expect(dialog()).toBeNull()
      expect(deletes()).toEqual([])
      expect(listText()).toEqual(before)
      expect(alerts()).toEqual([])
    },
  )

  it("C2 Escape closes the confirm and sends nothing", async () => {
    await open()
    const before = listText()
    await openConfirm(0)
    await act(async () => {
      fireEvent.keyDown(confirm()!, { key: "Escape" })
    })
    await flush()
    expect(dialog()).toBeNull()
    expect(deletes()).toEqual([])
    expect(listText()).toEqual(before)
  })

  it.each([0, 1])(
    "C3 two rows: the confirm opened from row %i removes that row's account, never the other",
    async (index) => {
      await open()
      await openConfirm(index)
      await act(async () => {
        fireEvent.click(confirm()!)
      })
      await flush()
      expect(deletes()).toEqual([
        `/v1/bank-accounts/${[FIRST, SECOND][index]!.id}`,
      ])
    },
  )

  it("C4 a double click on the confirm sends one DELETE (two events, then two in one tick)", async () => {
    delQueue.length = 0
    delQueue.push(hold())
    await open()
    await openConfirm(0)
    const button = confirm()!
    await act(async () => {
      fireEvent.click(button)
    })
    await act(async () => {
      fireEvent.click(button)
    })
    await flush()
    expect(deletes()).toEqual([`/v1/bank-accounts/${FIRST.id}`])
    await releaseHeld(
      json(200, {
        status: "deactivated",
        bankAccount: { id: FIRST.id, state: "revoked" },
      }),
    )
    sent.length = 0
    await openConfirm(1)
    const second = confirm()!
    await act(async () => {
      fireEvent.click(second)
      fireEvent.click(second)
    })
    await flush()
    expect(deletes()).toEqual([`/v1/bank-accounts/${SECOND.id}`])
  })

  it("C5 while a remove is in flight no confirm can send: the menu items and a confirm left open are disabled", async () => {
    delQueue.length = 0
    delQueue.push(hold())
    await open()
    // Two confirms open at once is a stub-only state (the real dialog is
    // modal); it stands for any confirm on screen while a remove is in flight.
    await openConfirm(1)
    await openConfirm(0)
    const confirms = () =>
      Array.from(document.querySelectorAll("[data-dialog] button")).filter(
        (b) => b.textContent === "bank.accounts.removeConfirm.confirm",
      ) as HTMLButtonElement[]
    expect(confirms().length).toBe(2)
    // In DOM order: FIRST's confirm, then SECOND's.
    await act(async () => {
      fireEvent.click(confirms()[0]!)
    })
    await flush()
    expect(deletes()).toEqual([`/v1/bank-accounts/${FIRST.id}`])
    // FIRST's confirm closed; SECOND's is still open, and disabled.
    expect(confirms().length).toBe(1)
    expect(confirms()[0]!.disabled).toBe(true)
    expect(removeItem(0).disabled).toBe(true)
    expect(removeItem(1).disabled).toBe(true)
    await act(async () => {
      fireEvent.click(confirms()[0]!)
    })
    await flush()
    expect(deletes()).toEqual([`/v1/bank-accounts/${FIRST.id}`])
  })

  it("C6 the list re-reads and reorders while the confirm is open: it still names and removes the same account", async () => {
    await open()
    await openConfirm(0)
    expect(dialog()?.querySelector("[data-remove-name]")?.textContent).toBe(
      FIRST.bankName,
    )
    bankList = { bankAccounts: [SECOND, FIRST] }
    await act(async () => {
      await queryClient.invalidateQueries()
    })
    await flush()
    expect(listText().slice(0, 2)).toEqual([SECOND.bankName, FIRST.bankName])
    expect(dialog()).not.toBeNull()
    expect(dialog()?.querySelector("[data-remove-name]")?.textContent).toBe(
      FIRST.bankName,
    )
    await act(async () => {
      fireEvent.click(confirm()!)
    })
    await flush()
    expect(deletes()).toEqual([`/v1/bank-accounts/${FIRST.id}`])
  })

  it("C6c two other rows reorder while the confirm is open: it still names and removes the same account", async () => {
    const OTHER = {
      ...SECOND,
      id: "00000000-0000-4000-8000-0000000000b4",
      status: "inactive",
    }
    const name = (a: typeof UNREAD | typeof OTHER) =>
      `bank.accounts.row.status.${a.status}`
    bankList = { bankAccounts: [UNREAD, OTHER] }
    await open()
    await openConfirm(0)
    expect(dialog()?.querySelector("[data-remove-name]")?.textContent).toBe(
      name(UNREAD),
    )
    bankList = { bankAccounts: [OTHER, UNREAD] }
    await act(async () => {
      await queryClient.invalidateQueries()
    })
    await flush()
    const titles = () =>
      Array.from(document.querySelectorAll("span"))
        .filter((s) => !s.closest("[data-dialog]"))
        .map((s) => s.textContent)
        .filter((t) => t?.startsWith("bank.accounts.row.status."))
    expect(titles()).toEqual([name(OTHER), name(UNREAD)])
    expect(dialog()).not.toBeNull()
    expect(dialog()?.querySelector("[data-remove-name]")?.textContent).toBe(
      name(UNREAD),
    )
    await act(async () => {
      fireEvent.click(confirm()!)
    })
    await flush()
    expect(deletes()).toEqual([`/v1/bank-accounts/${UNREAD.id}`])
  })

  it("C6b a re-read that takes the account out of the saved rows closes its confirm; nothing is sent", async () => {
    await open()
    await openConfirm(0)
    bankList = { bankAccounts: [SECOND, { ...FIRST, status: "inactive" }] }
    await act(async () => {
      await queryClient.invalidateQueries()
    })
    await flush()
    expect(dialog()).toBeNull()
    expect(deletes()).toEqual([])
  })

  // The confirm shows the row's own text: one value feeds both.
  const shown = () => ({
    name: dialog()?.querySelector("[data-remove-name]")?.textContent ?? null,
    detail:
      dialog()?.querySelector("[data-remove-detail]")?.textContent ?? null,
  })
  const spans = () =>
    Array.from(document.querySelectorAll("span"))
      .filter((s) => !s.closest("[data-dialog]"))
      .map((s) => s.textContent)

  it("C7 the name in the confirm is the row's text: a saved row, title and line", async () => {
    await open()
    await openConfirm(1)
    const line = `bank.accounts.row.last4 {"last4":"9876"} · bank.accounts.row.currency.eur`
    expect(shown()).toEqual({ name: SECOND.bankName, detail: line })
    expect(listText()).toContain(SECOND.bankName)
    expect(spans()).toContain(line)
  })

  it("C7 a saved row without a bank name: the row's fallback title, nothing invented", async () => {
    bankList = { bankAccounts: [{ ...FIRST, bankName: null }] }
    await open()
    await openConfirm(0)
    const line = `bank.accounts.row.last4 {"last4":"1234"} · bank.accounts.row.currency.usd`
    expect(shown()).toEqual({
      name: "bank.accounts.row.status.active",
      detail: line,
    })
    expect(listText()).toContain("bank.accounts.row.status.active")
    expect(spans()).toContain(line)
  })

  it.each([
    [
      "an unknown read with digits and a bank name",
      UNREAD,
      "bank.accounts.row.status.unknown",
      `bank.accounts.row.last4 {"last4":"4321"} · <placeholder bank 3>`,
    ],
    [
      "an unknown read with nothing else",
      { ...UNREAD, last4: null, bankName: null },
      "bank.accounts.row.status.unknown",
      null,
    ],
    [
      "an inactive account",
      { ...SECOND, id: UNREAD.id, status: "inactive" },
      "bank.accounts.row.status.inactive",
      `bank.accounts.row.last4 {"last4":"9876"} · bank.accounts.row.currency.eur · <placeholder bank 2>`,
    ],
  ])(
    "C7 %s: the confirm shows what the row shows",
    async (_name, account, name, detail) => {
      bankList = { bankAccounts: [account] }
      await open()
      await openConfirm(0)
      expect(shown()).toEqual({ name, detail })
      expect(spans()).toContain(name)
      if (detail) expect(spans()).toContain(detail)
      await act(async () => {
        fireEvent.click(confirm()!)
      })
      await flush()
      expect(deletes()).toEqual([`/v1/bank-accounts/${account.id}`])
    },
  )

  // Back on the picker after the flow left it (signed in again when the
  // session ended), where a confirm that survived would show.
  const backToPicker = async () => {
    await act(async () => {
      signIn(A)
    })
    await flush()
    await waitFor(() =>
      expect(
        document.querySelector('[data-option="bank.cashOut.form.destination"]'),
      ).not.toBeNull(),
    )
    await act(async () => {
      fireEvent.click(
        document.querySelector(
          '[data-option="bank.cashOut.form.destination"]',
        )!,
      )
    })
    await flush()
    await waitFor(() => expect(removeItem(0)).toBeDefined())
  }
  const expectNoConfirm = () => {
    expect(dialog()).toBeNull()
    expect(
      Array.from(document.querySelectorAll("button")).some(
        (b) => b.textContent === "bank.accounts.removeConfirm.confirm",
      ),
    ).toBe(false)
    expect(deletes()).toEqual([])
  }

  it("C8 a wallet change while the confirm is open closes it and sends nothing", async () => {
    await open()
    await openConfirm(0)
    await act(async () => {
      setWallet(B)
    })
    await flush()
    expect(dialog()).toBeNull()
    await act(async () => {
      setWallet(A)
    })
    await flush()
    await backToPicker()
    expectNoConfirm()
  })

  it("C8 the session ending while the confirm is open closes it and sends nothing", async () => {
    await open()
    await openConfirm(0)
    await act(async () => {
      useHbrSessionStore.getState().clear()
    })
    await flush()
    expect(dialog()).toBeNull()
    await backToPicker()
    expectNoConfirm()
  })

  it("C8 leaving the picker while the confirm is open closes it and sends nothing", async () => {
    await open()
    await openConfirm(0)
    // Stub-only path (the real dialog blocks the page behind it).
    await act(async () => {
      fireEvent.click(document.querySelector("[data-header-back]")!)
    })
    await flush()
    expect(dialog()).toBeNull()
    expect(document.querySelector("input")).not.toBeNull()
    await backToPicker()
    expectNoConfirm()
  })

  it("C9 once per confirm, not once per row: after an answer, the same row's next confirm sends again", async () => {
    delQueue.length = 0
    delQueue.push(() =>
      json(409, {
        error: "ramp_in_flight",
        ramp: { id: "00000000-0000-4000-8000-0000000000d1" },
        validUntil: "2026-10-22T12:30:00.000Z",
        retryAfter: "2026-10-22T12:30:00.000Z",
      }),
    )
    await open()
    await openConfirm(0)
    await act(async () => {
      fireEvent.click(confirm()!)
    })
    await flush()
    expect(alerts()).toContain("bank.accounts.removeResult.inFlight")
    await openConfirm(0)
    await act(async () => {
      fireEvent.click(confirm()!)
    })
    await flush()
    expect(deletes()).toEqual([
      `/v1/bank-accounts/${FIRST.id}`,
      `/v1/bank-accounts/${FIRST.id}`,
    ])
  })
})

describe("Q5 retry lever", () => {
  beforeEach(() => {
    direction = "deposit"
    depositsAnswer = { deposits: [], unattributed: [] }
  })
  const show = async (usd: Record<string, unknown>) => {
    signIn(A)
    onrampQueue[A] = [
      () => json(200, { accounts: [usd, view("eur", "not_requested")] }),
    ]
    setWallet(A)
    render(app())
    await flush()
    return buttons()
  }
  it("V1 unknown status with retryAllowed true: re-arm shown, no request, Checking copy", async () => {
    const b = await show(view("usd", "brand_new", { retryAllowed: true }))
    expect(b).toContain("bank.deposit.retry")
    expect(b.some((x) => x?.startsWith("bank.deposit.request"))).toBe(false)
    expect(document.body.textContent ?? "").toContain(
      "bank.deposit.status.unknown.title",
    )
  })
  it("V2 refused with retryAllowed false: no re-arm", async () => {
    const b = await show(
      view("usd", "refused", { retryAllowed: false, reason: null }),
    )
    expect(b).not.toContain("bank.deposit.retry")
  })
  it("V3 preparing with retryAllowed true: re-arm shown", async () => {
    const b = await show(view("usd", "preparing", { retryAllowed: true }))
    expect(b).toContain("bank.deposit.retry")
  })
  it("V4 ready with retryAllowed true: re-arm shown beside the instructions", async () => {
    const b = await show({ ...usdReady("A1"), retryAllowed: true })
    expect(b).toContain("bank.deposit.retry")
    expect(document.body.textContent ?? "").toContain("ACCT-A1")
  })
  it("V5 re-arm double: tab away and back while the re-arm POST is pending", async () => {
    signIn(A)
    onrampQueue[A] = [
      () =>
        json(200, {
          accounts: [
            view("usd", "refused", { retryAllowed: true, reason: null }),
            view("eur", "not_requested"),
          ],
        }),
    ]
    setWallet(A)
    render(app())
    await flush()
    let release: (r: Response) => void = () => {}
    ;(
      globalThis.fetch as unknown as {
        mockImplementationOnce: (f: unknown) => void
      }
    ).mockImplementationOnce(async (url: string, init: RequestInit) => {
      sent.push({
        method: init.method ?? "GET",
        path: url.replace("https://hbr.test", ""),
        wallet: A,
      })
      return new Promise<Response>((r) => {
        held.push({ resolve: r, wallet: A })
        release = (res) => {
          held = held.filter((h) => h.resolve !== r)
          r(res)
        }
      })
    })
    await clickText("bank.deposit.retry")
    await flush()
    await pickCurrency("eur")
    await flush()
    await pickCurrency("usd")
    await flush()
    const visible = buttons().includes("bank.deposit.retry")
    const disabled = (
      Array.from(document.querySelectorAll("button")).find(
        (b) => b.textContent === "bank.deposit.retry",
      ) as HTMLButtonElement | undefined
    )?.disabled
    if (visible && !disabled) {
      await clickText("bank.deposit.retry")
      await flush()
    }
    release(json(202, { account: view("usd", "preparing") }))
    await flush()
    expect(sent.filter((s) => s.path.endsWith("/retry")).length).toBe(1)
  })
})

describe("E2E-4 a refused on-ramp request", () => {
  it("503 onramp_unavailable reads the request copy, with no claim about what happened", async () => {
    direction = "deposit"
    depositsAnswer = { deposits: [], unattributed: [] }
    onrampRequestAnswer = () => json(503, { error: "onramp_unavailable" })
    signIn(A)
    onrampQueue[A] = [
      () =>
        json(200, {
          accounts: [
            view("usd", "not_requested"),
            view("eur", "not_requested"),
          ],
        }),
    ]
    setWallet(A)
    render(app())
    await flush()
    // under a loaded full-suite run the first read can land after flush()
    await waitFor(() =>
      expect(
        buttons().find((b) => b?.startsWith("bank.deposit.request")),
      ).toBeDefined(),
    )
    const request = buttons().find((b) => b?.startsWith("bank.deposit.request"))
    await clickText(request!)
    await flush()
    expect(alerts()).toContain("bank.deposit.error.unavailable")
    const copy = onrampCopy as unknown as Record<string, string>
    expect(copy["bank.deposit.error.unavailable"]).toBe(
      "We could not set up your bank details right now. Try again later.",
    )
  })
})
