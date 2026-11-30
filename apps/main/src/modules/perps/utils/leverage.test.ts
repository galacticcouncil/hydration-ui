import { describe, expect, it } from "vitest"

import { getLeverageMarks } from "@/modules/perps/utils/leverage"

describe("getLeverageMarks", () => {
  it("spaces the marks evenly along the track", () => {
    expect(getLeverageMarks(40)).toEqual([1, 14, 27, 40])
    expect(getLeverageMarks(50)).toEqual([1, 17, 34, 50])
    expect(getLeverageMarks(10)).toEqual([1, 4, 7, 10])
    expect(getLeverageMarks(20)).toEqual([1, 7, 14, 20])
  })

  it("drops duplicate marks on low-max markets", () => {
    expect(getLeverageMarks(3)).toEqual([1, 2, 3])
    expect(getLeverageMarks(2)).toEqual([1, 2])
    expect(getLeverageMarks(1)).toEqual([1])
  })
})
