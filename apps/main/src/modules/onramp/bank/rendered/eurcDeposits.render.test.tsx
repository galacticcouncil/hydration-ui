// @vitest-environment jsdom
/*
 * The deposit list and one deposit's page per asset, rendered with the real
 * English copy, so the token names a user reads are what is checked. Replaced:
 * the UI kit (stub) and the deposits read.
 */
import { cleanup, render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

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
vi.mock("react-i18next", async () => {
  const copy: Record<string, unknown> = (
    await import("@/i18n/locales/en/onramp.json")
  ).default
  return {
    useTranslation: () => ({
      t: (key: string, values: Record<string, unknown> = {}) => {
        const text = copy[key] ?? copy[`${key}_other`]
        if (typeof text !== "string") throw new Error(`no copy for ${key}`)
        return text.replace(/{{\s*(\w+)[^}]*}}/g, (_m, name: string) =>
          String(values[name]),
        )
      },
    }),
    initReactI18next: { type: "3rdParty", init: () => {} },
  }
})
const read: { data: unknown } = { data: undefined }
vi.mock("@/modules/onramp/bank/hooks/useHbr", () => ({
  useHbrDeposits: () => ({ data: read.data, error: null, isPending: false }),
}))

import copy from "@/i18n/locales/en/onramp.json"
import { BankDepositDetails } from "@/modules/onramp/bank/components/BankDepositDetails"
import { BankDepositHistory } from "@/modules/onramp/bank/components/BankDepositHistory"
import { depositsResponseSchema } from "@/modules/onramp/bank/config/schemas"

const WALLET = "0x1111111111111111111111111111111111111111"
const ID = "00000000-0000-4000-8000-0000000000e1"
const flush = (over: object = {}) => ({
  amount: "50000000",
  fee: "100000",
  payout: "49900000",
  shared: false,
  ...over,
})
const entry = (over: object = {}) => ({
  asset: "eurc",
  id: ID,
  currency: "eur",
  amount: "50.00",
  bridgeState: "payment_processed",
  receivedAt: "2026-12-16T12:00:00.000Z",
  progress: {
    arrived: "50000000",
    deposited: "50000000",
    waiting: "0",
    credited: "50000000",
  },
  status: "credited",
  label: "Credited",
  detail: null,
  ...over,
})
const unattributed = (over: object = {}) => ({
  asset: "eurc",
  txHash: `0x${"ab".repeat(32)}`,
  progress: {
    arrived: "3000000",
    deposited: "0",
    waiting: "3000000",
    credited: "0",
  },
  status: "arrived",
  label: "Arrived",
  detail: null,
  ...over,
})

const page = () => document.body.textContent ?? ""
const show = (deposits: object[], others: object[] = []) => {
  read.data = depositsResponseSchema.parse({ deposits, unattributed: others })
}
const list = (deposits: object[], others?: object[]) => {
  show(deposits, others)
  render(<BankDepositHistory h160={WALLET} onOpen={() => {}} />)
  return page()
}
const details = (deposit: object) => {
  show([deposit])
  render(<BankDepositDetails h160={WALLET} id={ID} onBack={() => {}} />)
  return page()
}

afterEach(cleanup)

describe("the token a deposit is shown in is the server's asset", () => {
  it.each([
    ["list", (over: object) => list([entry(over)])],
    ["details", (over: object) => details(entry(over))],
  ] as const)(
    "%s: an EURC deposit never says USDC or HOLLAR",
    (_name, view) => {
      for (const over of [
        {},
        { flushes: [flush()] },
        { status: "depositing", label: "Depositing" },
        { status: "queued_on_hydration", label: "Queued", flushes: [flush()] },
        { status: "waiting_deposit_limit", label: "Waiting" },
        { status: "needs_attention", detail: "mint_cancelled" },
        { status: "needs_attention", detail: "below_flush_minimum" },
        { status: "checking", detail: "flush_held" },
      ]) {
        const shown = view(over)
        expect(shown).toContain("50 EURC")
        expect(shown).not.toMatch(/USDC|HOLLAR/)
        cleanup()
      }
    },
  )

  it.each([undefined, "usdc"])(
    "a EUR deposit with asset %s is a USDC deposit, never EURC",
    (asset) => {
      for (const shown of [
        list([entry({ asset })]),
        details(entry({ asset })),
      ]) {
        expect(shown).toContain("50 USDC")
        expect(shown).not.toContain("EURC")
      }
    },
  )

  it("an unknown asset shows its label but no token amount and no token name", () => {
    const odd = { asset: "eurq", flushes: [flush()], label: "Server words" }
    for (const view of [() => list([entry(odd)]), () => details(entry(odd))]) {
      const shown = view()
      expect(shown).toContain("Server words")
      expect(shown).toContain(copy["bank.history.amountUnknown"])
      expect(shown).not.toMatch(/USDC|EURC|HOLLAR|49\.9|\b50\b/)
      cleanup()
    }
  })
})

describe("what an EURC deposit paid into the wallet", () => {
  const destination = () => copy["bank.deposit.summary.receivedEurc"]

  it("credited: the payout of its transfer, with the fee", () => {
    const shown = details(entry({ flushes: [flush()] }))
    expect(shown).toContain(`${destination()}49.9 EURC`)
    expect(shown).toContain("0.1 EURC")
    expect(shown).not.toContain(copy["bank.history.flush.shared"])
  })

  it("a shared transfer is never shown as this deposit's own amount", () => {
    const shown = details(
      entry({
        flushes: [
          flush({ amount: "90000000", payout: "89900000", shared: true }),
        ],
      }),
    )
    expect(shown).toContain(`${destination()}Part of 89.9 EURC`)
    expect(shown).toContain(copy["bank.history.flush.shared"])
  })

  it("nothing is called received before the server says credited", () => {
    for (const status of [
      "queued_on_hydration",
      "needs_attention",
      "checking",
    ]) {
      const shown = details(entry({ status, flushes: [flush()] }))
      expect(shown).toContain("0.1 EURC")
      expect(shown).not.toContain(destination())
      expect(shown).not.toMatch(/49\.9 EURC received/)
      cleanup()
    }
  })

  it("without flushes the amount is marked as before the fee", () => {
    const shown = details(entry())
    expect(shown).not.toContain(destination())
    expect(shown).toContain(
      `${copy["bank.deposit.summary.creditedEurc"]}50 EURC`,
    )
    expect(document.querySelector("[data-flush]")).toBeNull()
  })

  it("flushes on a USDC deposit are ignored", () => {
    const shown = details(entry({ asset: "usdc", flushes: [flush()] }))
    expect(document.querySelector("[data-flush]")).toBeNull()
    expect(shown).toContain(`${copy["bank.deposit.summary.credited"]}50 USDC`)
  })
})

describe("the wait of an EURC deposit", () => {
  const waits = {
    depositing: copy["bank.history.depositingEurc"],
    queued_on_hydration: copy["bank.history.waitingEurc"],
  }

  it.each([
    ["depositing", "queued_on_hydration"],
    ["queued_on_hydration", "depositing"],
  ] as const)("%s tells its own wait", (status, other) => {
    expect(list([entry({ status })])).toContain(waits[status])
    expect(list([entry({ status })])).not.toContain(waits[other])
    cleanup()
    expect(details(entry({ status }))).toContain(waits[status])
    cleanup()
    const usdc = list([entry({ status, asset: "usdc" })])
    expect(usdc).not.toContain(waits[status])
  })

  it.each(["arrived", "credited", "needs_attention", "checking", "brand_new"])(
    "%s promises nothing",
    (status) => {
      const shown = list([entry({ status })])
      for (const wait of Object.values(waits)) {
        expect(shown).not.toContain(wait)
      }
    },
  )

  it("held money has its own copy, not the generic one", () => {
    const shown = details(entry({ status: "checking", detail: "flush_held" }))
    expect(shown).toContain(copy["bank.history.detail.flush_held"])
    expect(shown).not.toContain(copy["bank.history.detail.other"])
  })
})

describe("money not matched to a bank transfer", () => {
  const group = (asset: string) =>
    document.querySelector(`[data-unattributed="${asset}"]`)?.textContent ?? ""

  it("each asset has its own section, one transaction can stand in two", () => {
    list([], [unattributed({ asset: undefined }), unattributed()])
    expect(group("usdc")).toContain("3 USDC")
    expect(group("usdc")).not.toContain("EURC")
    expect(group("eurc")).toContain("3 EURC")
    expect(group("eurc")).not.toContain("USDC")
    expect(group("unknown")).toBe("")
  })

  it("an unknown asset is listed without a token", () => {
    list([], [unattributed({ asset: "eurq" })])
    expect(group("unknown")).toContain("Arrived")
    expect(page()).not.toMatch(/USDC|EURC|HOLLAR/)
  })
})
