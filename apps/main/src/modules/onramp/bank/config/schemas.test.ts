import { describe, expect, it } from "vitest"

import {
  buildFixtureOnboarding,
  FIXTURE_ADDRESS,
  FIXTURE_BANK_ACCOUNTS,
  FIXTURE_CREATE_BANK_ACCOUNT,
  FIXTURE_CUSTOMER_ID,
  FIXTURE_DELETE_BANK_ACCOUNT,
  FIXTURE_DEPOSIT_HISTORY,
  FIXTURE_DEPOSITS,
  FIXTURE_ONBOARDING_SEQUENCE,
  FIXTURE_ONRAMP_ACCOUNTS,
  FIXTURE_ONRAMP_VIEWS,
  FIXTURE_QUOTE,
  FIXTURE_RAMP_BUILT,
  FIXTURE_RAMPS,
  FIXTURE_UNBOUND_ONBOARDING,
  renderFixtureBindMessage,
  renderFixtureLoginMessage,
} from "@/modules/onramp/bank/config/fixtures"
import {
  bindChallengeResponseSchema,
  bindVerifyResponseSchema,
  challengeResponseSchema,
  createBankAccountResponseSchema,
  createCustomerResponseSchema,
  deleteBankAccountResponseSchema,
  depositsResponseSchema,
  listBankAccountsResponseSchema,
  listRampsResponseSchema,
  meResponseSchema,
  onboardingResponseSchema,
  onrampAccountsResponseSchema,
  onrampAccountViewSchema,
  rampBuildResponseSchema,
  rampQuoteResponseSchema,
  rampResponseSchema,
  sessionResponseSchema,
} from "@/modules/onramp/bank/config/schemas"

const NONCE = `0x${"ab".repeat(32)}`
const TIME = "2026-10-22T12:00:00.000Z"
const CHECKSUM_ADDRESS = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed"

describe("HBR fixtures parse with their route's schema", () => {
  it("auth, customer and bind", () => {
    expect(
      challengeResponseSchema.safeParse({
        nonce: NONCE,
        message: renderFixtureLoginMessage({
          checksumAddress: CHECKSUM_ADDRESS,
          nonce: NONCE,
          issuedAt: TIME,
          expiresAt: TIME,
        }),
        expiresAt: TIME,
      }).success,
    ).toBe(true)
    expect(
      sessionResponseSchema.safeParse({
        token: "a".repeat(43),
        expiresAt: TIME,
        h160: FIXTURE_ADDRESS,
      }).success,
    ).toBe(true)
    expect(
      meResponseSchema.safeParse({
        h160: FIXTURE_ADDRESS,
        customer: { id: FIXTURE_CUSTOMER_ID },
      }).success,
    ).toBe(true)
    expect(
      createCustomerResponseSchema.parse({
        customer: { id: FIXTURE_CUSTOMER_ID, type: "individual" },
      }).customer.type,
    ).toBe("individual")
    expect(
      bindChallengeResponseSchema.safeParse({
        nonce: NONCE,
        message: renderFixtureBindMessage({
          address: FIXTURE_ADDRESS,
          nonce: NONCE,
          issuedAt: TIME,
          expiresAt: TIME,
        }),
      }).success,
    ).toBe(true)
    expect(
      bindVerifyResponseSchema.safeParse({
        customer: { id: FIXTURE_CUSTOMER_ID },
        h160: FIXTURE_ADDRESS,
        chain: "hydration",
      }).success,
    ).toBe(true)
  })

  it("the login message keeps the doc's 11 lines", () => {
    const message = renderFixtureLoginMessage({
      checksumAddress: CHECKSUM_ADDRESS,
      nonce: NONCE,
      issuedAt: TIME,
      expiresAt: TIME,
    })
    expect(message.split("\n")).toHaveLength(11)
  })

  it("every onboarding read of the fixture sequence", () => {
    for (const step of [
      FIXTURE_UNBOUND_ONBOARDING,
      ...FIXTURE_ONBOARDING_SEQUENCE,
    ]) {
      const parsed = onboardingResponseSchema.parse(
        buildFixtureOnboarding({ type: "business", bound: true, ...step }),
      )
      expect(parsed.status).toBe(step.status)
      expect(parsed.links.kyc.readable).toBe(true)
    }
  })

  it("bank accounts, ramps and on-ramp", () => {
    expect(
      createBankAccountResponseSchema.safeParse(FIXTURE_CREATE_BANK_ACCOUNT)
        .success,
    ).toBe(true)
    expect(
      listBankAccountsResponseSchema.parse(FIXTURE_BANK_ACCOUNTS)
        .bankAccounts[0]?.status,
    ).toBe("active")
    expect(
      deleteBankAccountResponseSchema.parse(FIXTURE_DELETE_BANK_ACCOUNT).status,
    ).toBe("deactivated")
    expect(
      rampResponseSchema.parse({ ramp: FIXTURE_RAMP_BUILT }).ramp.status,
    ).toBe("built")
    expect(rampQuoteResponseSchema.safeParse(FIXTURE_QUOTE).success).toBe(true)
    expect(listRampsResponseSchema.safeParse(FIXTURE_RAMPS).success).toBe(true)
    const accounts = onrampAccountsResponseSchema.parse(
      FIXTURE_ONRAMP_ACCOUNTS,
    ).accounts
    expect(accounts.map((a) => a.status)).toEqual(["ready", "not_requested"])
    expect(accounts[0]?.instructions).not.toBeNull()
    expect(depositsResponseSchema.safeParse(FIXTURE_DEPOSITS).success).toBe(
      true,
    )
  })

  it("the build answer of API doc 4, its hex placeholders filled for the test", () => {
    const tx = {
      chainId: 222222,
      from: FIXTURE_ADDRESS,
      to: FIXTURE_ADDRESS,
      data: "0x",
      value: "0x0",
    }
    const parsed = rampBuildResponseSchema.parse({
      ramp: FIXTURE_RAMP_BUILT,
      approveTx: null,
      redeemTx: tx,
      ...FIXTURE_QUOTE,
      validUntil: FIXTURE_RAMP_BUILT.validUntil,
      hollarBurn: "25500000000000000000",
    })
    expect(parsed.redeemTx).toEqual(tx)
  })
})

describe("unknown enum values fail closed", () => {
  const onboarding = (patch: object) =>
    onboardingResponseSchema.parse({
      ...buildFixtureOnboarding({
        type: "individual",
        bound: true,
        status: "active",
        gate: "ok",
      }),
      ...patch,
    })

  it("an unknown onboarding stage and customer type read unknown", () => {
    const parsed = onboarding({
      status: "fully_approved_v2",
      customer: { id: FIXTURE_CUSTOMER_ID, type: "trust" },
    })
    expect(parsed.status).toBe("unknown")
    expect(parsed.customer.type).toBe("unknown")
  })

  it("an unknown ramp status reads unknown and keeps the server's label verbatim", () => {
    const { ramp } = rampResponseSchema.parse({
      ramp: {
        ...FIXTURE_RAMP_BUILT,
        status: "teleported",
        label: "Paid",
        tone: "celebrate",
      },
    })
    expect(ramp.status).toBe("unknown")
    expect(ramp.tone).toBe("unknown")
    expect(ramp.label).toBe("Paid")
  })

  it("an unknown bank-account, deposit and on-ramp status read unknown", () => {
    const account = listBankAccountsResponseSchema.parse({
      bankAccounts: [
        { ...FIXTURE_BANK_ACCOUNTS.bankAccounts[0], status: "frozen" },
      ],
    }).bankAccounts[0]
    expect(account?.status).toBe("unknown")

    const deposit = depositsResponseSchema.parse({
      deposits: [{ ...FIXTURE_DEPOSITS.deposits[0], status: "minted_twice" }],
      unattributed: [],
    }).deposits[0]
    expect(deposit?.status).toBe("unknown")

    const view = onrampAccountViewSchema.parse({
      ...FIXTURE_ONRAMP_ACCOUNTS.accounts[0],
      status: "ready_v2",
    })
    expect(view.status).toBe("unknown")
    expect(view.instructions).toBeNull()
  })

  it("a ready view whose instructions do not parse reads checking with none", () => {
    const view = onrampAccountViewSchema.parse({
      ...FIXTURE_ONRAMP_ACCOUNTS.accounts[0],
      instructions: { iban: "<placeholder>" },
    })
    expect(view.status).toBe("checking")
    expect(view.onrampAvailable).toBe(false)
    expect(view.instructions).toBeNull()
  })

  it("instructions on a view that is not ready are dropped", () => {
    const view = onrampAccountViewSchema.parse({
      ...FIXTURE_ONRAMP_ACCOUNTS.accounts[0],
      status: "preparing",
    })
    expect(view.status).toBe("preparing")
    expect(view.instructions).toBeNull()
  })

  it("a hosted link is kept only when it parses as https without userinfo", () => {
    const linkOf = (url: string) =>
      onboarding({
        links: { kyc: { url, readable: true }, tos: { url, readable: true } },
      }).links.kyc
    expect(linkOf("https://example.org/kyc")).toEqual({
      url: "https://example.org/kyc",
      readable: true,
    })
    for (const bad of [
      "https://user:pass@example.org/",
      "https://",
      "https//example.org",
      "javascript:alert(1)//https://",
      "HTTP://example.org/",
    ])
      expect(linkOf(bad)).toEqual({ url: null, readable: false })
  })

  it("an unreadable or non-https hosted link carries no url", () => {
    const parsed = onboarding({
      links: {
        kyc: { url: "https://example.org/", readable: false },
        tos: { url: "http://example.org/", readable: true },
      },
    })
    expect(parsed.links.kyc).toEqual({ url: null, readable: false })
    expect(parsed.links.tos).toEqual({ url: null, readable: false })
  })
})

describe("the asset of an on-ramp account", () => {
  const ready = FIXTURE_ONRAMP_VIEWS.ready

  it("is the server's, whatever the currency", () => {
    expect(onrampAccountViewSchema.parse(ready("eur"))).toMatchObject({
      status: "ready",
      asset: "eurc",
      minimumDeposit: "10000000",
    })
    expect(onrampAccountViewSchema.parse(ready("eur", "usdc")).asset).toBe(
      "usdc",
    )
  })

  it("absent on a ready view means usdc; not ready means not known", () => {
    const { asset: _asset, ...older } = ready("eur")
    expect(onrampAccountViewSchema.parse(older)).toMatchObject({
      status: "ready",
      asset: "usdc",
    })
    expect(
      onrampAccountViewSchema.parse(FIXTURE_ONRAMP_VIEWS.preparing("eur"))
        .asset,
    ).toBeNull()
  })

  it.each([
    ["eur", "eurq"],
    ["eur", "EURC"],
    ["eur", null],
    ["usd", "eurc"],
  ] as const)(
    "%s with asset %j: checking, no bank details",
    (currency, asset) => {
      expect(
        onrampAccountViewSchema.parse({ ...ready(currency), asset }),
      ).toMatchObject({
        status: "checking",
        onrampAvailable: false,
        instructions: null,
        minimumDeposit: null,
        asset: null,
      })
    },
  )
})

describe("the asset and the flushes of a deposit", () => {
  const entries = depositsResponseSchema.parse(FIXTURE_DEPOSIT_HISTORY).deposits

  it("the fixtures carry a queued, a credited and a shared EURC deposit", () => {
    const eurc = entries.filter((entry) => entry.asset === "eurc")
    expect(
      eurc.map(({ status, flushes }) => [status, flushes?.[0]?.shared]),
    ).toEqual([
      ["credited", false],
      ["credited", true],
      ["credited", true],
      ["queued_on_hydration", false],
    ])
  })

  it("a malformed flush fails the answer, an absent list stays absent", () => {
    const answer = (flushes: unknown) => ({
      deposits: [{ ...FIXTURE_DEPOSITS.deposits[0], asset: "eurc", flushes }],
      unattributed: [],
    })
    expect(
      depositsResponseSchema.parse(answer(undefined)).deposits[0]?.flushes,
    ).toBeUndefined()
    expect(
      depositsResponseSchema.safeParse(
        answer([{ amount: "1", fee: "1", payout: "-1", shared: false }]),
      ).success,
    ).toBe(false)
  })
})

describe("quote.bankAmount (API doc 4, #159)", () => {
  const withBank = (bankAmount: unknown) => ({
    ...FIXTURE_QUOTE,
    quote: { ...FIXTURE_QUOTE.quote, bankAmount },
  })

  it("the doc's example is a decimal string with exactly 2 decimals", () => {
    expect(rampQuoteResponseSchema.parse(FIXTURE_QUOTE).quote.bankAmount).toBe(
      "25.48",
    )
  })

  it("is kept as the string the server sent", () => {
    expect(
      rampQuoteResponseSchema.parse(withBank("25.49")).quote.bankAmount,
    ).toBe("25.49")
  })

  it.each(["25.5", "25", "25.480", "-1.00", "1e2", ".50", "", 25.48])(
    "refuses %j: a malformed money figure fails the whole quote",
    (value) => {
      expect(rampQuoteResponseSchema.safeParse(withBank(value)).success).toBe(
        false,
      )
    },
  )

  it("may be absent: nothing is invented", () => {
    const { bankAmount: _gone, ...quote } = FIXTURE_QUOTE.quote
    const parsed = rampQuoteResponseSchema.parse({ ...FIXTURE_QUOTE, quote })
    expect(parsed.quote.bankAmount).toBeUndefined()
  })
})

describe("bank account status address_invalid (API doc 4, GET /v1/bank-accounts, #157)", () => {
  it("is its own status, never unknown and never active", () => {
    const parsed = listBankAccountsResponseSchema.parse({
      bankAccounts: FIXTURE_BANK_ACCOUNTS.bankAccounts.map((a) => ({
        ...a,
        status: "address_invalid",
      })),
    })
    expect(parsed.bankAccounts[0]?.status).toBe("address_invalid")
    // an unrecognised status still fails closed
    expect(
      listBankAccountsResponseSchema.parse({
        bankAccounts: FIXTURE_BANK_ACCOUNTS.bankAccounts.map((a) => ({
          ...a,
          status: "brand_new",
        })),
      }).bankAccounts[0]?.status,
    ).toBe("unknown")
  })
})
