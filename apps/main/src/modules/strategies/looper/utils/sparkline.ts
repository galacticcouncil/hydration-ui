const WEEK_S = 7 * 24 * 60 * 60
const POINT_STEP = 4
const MIN_RANGE = 0.02

export type PricePoint = { time: number; close: number }

export const getWeekSparkline = (series: PricePoint[], nowS: number) => {
  const week = series.filter(({ time }) => time >= nowS - WEEK_S)
  const points = week.filter((_, i) => (week.length - 1 - i) % POINT_STEP === 0)

  const first = points[0]
  const last = points.at(-1)
  if (!first || !last || first === last) return null

  const closes = points.map(({ close }) => close)
  const min = Math.min(...closes)
  const max = Math.max(...closes)
  const middle = (min + max) / 2
  const half = Math.max(max - min, middle * MIN_RANGE) / 2

  return {
    points,
    change: last.close / first.close - 1,
    domain: [middle - half, middle + half] as [number, number],
  }
}

export const priceChangeToken = (change: number) =>
  change < 0 ? "details.values.negative" : "details.values.positive"
