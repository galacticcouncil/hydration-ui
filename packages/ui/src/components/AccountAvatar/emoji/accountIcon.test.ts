import { describe, expect, it } from "vitest"

import { accountIcon } from "./accountIcon"

// Expectations pinned by running upstream snakewatch emojify.js once against
// each input's chain-native public key. This is a parity test: if the
// vendored array reorders or the derivation drifts, it fails.
describe("accountIcon", () => {
  it.each([
    ["ss58", "5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY", "🐷"],
    ["h160", "0x222222ff7Be76052e023Ec1a306fCca8F9659D80", "🦌"],
    ["solana", "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM", "🦎"],
    [
      "sui",
      "0x0000000000000000000000000000000000000000000000000000000000000002",
      "🐒",
    ],
  ])("derives the glyph for a %s address", (_, address, emoji) => {
    expect(accountIcon(address)).toEqual({ emoji })
  })

  it("prefers a plain-glyph degen override", () => {
    expect(
      accountIcon("7Hsq5RH9xUtPWFZMGXtoVWNd4CEjpJWsidf7bcGwNwdxp9Ha"),
    ).toEqual({ emoji: "🍺" })
  })

  it("prefers a discord-image degen override", () => {
    const icon = accountIcon("7MsLP8yfa4dzCAyBX5jxDk2UR7DEATQYNcfpMxgnRDWx6Xin")
    expect(icon).toHaveProperty("image")
    expect((icon as { image: string }).image).toContain("989553819539103764")
  })

  it.each([
    ["near", "alice.near"],
    ["zcash", "t1Hsc1LR8yKnbbe3twRp88p6vFfC5t7DLbs"],
    ["bitcoin P2PKH", "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa"],
    ["bitcoin P2SH", "3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy"],
    ["bitcoin uppercase segwit", "BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4"],
  ])("derives a stable glyph for a keyless %s address", (_, address) => {
    const icon = accountIcon(address)
    expect(icon).toHaveProperty("emoji")
    expect(accountIcon(address)).toEqual(icon)
  })

  it("returns null for an unresolvable address", () => {
    expect(accountIcon("7Hsq5RH9xUtPW")).toBeNull()
  })
})
