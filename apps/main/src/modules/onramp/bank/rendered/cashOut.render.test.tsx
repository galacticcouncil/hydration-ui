// @vitest-environment jsdom
/*
 * Cash-out, rendered end to end: the REAL BankFlow (withdraw) and the REAL
 * createTransaction pipeline (TransactionManager, ReviewMultiTransaction,
 * TransactionProvider, useWrapTransaction, useSignAndSubmit, the strict route
 * and its review components, toasts store). Replaced: the wallet (a stand-in
 * EthereumSigner whose prepared send follows a script and calls back as
 * EthereumSigner.sendPreparedTransaction does; that method is pinned in
 * packages/web3-connect), the UI kit, i18n, fetch (a scripted HBR), and the
 * pipeline's chain reads (fee estimate, payment info, nonce, alerts).
 */
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query"
import { defaultParseSearch } from "@tanstack/react-router"
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react"
import { useSyncExternalStore } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const h = vi.hoisted(() => {
  // Node's own (file-less) localStorage shadows jsdom's: a memory Storage, set
  // before the persisted toasts store is created, so its writes can be read.
  const data = new Map<string, string>()
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size
    },
    dump: () => JSON.stringify(Object.fromEntries(data)),
  }
  Object.defineProperty(globalThis, "localStorage", {
    value: storage,
    configurable: true,
  })
  return {
    storage,
    estimateFeeArgs: [] as unknown[],
    paymentInfoArgs: [] as unknown[],
    channel: [] as unknown[],
    // the EVM binding read: answered at once unless a test holds it
    bindingPending: false,
    last4: "6789" as string | null,
  }
})

// ---- wallet ---------------------------------------------------------------
type Step =
  | { kind: "refused" }
  | { kind: "rejected" }
  | { kind: "failed" }
  | { kind: "sent"; hash: string; receipt: "success" | "reverted" | "unknown" }
  | { kind: "hold" }
  | { kind: "repriced"; hash: string; newHash: string }

const A = "0x1111111111111111111111111111111111111111"
const wallet: {
  account: unknown
  signer: unknown
  listeners: Set<() => void>
} = { account: null, signer: null, listeners: new Set() }
let snapshot = { account: wallet.account, signer: wallet.signer }
const emit = () => {
  snapshot = { account: wallet.account, signer: wallet.signer }
  wallet.listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  wallet.listeners.add(l)
  return () => wallet.listeners.delete(l)
}

type Callbacks = {
  onPrompt: () => void
  onReceipt: (s: string) => void
  onSubmitted: (h: string) => void
  onSuccess: (r: unknown) => void
  onError: (m: string) => void
  onFinalized: (r: unknown) => void
}
class FakeEthSigner {
  __eth = true
  script: Step[] = []
  sent: unknown[] = []
  held: ((step: Step) => void) | null = null
  chainId = "0x3640e"
  getPermit = vi.fn()
  signAndSubmit = vi.fn()
  signAndSubmitDispatch = vi.fn()
  /**
   * The WETH check's reads (eth_getBalance, eth_gasPrice, eth_estimateGas by
   * calldata). null: every such read throws, as in all tests before HBR #158.
   */
  gasReads: {
    balance: bigint | "throw"
    gasPrice: bigint
    estimate: Record<string, bigint>
  } | null = null
  provider = {
    request: vi.fn(
      async ({ method, params }: { method: string; params?: unknown[] }) => {
        if (method === "eth_chainId") return this.chainId
        const g = this.gasReads
        if (g && method === "eth_getBalance") {
          if (g.balance === "throw") throw new Error("balance read failed")
          return `0x${g.balance.toString(16)}`
        }
        if (g && method === "eth_gasPrice")
          return `0x${g.gasPrice.toString(16)}`
        if (g && method === "eth_estimateGas") {
          const data = (params?.[0] as { data: string }).data
          const gas = g.estimate[data]
          if (gas === undefined) throw new Error("execution reverted")
          return `0x${gas.toString(16)}`
        }
        throw new Error(`unexpected ${method}`)
      },
    ),
  }
  constructor(public address: string) {}
  signMessage() {
    return new Promise<string>(() => {})
  }
  sendPreparedTransaction = vi.fn(async (prepared: unknown, o: Callbacks) => {
    this.sent.push(prepared)
    let step = this.script.shift() ?? { kind: "failed" }
    if (step.kind === "refused") {
      o.onError("refused")
      return { kind: "refused", reason: "estimate" }
    }
    o.onPrompt()
    if (step.kind === "hold")
      step = await new Promise<Step>((resolve) => (this.held = resolve))
    if (step.kind === "rejected" || step.kind === "failed") {
      o.onError(step.kind)
      return step.kind === "rejected"
        ? { kind: "rejected" }
        : { kind: "failed", code: null }
    }
    if (step.kind === "repriced") {
      o.onSubmitted(step.hash)
      ;(o as unknown as { onRepriced: (h: string) => void }).onRepriced(
        step.newHash,
      )
      o.onReceipt("success")
      o.onSuccess({ status: "success", blockNumber: 1n })
      ;(o as unknown as { onMined: (h: string, s: string) => void }).onMined(
        step.newHash,
        "success",
      )
      return { kind: "sent", hash: step.newHash, receipt: "success" }
    }
    if (step.kind !== "sent") throw new Error("bad script")
    o.onSubmitted(step.hash)
    o.onReceipt(step.receipt)
    if (step.receipt === "success")
      o.onSuccess({ status: "success", blockNumber: 1n })
    else o.onError("receipt")
    // as EthereumSigner.sendPreparedTransaction: mined only for an observed receipt
    if (step.receipt !== "unknown")
      (o as unknown as { onMined: (h: string, s: string) => void }).onMined(
        step.hash,
        step.receipt,
      )
    return { kind: "sent", hash: step.hash, receipt: step.receipt }
  })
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
  isPolkadotSigner: () => false,
  isSolanaSigner: () => false,
  isSuiSigner: () => false,
  isNearSigner: () => false,
  isZecSigner: () => false,
  useActiveMultisigConfig: () => null,
  requestNetworkSwitch: vi.fn(async () => undefined),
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
vi.mock("@galacticcouncil/ui/assets/images/ErrorStatus.webp", () => ({
  default: "",
}))
vi.mock("@galacticcouncil/ui/assets/images/SuccessStatus.webp", () => ({
  default: "",
}))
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

// ---- the pipeline's chain reads ---------------------------------------------
vi.mock("@/providers/rpcProvider", () => ({
  useRpcProvider: () => ({
    isFork: false,
    isReady: true,
    papi: {},
    papiClient: {},
  }),
}))
vi.mock("@/providers/assetsProvider", () => ({
  useAssets: () => ({
    native: { id: "0", decimals: 12 },
    getAsset: () => ({ id: "0", decimals: 12 }),
    getAssetWithFallback: () => ({ id: "0", decimals: 12, symbol: "HDX" }),
  }),
}))
vi.mock("@/modules/transactions/hooks/useEstimateFee", () => ({
  useEstimateFee: (tx: unknown) => {
    h.estimateFeeArgs.push(tx)
    return { data: undefined, isLoading: false, isError: false }
  },
}))
vi.mock("@/modules/transactions/hooks/useTransactionPaymentInfo", () => ({
  useTransactionPaymentInfo: (tx: unknown) => {
    h.paymentInfoArgs.push(tx)
    return { data: undefined, isLoading: false }
  },
}))
vi.mock("@/modules/transactions/hooks/useNonce", () => ({
  useNonce: () => ({ nonce: 3, isLoading: false, isUsingPermit: true }),
}))
vi.mock("@/modules/transactions/hooks/useTransactionAlerts", () => ({
  useTransactionAlerts: () => ({ alerts: [], flags: [], hasAlerts: false }),
  TransactionAlertFlag: {},
}))
vi.mock("@/modules/transactions/hooks/useIntentToasts", () => ({
  useIntentToasts: () => {},
}))
vi.mock("@/modules/transactions/hooks/useProcessTransactionToasts", () => ({
  useProcessTransactionToasts: () => {},
}))
vi.mock("@/hooks/useRouteBlock", () => ({ useRouteBlock: () => {} }))
vi.mock("@/api/balances", () => ({ MAX_WITHDRAW_ALL_QUERY_KEY: ["maxAll"] }))
vi.mock("@/api/aave", () => ({ AAVE_GAS_LIMIT: 0n }))
vi.mock("@/api/payments", () => ({
  useAccountFeePaymentAssetId: () => ({ data: undefined }),
}))
vi.mock("@/api/evm", async () => {
  const { queryOptions } = await import("@tanstack/react-query")
  return {
    weightToEvmFeeQuery: vi.fn(),
    evmAccountBindingQuery: (_rpc: unknown, address: string) =>
      queryOptions({
        queryKey: ["evm", "accountBinding", address],
        queryFn: () =>
          h.bindingPending
            ? new Promise<boolean>(() => {})
            : Promise.resolve(true),
      }),
  }
})
vi.mock("@/api/transaction", () => ({ paymentInfoQuery: vi.fn() }))
vi.mock("@/api/external/common", () => ({
  getParachainFeeAssetLocation: vi.fn(),
}))
vi.mock(
  "@/modules/transactions/review/ReviewTransactionJsonView/ReviewTransactionJsonView.utils",
  () => ({ decodeTx: vi.fn() }),
)
vi.mock("@/modules/transactions/review/ReviewTransactionJsonView", () => ({
  ReviewTransactionJsonView: () => <i>json-view</i>,
}))
vi.mock("@/modules/transactions/review/ReviewTransactionSummary", () => ({
  ReviewTransactionSummary: () => <i>summary</i>,
}))
vi.mock("@/modules/transactions/review/ReviewTransactionStatus", () => ({
  ReviewTransactionStatus: () => <i>non-strict-status</i>,
}))
vi.mock("@/modules/transactions/review/ReviewTransactionSubmitButton", () => ({
  ReviewTransactionSubmitButton: () => <i>non-strict-submit</i>,
}))
vi.mock(
  "@/modules/transactions/review/ReviewTransactionFeePaymentAssetModal",
  () => ({ ReviewTransactionFeePaymentAssetModal: () => null }),
)
vi.mock("@/modules/transactions/utils/near", () => ({}))
vi.mock("@/modules/transactions/utils/solana", () => ({}))
vi.mock("@/modules/transactions/utils/sui", () => ({}))
vi.mock("@/modules/transactions/utils/zec", () => ({}))
vi.mock("@/config/xcSwap", () => ({ XC_SWAP_CONFIG: {} }))

import { CallType } from "@galacticcouncil/xc-core"

import { QUOTE_REFRESH_MS } from "@/modules/onramp/bank/components/BankCashOut"
import { BankCashOutQuote } from "@/modules/onramp/bank/components/BankCashOutQuote"
import { BankFlow } from "@/modules/onramp/bank/components/BankFlow"
import { BankTransferHistory } from "@/modules/onramp/bank/components/BankTransferHistory"
import {
  buildFixtureOnboarding,
  FIXTURE_QUOTE,
  FIXTURE_RAMP_BUILT,
} from "@/modules/onramp/bank/config/fixtures"
import { useBankCashOutStore } from "@/modules/onramp/bank/store/useBankCashOutStore"
import { useHbrSessionStore } from "@/modules/onramp/bank/store/useHbrSessionStore"
import { formatUsdcBaseUnits } from "@/modules/onramp/bank/utils/onramp"
import { TransactionManager } from "@/modules/transactions/TransactionManager"
import { useStrictEvmLedger } from "@/modules/transactions/utils/strictEvm"
import { strictEvmCall } from "@/modules/transactions/utils/strictEvm"
import { useToastsStore } from "@/states/toasts"
import { useTransactionsStore } from "@/states/transactions"
import { logMutationError, logQueryError } from "@/utils/queryErrorLog"

// ---- scripted HBR -------------------------------------------------------------
const TOKEN = "a".repeat(43)
const BANK = "00000000-0000-4000-8000-0000000000b1"
const RAMP = FIXTURE_RAMP_BUILT.id
const APPROVE_DATA = `0x095ea7b3${"00".repeat(20)}aaaa`
const REDEEM_DATA = `0x5f5f5f5f${"11".repeat(40)}`
const APPROVE_HASH = `0x${"a1".repeat(32)}`
const REDEEM_HASH = `0x${"b2".repeat(32)}`
const unsigned = (data: string, from = A) => ({
  chainId: 222222,
  from,
  to: "0x2222222222222222222222222222222222222222",
  data,
  value: "0x0",
})

let buildAnswer: () => Response
let quoteAnswer: () => Response | Promise<Response>
let rampStatus: Record<string, unknown> = FIXTURE_RAMP_BUILT
// The list of cash-outs (GET /v1/ramps): empty unless a test lists the ramp.
let rampsList: Record<string, unknown>[] = []
const sent: { method: string; path: string; body?: unknown }[] = []
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
const built =
  (overrides: Record<string, unknown> = {}) =>
  () =>
    json(201, {
      ramp: { ...FIXTURE_RAMP_BUILT, validUntil: "2099-01-01T00:30:00.000Z" },
      approveTx: unsigned(APPROVE_DATA),
      redeemTx: unsigned(REDEEM_DATA),
      quote: FIXTURE_QUOTE.quote,
      validUntil: "2099-01-01T00:30:00.000Z",
      hollarBurn: "25500000000000000000",
      payoutLimit: { refillNeeded: false, minRefillSeconds: null },
      ...overrides,
    })

const fakeFetch = async (url: string, init: RequestInit) => {
  const path = url.replace("https://hbr.test", "")
  const method = init.method ?? "GET"
  const body = init.body ? JSON.parse(init.body as string) : undefined
  sent.push({ method, path, body })
  switch (`${method} ${path}`) {
    case "GET /v1/me":
      return json(200, { h160: A, customer: { id: BANK } })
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
    case "GET /v1/bank-accounts":
      return json(200, {
        bankAccounts: [
          {
            id: BANK,
            externalAccountId: "ea",
            status: "active",
            currency: "usd",
            accountType: "us",
            last4: h.last4,
            bankName: null,
          },
        ],
      })
    case "POST /v1/ramps/quote":
      return quoteAnswer()
    case "POST /v1/ramps":
      return buildAnswer()
    case "GET /v1/ramps":
      return json(200, {
        ramps: rampsList,
        truncated: false,
        unlinkedRedeems: [],
        unlinkedRedeemsTruncated: false,
      })
    case `GET /v1/ramps/${RAMP}`:
      return json(200, { ramp: rampStatus })
    case `POST /v1/ramps/${RAMP}/report`:
      return json(200, {
        ramp: { ...rampStatus, status: "submitted", label: "Checking" },
      })
  }
  return json(404, { error: "not_found" })
}

let queryClient: QueryClient
const REAL_CREATE_TRANSACTION =
  useTransactionsStore.getState().createTransaction
let signer: FakeEthSigner
const flush = async () => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0))
  })
  await act(async () => {})
}
const text = () => document.body.textContent ?? ""
const buttons = () =>
  Array.from(document.querySelectorAll("button")) as HTMLButtonElement[]
const signingModal = () =>
  document
    .querySelector('[data-step^="bank.cashOut.tx."]')
    ?.closest("[data-modal]") ?? null

const button = (label: string) => {
  const b =
    label === "modal-close"
      ? signingModal()?.querySelector<HTMLButtonElement>("[data-modal-close]")
      : buttons().find((x) => x.textContent === label)
  if (!b)
    throw new Error(
      `no button ${label}: ${buttons()
        .map((x) => x.textContent)
        .join("|")}`,
    )
  return b
}
const click = async (label: string) => {
  await act(async () => {
    fireEvent.click(button(label))
  })
  await flush()
}
const reports = () =>
  sent.filter((s) => s.method === "POST" && s.path.endsWith("/report"))

const app = () => (
  <QueryClientProvider client={queryClient}>
    <BankFlow direction="withdraw" />
    <TransactionManager />
  </QueryClientProvider>
)

/**
 * Figma W01 -> W02 -> W05: enter the amount, Continue; the saved account is
 * selected, Continue; the review opens on its read-only quote.
 */
const amountToQuote = async (amount = "25.5") => {
  await waitFor(() => expect(document.querySelector("input")).not.toBeNull())
  await act(async () => {
    fireEvent.change(document.querySelector("input")!, {
      target: { value: amount },
    })
  })
  await click("bank.flow.continue")
  await waitFor(() => expect(text()).toContain("bank.accounts.title"))
  await waitFor(() => expect(button("bank.flow.continue").disabled).toBe(false))
  await click("bank.flow.continue")
  await waitFor(() =>
    expect(text()).toContain("bank.cashOut.quote.bridgeCredited"),
  )
}
const openCashOut = async () => {
  render(app())
  await amountToQuote()
}
/** Sign in, enter 25.5, pick the account, the quote, confirm: the review is on screen. */
const toReview = async () => {
  await openCashOut()
  await click("bank.cashOut.confirm")
  await waitFor(() =>
    expect(
      document.querySelector('[aria-label="bank.cashOut.review.title"]'),
    ).not.toBeNull(),
  )
  await flush()
}
/** The review's Sign: the cash-out goes to createTransaction. */
const handOver = async () => {
  await click("bank.cashOut.review.sign")
  await waitFor(() => expect(signingModal()).not.toBeNull())
}
const signStep = async () => {
  await waitFor(() => expect(button("transaction.sign").disabled).toBe(false))
  await click("transaction.sign")
  await flush()
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(fakeFetch))
  queryClient = new QueryClient({
    queryCache: new QueryCache({ onError: logQueryError }),
    mutationCache: new MutationCache({ onError: logMutationError }),
  })
  vi.spyOn(console, "error").mockImplementation(() => {})
  sent.length = 0
  h.estimateFeeArgs.length = 0
  h.paymentInfoArgs.length = 0
  h.bindingPending = false
  useToastsStore.setState({ toasts: {} })
  h.last4 = "6789"
  buildAnswer = built()
  quoteAnswer = () => json(200, FIXTURE_QUOTE)
  rampStatus = FIXTURE_RAMP_BUILT
  rampsList = []
  h.storage.clear()
  useStrictEvmLedger.setState({ entries: {} })
  useBankCashOutStore.setState({ records: {} })
  // A test that stubs createTransaction leaves it set; every test starts on the real one.
  useTransactionsStore.setState({
    transactions: [],
    pendingTransactions: [],
    createTransaction: REAL_CREATE_TRANSACTION,
  })
  useHbrSessionStore.getState().setSession({
    token: TOKEN,
    h160: A,
    expiresAt: "2099-01-01T00:00:00.000Z",
  })
  signer = new FakeEthSigner(A)
  wallet.account = { rawAddress: A, address: A, isMultisig: false }
  wallet.signer = signer
  emit()
})
afterEach(() => {
  cleanup()
  queryClient.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("cash-out happy path", () => {
  it("approve, its receipt, then redeem; the report carries the redeem hash only", async () => {
    signer.script = [
      { kind: "sent", hash: APPROVE_HASH, receipt: "success" },
      { kind: "sent", hash: REDEEM_HASH, receipt: "success" },
    ]
    await toReview()
    await handOver()
    expect(
      signingModal()?.querySelector("[data-step]")!.getAttribute("data-step"),
    ).toBe("bank.cashOut.tx.approveStep")
    await signStep()
    await waitFor(() =>
      expect(
        signingModal()?.querySelector("[data-step]")?.getAttribute("data-step"),
      ).toBe("bank.cashOut.tx.redeemStep"),
    )
    await signStep()
    await waitFor(() => expect(reports()).toHaveLength(1))
    expect(reports()[0]!.body).toEqual({ txHash: REDEEM_HASH })
    // the wallet saw each prepared transaction once, as given
    expect(signer.sent).toEqual([unsigned(APPROVE_DATA), unsigned(REDEEM_DATA)])
    expect(signer.getPermit).not.toHaveBeenCalled()
    expect(signer.signAndSubmit).not.toHaveBeenCalled()
    expect(signer.signAndSubmitDispatch).not.toHaveBeenCalled()
  })

  it("no approve: the redeem alone, with no sequencing wait", async () => {
    buildAnswer = built({ approveTx: null })
    signer.script = [{ kind: "sent", hash: REDEEM_HASH, receipt: "success" }]
    await toReview()
    await handOver()
    await signStep()
    await waitFor(() => expect(reports()).toHaveLength(1))
    expect(signer.sent).toEqual([unsigned(REDEEM_DATA)])
  })
})

describe("the approve receipt gates the redeem (guarantee 6)", () => {
  it.each(["reverted", "unknown"] as const)(
    "an approve receipt that is %s never reaches the redeem prompt, and offers no Try again",
    async (receipt) => {
      signer.script = [{ kind: "sent", hash: APPROVE_HASH, receipt }]
      await toReview()
      await handOver()
      await signStep()
      await waitFor(() =>
        expect(text()).toContain("transaction.strict.status.checking.title"),
      )
      expect(buttons().map((b) => b.textContent)).not.toContain(
        "transaction.status.error.tryAgain",
      )
      expect(button("modal-close")).toBeDefined()
      expect(signer.sendPreparedTransaction).toHaveBeenCalledTimes(1)
      expect(reports()).toHaveLength(0)
      // close the modal: the redeem was never presented
      await click("modal-close")
      expect(signer.sendPreparedTransaction).toHaveBeenCalledTimes(1)
      // only an observed revert says the approval reverted; an unobserved one reads Checking
      await waitFor(() =>
        expect(text()).toContain(
          receipt === "reverted"
            ? "bank.cashOut.local.approvalReverted"
            : "bank.cashOut.local.approvalChecking",
        ),
      )
    },
  )
})

describe("once (guarantee 5), counted at the signer", () => {
  it("4001 with no hash on the redeem: Try again re-presents the SAME tx once", async () => {
    signer.script = [
      { kind: "sent", hash: APPROVE_HASH, receipt: "success" },
      { kind: "rejected" },
      { kind: "sent", hash: REDEEM_HASH, receipt: "success" },
    ]
    await toReview()
    await handOver()
    await signStep()
    await waitFor(() =>
      expect(
        signingModal()?.querySelector("[data-step]")?.getAttribute("data-step"),
      ).toBe("bank.cashOut.tx.redeemStep"),
    )
    await signStep()
    await waitFor(() =>
      expect(text()).toContain("transaction.strict.status.declined.title"),
    )
    await click("transaction.status.error.tryAgain")
    await signStep()
    expect(signer.sendPreparedTransaction).toHaveBeenCalledTimes(3)
    expect(signer.sent[1]).toBe(signer.sent[2])
    await waitFor(() => expect(reports()).toHaveLength(1))
    expect(reports()[0]!.body).toEqual({ txHash: REDEEM_HASH })
  })

  it("4001 on the approve (a non-last step): Try again re-presents the approve", async () => {
    signer.script = [
      { kind: "rejected" },
      { kind: "sent", hash: APPROVE_HASH, receipt: "success" },
    ]
    await toReview()
    await handOver()
    await signStep()
    await waitFor(() =>
      expect(text()).toContain("transaction.strict.status.declined.title"),
    )
    await click("transaction.status.error.tryAgain")
    await signStep()
    expect(signer.sent[0]).toBe(signer.sent[1])
  })

  it.each([
    ["a non-4001 error", { kind: "failed" } as Step],
    [
      "a hash with a receipt that is not observed (4001 or not)",
      {
        kind: "sent",
        hash: REDEEM_HASH,
        receipt: "unknown",
      } as Step,
    ],
    [
      "a revert",
      { kind: "sent", hash: REDEEM_HASH, receipt: "reverted" } as Step,
    ],
  ])("%s on the redeem: no Try again, never re-sent", async (_n, step) => {
    signer.script = [
      { kind: "sent", hash: APPROVE_HASH, receipt: "success" },
      step,
    ]
    await toReview()
    await handOver()
    await signStep()
    await waitFor(() =>
      expect(
        signingModal()?.querySelector("[data-step]")?.getAttribute("data-step"),
      ).toBe("bank.cashOut.tx.redeemStep"),
    )
    await signStep()
    await flush()
    expect(buttons().map((b) => b.textContent)).not.toContain(
      "transaction.status.error.tryAgain",
    )
    expect(signer.sendPreparedTransaction).toHaveBeenCalledTimes(2)
    // J15: reported only once a receipt is mined (a revert is mined)
    await flush()
    expect(reports()).toHaveLength(
      step.kind === "sent" && step.receipt === "reverted" ? 1 : 0,
    )
  })

  it("a refusal before the prompt (wrong chain) reads not sent and is never re-presented", async () => {
    buildAnswer = built({ approveTx: null })
    signer.script = [{ kind: "refused" }]
    await toReview()
    await handOver()
    await signStep()
    await waitFor(() =>
      expect(text()).toContain("transaction.strict.status.notSent.title"),
    )
    expect(buttons().map((b) => b.textContent)).not.toContain(
      "transaction.status.error.tryAgain",
    )
    expect(buttons().map((b) => b.textContent)).not.toContain(
      "transaction.sign",
    )
    expect(signer.sendPreparedTransaction).toHaveBeenCalledTimes(1)
  })
})

describe("sender (guarantee 3)", () => {
  it("a server `from` that is not the session wallet is refused before any prompt", async () => {
    const other = "0x3333333333333333333333333333333333333333"
    buildAnswer = built({
      approveTx: null,
      redeemTx: unsigned(REDEEM_DATA, other),
    })
    await toReview()
    await handOver()
    await flush()
    // known before the prompt: Sign is disabled with the reason, nothing is consumed
    expect(text()).toContain("transaction.strict.refusal.sender")
    expect(button("transaction.sign").disabled).toBe(true)
    // (the send's own refusal of a wrong sender is pinned in strictEvm.test.ts)
    expect(signer.sendPreparedTransaction).not.toHaveBeenCalled()
  })
})

describe("local Checking (rule 11)", () => {
  it("holds while the server says built, then the server's label shows", async () => {
    buildAnswer = built({ approveTx: null })
    signer.script = [{ kind: "failed" }]
    await toReview()
    await handOver()
    await signStep()
    await click("modal-close")
    await waitFor(() =>
      expect(text()).toContain("bank.cashOut.localChecking.label"),
    )
    expect(text()).not.toContain("Prepared - not yet seen on chain")
    expect(reports()).toHaveLength(0)
    rampStatus = {
      ...FIXTURE_RAMP_BUILT,
      status: "built_past_deadline",
      label: "Checking",
      detail:
        "The deadline of this transaction has passed by our clock. We are confirming on chain that it was not used. Do not send it again.",
    }
    await act(async () => {
      await queryClient.refetchQueries()
    })
    await waitFor(() =>
      expect(text()).not.toContain("bank.cashOut.localChecking.label"),
    )
    expect(text()).toContain("We are confirming on chain that it was not used")
  })

  it("a declined redeem with no hash keeps the server's label and says nothing was sent", async () => {
    buildAnswer = built({ approveTx: null })
    signer.script = [{ kind: "rejected" }]
    await toReview()
    await handOver()
    await signStep()
    await click("modal-close")
    await waitFor(() => expect(text()).toContain("bank.cashOut.local.declined"))
    expect(text()).toContain("Prepared - not yet seen on chain")
    expect(text()).not.toContain("bank.cashOut.localChecking.label")
    // C-R3: the local note is this tab's fact about a `built` ramp only; once
    // the server reports another status the note is gone.
    rampStatus = {
      ...FIXTURE_RAMP_BUILT,
      status: "expired",
      label: "Expired - no redemption found",
      tone: "neutral",
    }
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["hbr"] })
    })
    await waitFor(() =>
      expect(text()).toContain("Expired - no redemption found"),
    )
    expect(text()).not.toContain("bank.cashOut.local.declined")
  })

  it("C-B1 list rows (View withdrawals and Portfolio's rows) read the local Checking after a redeem the wallet may have sent", async () => {
    rampsList = [{ ...FIXTURE_RAMP_BUILT }]
    buildAnswer = built({ approveTx: null })
    signer.script = [{ kind: "failed" }]
    await toReview()
    await handOver()
    await signStep()
    await click("modal-close")
    // the status view offers only the list of withdrawals
    expect(buttons().map((b) => b.textContent)).not.toContain(
      "bank.cashOut.status.back",
    )
    await click("bank.cashOut.status.viewTransfers")
    await waitFor(() =>
      expect(
        document.querySelector(`[data-ramp-row="${RAMP}"]`),
      ).not.toBeNull(),
    )
    // Portfolio, Deposits renders the same rows (BankTransferHistory).
    render(
      <QueryClientProvider client={queryClient}>
        <BankTransferHistory
          h160={A.toLowerCase()}
          onOpenDeposit={() => {}}
          onOpenRamp={() => {}}
        />
      </QueryClientProvider>,
    )
    await waitFor(() =>
      expect(
        document.querySelectorAll(`[data-ramp-row="${RAMP}"]`),
      ).toHaveLength(2),
    )
    for (const row of Array.from(
      document.querySelectorAll(`[data-ramp-row="${RAMP}"]`),
    )) {
      expect(row.textContent).toContain("bank.cashOut.localChecking.label")
      expect(row.textContent).not.toContain("Prepared - not yet seen on chain")
    }
  })
})

describe("hash out (guarantee 7)", () => {
  it("a hash the wallet returns after the modal was closed is still reported", async () => {
    buildAnswer = built({ approveTx: null })
    signer.script = [{ kind: "hold" }]
    await toReview()
    await handOver()
    await signStep()
    await click("modal-close")
    expect(signingModal()).toBeNull()
    await act(async () => {
      signer.held!({ kind: "sent", hash: REDEEM_HASH, receipt: "success" })
    })
    await waitFor(() => expect(reports()).toHaveLength(1))
    expect(reports()[0]!.body).toEqual({ txHash: REDEEM_HASH })
  })
})

describe("memory only (guarantee 8)", () => {
  it("no prepared calldata in the query or mutation cache, toasts, synced pending txs or fee reads", async () => {
    const posted: unknown[] = []
    vi.spyOn(BroadcastChannel.prototype, "postMessage").mockImplementation(
      (m: unknown) => {
        posted.push(m)
      },
    )
    signer.script = [
      { kind: "sent", hash: APPROVE_HASH, receipt: "success" },
      { kind: "failed" },
    ]
    await toReview()
    await handOver()
    await signStep()
    await waitFor(() =>
      expect(
        signingModal()?.querySelector("[data-step]")?.getAttribute("data-step"),
      ).toBe("bank.cashOut.tx.redeemStep"),
    )
    await signStep()
    await flush()
    const needles = [APPROVE_DATA.slice(2, 40), REDEEM_DATA.slice(2, 40)]
    const queries = JSON.stringify(
      queryClient
        .getQueryCache()
        .getAll()
        .map((q) => [q.queryKey, q.state.data]),
      (_k, v) => (typeof v === "bigint" ? v.toString() : v),
    )
    const mutations = JSON.stringify(
      queryClient
        .getMutationCache()
        .getAll()
        .map((m) => [m.options.mutationKey, m.state.data, m.state.variables]),
      (_k, v) =>
        typeof v === "bigint"
          ? v.toString()
          : typeof v === "function"
            ? "fn"
            : v,
    )
    const storage = h.storage.dump()
    const channel = JSON.stringify(posted)
    for (const needle of needles) {
      expect(queries).not.toContain(needle)
      expect(mutations).not.toContain(needle)
      expect(storage).not.toContain(needle)
      expect(channel).not.toContain(needle)
    }
    // the pipeline never fed a strict transaction to a fee or payment-info read
    expect(h.estimateFeeArgs.every((tx) => tx === null)).toBe(true)
    expect(h.paymentInfoArgs.every((tx) => tx === undefined)).toBe(true)
    // the toast keeps the hash
    expect(storage).toContain(APPROVE_HASH)
  })
})

describe("build refusals", () => {
  it("409 ramp_pending shows that ramp and builds nothing", async () => {
    buildAnswer = () =>
      json(409, {
        error: "ramp_pending",
        ramp: { id: RAMP },
        validUntil: "2099-01-01T00:30:00.000Z",
        retryAfter: null,
        nothingBroadcast: true,
      })
    await openCashOut()
    await waitFor(() => expect(text()).toContain("bank.cashOut.confirm"))
    await click("bank.cashOut.confirm")
    await waitFor(() => expect(text()).toContain("bank.cashOut.error.pending"))
    await click("bank.cashOut.error.pendingOpen")
    await waitFor(() =>
      expect(text()).toContain("Prepared - not yet seen on chain"),
    )
    expect(useTransactionsStore.getState().transactions).toHaveLength(0)
  })

  it("503 ramp_build_unavailable: not available on this server, no confirm or refresh", async () => {
    buildAnswer = () =>
      json(503, { error: "ramp_build_unavailable", nothingBroadcast: true })
    await openCashOut()
    await waitFor(() => expect(text()).toContain("bank.cashOut.confirm"))
    await click("bank.cashOut.confirm")
    await waitFor(() =>
      expect(text()).toContain("bank.cashOut.error.notAvailable"),
    )
    expect(buttons().map((b) => b.textContent)).not.toContain(
      "bank.cashOut.confirm",
    )
    const builds = sent.filter(
      (s) => s.method === "POST" && s.path === "/v1/ramps",
    )
    expect(builds).toHaveLength(1)
  })
})

describe("the bank account's address flag (#157)", () => {
  it("409 external_account_address_invalid on Confirm: the account must be fixed or replaced, nothing is handed to a wallet", async () => {
    buildAnswer = () =>
      json(409, {
        error: "external_account_address_invalid",
        nothingBroadcast: true,
      })
    await openCashOut()
    await waitFor(() => expect(text()).toContain("bank.cashOut.confirm"))
    await click("bank.cashOut.confirm")
    await waitFor(() =>
      expect(text()).toContain("bank.cashOut.error.addressInvalid"),
    )
    expect(text()).not.toContain("bank.cashOut.review.title")
    expect(useTransactionsStore.getState().transactions).toHaveLength(0)
  })

  it("503 external_account_unknown: could not prepare, nothing sent, try again", async () => {
    buildAnswer = () =>
      json(503, { error: "external_account_unknown", nothingBroadcast: true })
    await openCashOut()
    await waitFor(() => expect(text()).toContain("bank.cashOut.confirm"))
    await click("bank.cashOut.confirm")
    await waitFor(() =>
      expect(text()).toContain("bank.cashOut.error.couldNotPrepare"),
    )
    expect(useTransactionsStore.getState().transactions).toHaveLength(0)
  })
})

describe("e2e B: the review card once the quote request settled without a quote", () => {
  /** W01 -> W02 -> W05 without waiting for a quote (amountToQuote waits for one). */
  const toQuoteStep = async () => {
    render(app())
    await waitFor(() => expect(document.querySelector("input")).not.toBeNull())
    await act(async () => {
      fireEvent.change(document.querySelector("input")!, {
        target: { value: "25.5" },
      })
    })
    await click("bank.flow.continue")
    await waitFor(() => expect(text()).toContain("bank.accounts.title"))
    await waitFor(() =>
      expect(button("bank.flow.continue").disabled).toBe(false),
    )
    await click("bank.flow.continue")
    await waitFor(() =>
      expect(document.querySelector("[data-summary-credited]")).not.toBeNull(),
    )
  }
  const headline = () =>
    document.querySelector("[data-summary-credited]")?.textContent

  it("409 external_account_address_invalid on the quote: the copy, and no Confirm (#157)", async () => {
    quoteAnswer = () =>
      json(409, {
        error: "external_account_address_invalid",
        nothingBroadcast: true,
      })
    await toQuoteStep()
    await waitFor(() =>
      expect(text()).toContain("bank.cashOut.error.addressInvalid"),
    )
    expect(buttons().map((b) => b.textContent)).not.toContain(
      "bank.cashOut.confirm",
    )
  })

  it("refused (503 ramp_build_unavailable): the warning, and nothing says a quote is being fetched", async () => {
    quoteAnswer = () =>
      json(503, { error: "ramp_build_unavailable", nothingBroadcast: true })
    await toQuoteStep()
    await waitFor(() =>
      expect(text()).toContain("bank.cashOut.error.notAvailable"),
    )
    expect(text()).not.toContain("bank.cashOut.summary.quoting")
    expect(headline()).toBe("-")
    expect(text()).not.toContain("bank.cashOut.quote.bridgeCredited")
    expect(buttons().map((b) => b.textContent)).not.toContain(
      "bank.cashOut.confirm",
    )
  })

  it("failed (500): the try-again warning, and no in-progress text", async () => {
    quoteAnswer = () => json(500, { error: "internal" })
    await toQuoteStep()
    await waitFor(() =>
      expect(text()).toContain("bank.cashOut.error.couldNotPrepare"),
    )
    expect(text()).not.toContain("bank.cashOut.summary.quoting")
    expect(headline()).toBe("-")
  })

  it("R-2: a good quote, then a refresh that fails: no old figure, the warning, Get quote", async () => {
    const realNow = Date.now.bind(Date)
    let offset = 0
    vi.spyOn(Date, "now").mockImplementation(() => realNow() + offset)
    let calls = 0
    let answerFirst!: (r: Response) => void
    quoteAnswer = () =>
      ++calls === 1
        ? new Promise<Response>((r) => (answerFirst = r))
        : json(500, { error: "internal" })
    await toQuoteStep()
    // The good quote lands past the cool-down, so Refresh renders enabled.
    offset = QUOTE_REFRESH_MS + 1
    await act(async () => answerFirst(json(200, FIXTURE_QUOTE)))
    await flush()
    await waitFor(() =>
      expect(text()).toContain("bank.cashOut.quote.bridgeCredited"),
    )
    expect(headline()).toContain(
      formatUsdcBaseUnits(FIXTURE_QUOTE.quote.bridgeCredited)!,
    )
    expect(button("bank.cashOut.quote.refresh").disabled).toBe(false)
    // Refresh; the server fails it.
    await click("bank.cashOut.quote.refresh")
    await waitFor(() =>
      expect(text()).toContain("bank.cashOut.error.couldNotPrepare"),
    )
    expect(calls).toBe(2)
    expect(headline()).toBe("-")
    expect(
      document
        .querySelector("[data-summary-credited]")
        ?.getAttribute("data-summary-credited"),
    ).toBe("")
    expect(text()).not.toContain(
      formatUsdcBaseUnits(FIXTURE_QUOTE.quote.bridgeCredited)!,
    )
    expect(text()).not.toContain("bank.cashOut.quote.bridgeCredited")
    expect(text()).not.toContain("bank.cashOut.summary.quoting")
    // As today: no Confirm; the quote button reads Get quote.
    expect(buttons().map((b) => b.textContent)).not.toContain(
      "bank.cashOut.confirm",
    )
    expect(buttons().map((b) => b.textContent)).toContain(
      "bank.cashOut.quote.get",
    )
  })

  it("pending: the in-progress text stays while no answer is in", async () => {
    quoteAnswer = () => new Promise<Response>(() => {})
    await toQuoteStep()
    await flush()
    expect(headline()).toBe("bank.cashOut.summary.quoting")
    expect(text()).not.toContain("bank.cashOut.error.")
  })
})

describe("no wrapping (guarantee 2)", () => {
  it("a multisig account is refused before the prompt, with the reason shown", async () => {
    wallet.account = { rawAddress: A, address: A, isMultisig: true }
    emit()
    buildAnswer = built({ approveTx: null })
    await toReview()
    await handOver()
    await waitFor(() =>
      expect(text()).toContain("transaction.strict.wrapRefusal.multisig"),
    )
    expect(button("transaction.sign").disabled).toBe(true)
    expect(signer.sendPreparedTransaction).not.toHaveBeenCalled()
  })
})

describe("non-strict transactions keep master's review", () => {
  it("a plain EVM call shows the master review parts and is fee-estimated with its tx", async () => {
    render(app())
    const tx = { ...strictEvmCall(unsigned(REDEEM_DATA)), type: CallType.Evm }
    await act(async () => {
      void useTransactionsStore
        .getState()
        .createTransaction({ tx })
        .catch(() => undefined)
    })
    await waitFor(() => expect(text()).toContain("non-strict-submit"))
    expect(text()).toContain("json-view")
    expect(text()).not.toContain("transaction.strict.description")
    expect(h.estimateFeeArgs).toContain(tx)
    expect(h.paymentInfoArgs).toContain(tx)
  })
})

// ---- fix round 1 (review 3) ---------------------------------------------------
const sendCount = () => signer.sendPreparedTransaction.mock.calls.length
const stepName = () =>
  signingModal()?.querySelector("[data-step]")?.getAttribute("data-step")

describe("fix round 1", () => {
  it("B-2 (B5): a second cash-out of the SAME amount (same approve bytes) can be signed", async () => {
    signer.script = [
      { kind: "sent", hash: APPROVE_HASH, receipt: "success" },
      { kind: "sent", hash: REDEEM_HASH, receipt: "success" },
      { kind: "sent", hash: `0x${"c3".repeat(32)}`, receipt: "success" },
      { kind: "sent", hash: `0x${"d4".repeat(32)}`, receipt: "success" },
    ]
    await toReview()
    await handOver()
    await signStep()
    await waitFor(() => expect(stepName()).toBe("bank.cashOut.tx.redeemStep"))
    await signStep()
    await waitFor(() => expect(reports()).toHaveLength(1))
    expect(sendCount()).toBe(2)
    const RAMP_B = "00000000-0000-4000-8000-00000000bb02"
    const REDEEM_B = `0x5f5f5f5f${"22".repeat(40)}`
    buildAnswer = built({
      ramp: {
        ...FIXTURE_RAMP_BUILT,
        id: RAMP_B,
        validUntil: "2099-01-01T00:30:00.000Z",
      },
      redeemTx: unsigned(REDEEM_B),
    })
    // A NEW cash-out: from the status, the list of withdrawals, then back to
    // W01 (the status view itself offers no cash-out), amount, account, quote.
    await click("bank.cashOut.status.viewTransfers")
    await act(async () => {
      fireEvent.click(document.querySelector("[data-header-back]")!)
    })
    await flush()
    await amountToQuote("25.5")
    await waitFor(() => expect(text()).toContain("bank.cashOut.confirm"))
    await click("bank.cashOut.confirm")
    await waitFor(() =>
      expect(
        document.querySelector('[aria-label="bank.cashOut.review.title"]'),
      ).not.toBeNull(),
    )
    await flush()
    await handOver()
    expect(stepName()).toBe("bank.cashOut.tx.approveStep")
    await signStep()
    await waitFor(() => expect(stepName()).toBe("bank.cashOut.tx.redeemStep"))
    await signStep()
    expect(sendCount()).toBe(4)
    // the same approve bytes went out once per ramp
    expect(signer.sent[2]).toEqual(unsigned(APPROVE_DATA))
    expect(signer.sent[3]).toEqual(unsigned(REDEEM_B))
  })

  it("R10 (B3): a double click on the review Sign hands over ONE transaction (the ref is cleared)", async () => {
    buildAnswer = built({ approveTx: null })
    await toReview()
    const b = button("bank.cashOut.review.sign")
    await act(async () => {
      fireEvent.click(b)
      fireEvent.click(b)
    })
    await flush()
    expect(useTransactionsStore.getState().transactions).toHaveLength(1)
  })

  it("R12: Sign stays disabled while the binding read is pending (unknown is never ok)", async () => {
    h.bindingPending = true
    buildAnswer = built({ approveTx: null })
    signer.script = [{ kind: "sent", hash: REDEEM_HASH, receipt: "success" }]
    await toReview()
    await handOver()
    await flush()
    expect(button("transaction.sign").disabled).toBe(true)
    expect(text()).not.toContain("transaction.strict.wrapRefusal")
    expect(sendCount()).toBe(0)
  })

  it("J15: a speed-up of the redeem reports exactly once, with the replacement hash", async () => {
    const NEW = `0x${"e5".repeat(32)}`
    buildAnswer = built({ approveTx: null })
    signer.script = [{ kind: "repriced", hash: REDEEM_HASH, newHash: NEW }]
    await toReview()
    await handOver()
    await signStep()
    await waitFor(() => expect(reports()).toHaveLength(1))
    await flush()
    expect(reports().map((r) => r.body)).toEqual([{ txHash: NEW }])
  })

  it("a cancelled redeem (receipt not followed) shows no success toast", async () => {
    buildAnswer = built({ approveTx: null })
    signer.script = [{ kind: "sent", hash: REDEEM_HASH, receipt: "unknown" }]
    await toReview()
    await handOver()
    await signStep()
    await waitFor(() =>
      expect(text()).toContain("bank.cashOut.localChecking.label"),
    )
    // J15: a hash that never mines (cancelled, replaced, not observed) is never reported
    expect(reports()).toHaveLength(0)
    const toasts = Object.values(useToastsStore.getState().toasts).flat()
    const mine = toasts.filter((x) => x.meta?.txHash === REDEEM_HASH)
    expect(mine.length).toBeGreaterThan(0)
    expect(mine.some((x) => x.variant === "success")).toBe(false)
    expect(mine.some((x) => x.title === "bank.cashOut.tx.success")).toBe(false)
  })

  it("a bank account without last4 reads its currency only, no '••'", async () => {
    h.last4 = null
    await openCashOut()
    // The account line under the title: currency and rail only, no "••".
    expect(text()).toContain("bank.accounts.row.currency.usd")
    expect(text()).not.toContain("bank.accounts.row.last4")
  })
})

describe("http mode is unchanged by the fixture demonstration (invariant 6)", () => {
  it("the review is the real one, and its Sign hands the prepared transactions to createTransaction exactly once", async () => {
    const real = useTransactionsStore.getState().createTransaction
    const spy = vi.fn(real)
    useTransactionsStore.setState({ createTransaction: spy })
    await toReview()
    expect(text()).not.toContain("bank.cashOut.review.demoNote")
    expect(buttons().map((b) => b.textContent)).not.toContain(
      "bank.cashOut.review.demoContinue",
    )
    await handOver()
    expect(spy).toHaveBeenCalledTimes(1)
    const steps = (spy.mock.calls[0]![0] as { tx: unknown[] }).tx as {
      strictEvm: { prepared: unknown }
    }[]
    expect(steps.map((s) => s.strictEvm.prepared)).toEqual([
      unsigned(APPROVE_DATA),
      unsigned(REDEEM_DATA),
    ])
    // B1 (fix round 1): the real status says nothing of a demonstration, and
    // neither does the list of withdrawals.
    await waitFor(() =>
      expect(document.querySelector("[data-cash-out-status]")).not.toBeNull(),
    )
    expect(text()).not.toContain("bank.cashOut.status.demoNote")
    await click("bank.cashOut.status.viewTransfers")
    await waitFor(() => expect(text()).toContain("bank.cashOut.history.empty"))
    expect(text()).not.toContain("bank.cashOut.history.demoNote")
  })

  it.each([
    ["an empty redeem calldata", { redeemTx: unsigned("0x") }],
    [
      "a zero-address redeem",
      {
        redeemTx: {
          ...unsigned(REDEEM_DATA),
          to: "0x0000000000000000000000000000000000000000",
        },
      },
    ],
    ["an empty approve calldata", { approveTx: unsigned("0x") }],
  ])(
    "fix round 1: a build with %s is refused with a message before anything is recorded",
    async (_label, overrides) => {
      // A fresh spy: nothing should reach createTransaction at all.
      const spy = vi.fn(async () => undefined)
      useTransactionsStore.setState({ createTransaction: spy })
      buildAnswer = built(overrides)
      await toReview()
      await click("bank.cashOut.review.sign")
      expect(text()).toContain("bank.cashOut.error.couldNotPrepare")
      expect(spy).not.toHaveBeenCalled()
      expect(signer.sendPreparedTransaction).not.toHaveBeenCalled()
      expect(useBankCashOutStore.getState().records).toEqual({})
      // a second press hands over nothing either; the message stays
      await click("bank.cashOut.review.sign")
      expect(spy).not.toHaveBeenCalled()
      expect(text()).toContain("bank.cashOut.error.couldNotPrepare")
    },
  )
})

describe("bankAmount: what Bridge reports for a USD bank account (#159)", () => {
  // The figures below differ from the credited USDC (25.487250) both cut
  // (25.48) and rounded (25.49) to cents, so a recomputed figure cannot pass.
  const quoteWith = (bankAmount?: string) => {
    const { bankAmount: _given, ...rest } = FIXTURE_QUOTE.quote
    return {
      ...FIXTURE_QUOTE,
      quote: bankAmount === undefined ? rest : { ...rest, bankAmount },
    }
  }
  const bankRow = () =>
    // The kit stub draws the label and its value as two sibling spans.
    Array.from(document.querySelectorAll("span")).find(
      (el) => el.textContent === "bank.cashOut.quote.bankAmount",
    )?.nextElementSibling?.textContent ?? null

  it("the quote shows the server's bankAmount as given, in USD", async () => {
    quoteAnswer = () => json(200, quoteWith("25.47"))
    await openCashOut()
    expect(bankRow()).toBe('bank.cashOut.quote.usd {"amount":"25.47"}')
  })

  it("a quote without bankAmount shows no bank row and computes none", async () => {
    quoteAnswer = () => json(200, quoteWith())
    await openCashOut()
    expect(bankRow()).toBeNull()
    expect(text()).not.toContain("bank.cashOut.quote.bankAmount")
  })

  it("the binding review shows the build's bankAmount, not the quote's", async () => {
    quoteAnswer = () => json(200, quoteWith("25.47"))
    buildAnswer = built({ quote: quoteWith("25.46").quote })
    await toReview()
    expect(bankRow()).toBe('bank.cashOut.quote.usd {"amount":"25.46"}')
  })

  it("a EUR account never shows it, even when the server sends one (rule 17)", () => {
    const pricing = quoteWith("25.49")
    const { container, unmount } = render(
      <BankCashOutQuote pricing={pricing} currency="eur" account="IBAN" />,
    )
    expect(container.textContent).not.toContain("bank.cashOut.quote.bankAmount")
    expect(container.textContent).toContain("bank.cashOut.quote.eur")
    unmount()
    const usd = render(
      <BankCashOutQuote pricing={pricing} currency="usd" account="ACH" />,
    )
    expect(usd.container.textContent).toContain("bank.cashOut.quote.bankAmount")
  })
})

describe("WETH check before Sign (HBR #158, owner decision 2026-11-30)", () => {
  // Written out, not computed with the code under test: the send path's
  // limit is estimate + 30% (integer), its maxFeePerGas eth_gasPrice + 5%.
  const GAS_PRICE = 1_000_000n
  const MAX_FEE = 1_050_000n
  const APPROVE_EST = 46_187n // limit 60,043
  const REDEEM_EST = 208_996n // limit 271,694
  // approve estimated + the redeem's bound 250,000 (limit 325,000), summed
  const NEED_TWO = (60_043n + 325_000n) * MAX_FEE
  const NEED_REDEEM_ONLY = 271_694n * MAX_FEE

  const reads = (balance: bigint | "throw") => {
    signer.gasReads = {
      balance,
      gasPrice: GAS_PRICE,
      estimate: { [APPROVE_DATA]: APPROVE_EST, [REDEEM_DATA]: REDEEM_EST },
    }
  }
  const calls = (method: string) =>
    signer.provider.request.mock.calls.filter(([a]) => a.method === method)
  const signShown = () =>
    buttons().some((b) => b.textContent === "bank.cashOut.review.sign")
  const settle = async () => {
    await flush()
    await flush()
  }

  it("exactly the need: Sign is offered and hands over", async () => {
    reads(NEED_TWO)
    signer.script = [{ kind: "hold" }]
    await toReview()
    await settle()
    expect(text()).not.toContain("bank.cashOut.review.wethNeeded")
    expect(button("bank.cashOut.review.sign").disabled).toBe(false)
    await handOver()
  })

  it("short by one wei: the reason and Get WETH replace Sign", async () => {
    reads(NEED_TWO - 1n)
    await toReview()
    await settle()
    expect(text()).toContain("bank.cashOut.review.wethNeeded")
    expect(signShown()).toBe(false)
    expect(button("bank.cashOut.review.getWeth").disabled).toBe(false)
    expect(text()).not.toContain("bank.cashOut.review.twoSignatures")
    // the balance of the signing H160, and the approve estimated (the redeem is bounded)
    expect(calls("eth_getBalance")[0]![0].params).toEqual([A, "latest"])
    expect(
      calls("eth_estimateGas").map(
        ([a]) => (a.params as { data: string }[])[0]!.data,
      ),
    ).toEqual([APPROVE_DATA])
  })

  it("redeem only: the redeem is estimated; equal passes, one wei less is short", async () => {
    buildAnswer = built({ approveTx: null })
    reads(NEED_REDEEM_ONLY)
    await toReview()
    await settle()
    expect(button("bank.cashOut.review.sign").disabled).toBe(false)
    expect(
      calls("eth_estimateGas").map(
        ([a]) => (a.params as { data: string }[])[0]!.data,
      ),
    ).toEqual([REDEEM_DATA])
    cleanup()
    reads(NEED_REDEEM_ONLY - 1n)
    await toReview()
    await settle()
    expect(text()).toContain("bank.cashOut.review.wethNeeded")
    expect(signShown()).toBe(false)
  })

  it("a failed balance read shows nothing extra and leaves Sign", async () => {
    reads("throw")
    await toReview()
    await settle()
    expect(calls("eth_getBalance").length).toBeGreaterThan(0)
    expect(text()).not.toContain("bank.cashOut.review.wethNeeded")
    expect(button("bank.cashOut.review.sign").disabled).toBe(false)
  })

  it("Get WETH opens the swap to WETH; coming back reads the balance again", async () => {
    const open = vi.fn()
    vi.stubGlobal("open", open)
    reads(0n)
    await toReview()
    await settle()
    await click("bank.cashOut.review.getWeth")
    expect(open).toHaveBeenCalledTimes(1)
    const [href, target] = open.mock.calls[0]!
    expect(target).toBe("_blank")
    const url = new URL(href, "https://app.test")
    expect(url.pathname).toBe("/trade/swap/market")
    expect(defaultParseSearch(url.search)).toEqual({ assetOut: "20" })
    const before = calls("eth_getBalance").length
    reads(NEED_TWO)
    await act(async () => {
      window.dispatchEvent(new Event("focus"))
    })
    await settle()
    expect(calls("eth_getBalance").length).toBe(before + 1)
    expect(text()).not.toContain("bank.cashOut.review.wethNeeded")
    expect(button("bank.cashOut.review.sign").disabled).toBe(false)
  })

  it("the latest read decides: an older short answer that lands late does not hide Sign", async () => {
    reads(NEED_TWO)
    const answer = signer.provider.request.getMockImplementation()!
    let release: (v: string) => void = () => {}
    let first = true
    signer.provider.request.mockImplementation(async (args) => {
      if (args.method === "eth_getBalance" && first) {
        first = false
        return new Promise<string>((resolve) => (release = resolve))
      }
      return answer(args)
    })
    await toReview()
    await settle()
    // a second read (the page focused again) answers at once: enough
    await act(async () => {
      window.dispatchEvent(new Event("focus"))
    })
    await settle()
    expect(button("bank.cashOut.review.sign").disabled).toBe(false)
    // the first read now answers short; it is older, so it changes nothing
    await act(async () => release(`0x${(NEED_TWO - 1n).toString(16)}`))
    await settle()
    expect(text()).not.toContain("bank.cashOut.review.wethNeeded")
    expect(button("bank.cashOut.review.sign").disabled).toBe(false)
  })
})
