import { describe, expect, it } from "vitest"

import {
  type FormAlert,
  pickAlerts,
} from "@/modules/strategies/multiply/utils/alerts"

const blocker = (description: string): FormAlert => ({
  blocks: true,
  variant: "error",
  description,
})
const info = (description: string): FormAlert => ({
  blocks: false,
  variant: "info",
  description,
})

describe("pickAlerts", () => {
  it("shows only the blocker over a health-factor info", () => {
    expect(pickAlerts([blocker("cantFill"), info("hf")])).toEqual([
      blocker("cantFill"),
    ])
  })

  it("shows the first blocker, skipping empty slots", () => {
    expect(
      pickAlerts([
        false,
        null,
        info("hf"),
        blocker("feeBudget"),
        blocker("overMax"),
      ]),
    ).toEqual([blocker("feeBudget")])
  })

  it("shows every info when nothing blocks", () => {
    expect(pickAlerts([undefined, info("hf"), info("notice")])).toEqual([
      info("hf"),
      info("notice"),
    ])
  })
})
