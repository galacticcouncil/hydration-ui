import { describe, expect, it } from "vitest"

import { getWeekSparkline } from "@/modules/strategies/looper/utils/sparkline"

const HOUR = 60 * 60
const NOW = 1_000 * 24 * HOUR
const hourly = (closes: number[]) =>
  closes.map((close, i) => ({
    time: NOW - (closes.length - 1 - i) * HOUR,
    close,
  }))

describe("getWeekSparkline", () => {
  it("keeps every fourth close of the last 7 days, ending on the latest", () => {
    const month = hourly(Array.from({ length: 720 }, (_, i) => i + 1))
    const { points, change } = getWeekSparkline(month, NOW)!

    expect(points).toHaveLength(43)
    expect(points[0]!.time).toBe(NOW - 7 * 24 * HOUR)
    expect(points.at(-1)!.close).toBe(720)
    expect(change).toBeCloseTo(720 / 552 - 1, 6)
  })

  it("fits the domain to a volatile price but holds 2% for a stable one", () => {
    const volatile = getWeekSparkline(hourly([1, 1, 1, 1, 3]), NOW)!
    expect(volatile.domain).toEqual([1, 3])

    const [low, high] = getWeekSparkline(hourly([1, 1, 1, 1, 1]), NOW)!.domain
    expect(low).toBeCloseTo(0.99, 6)
    expect(high).toBeCloseTo(1.01, 6)
  })

  it("is null without two closes inside the window", () => {
    expect(getWeekSparkline([], NOW)).toBeNull()
    expect(getWeekSparkline(hourly([1]), NOW)).toBeNull()
    expect(
      getWeekSparkline(hourly([1, 2, 3, 4, 5]), NOW + 8 * 24 * HOUR),
    ).toBeNull()
  })
})
