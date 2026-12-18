/**
 * Slider marks for the leverage popover: 1×, a third and two thirds of the way
 * along the track, and the market's max, rounded to whole leverage. Low-max
 * markets collapse the duplicates (max 3× gives 1×, 2×, 3×).
 */
export const getLeverageMarks = (maxLeverage: number): number[] => {
  const max = Math.max(1, Math.floor(maxLeverage))
  const marks = [0, 1, 2, 3].map((i) => Math.round(1 + ((max - 1) * i) / 3))
  return [...new Set(marks)]
}
