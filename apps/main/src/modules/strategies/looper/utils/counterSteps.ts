export type CounterPoint = { block: bigint; value: bigint }

export type CounterStep = {
  block: bigint
  amount: bigint
}

export const findCounterSteps = async (
  lo: CounterPoint,
  hi: CounterPoint,
  read: (block: bigint) => Promise<CounterPoint>,
): Promise<CounterStep[]> => {
  if (hi.block <= lo.block || hi.value === lo.value) return []
  if (hi.block - lo.block === 1n)
    return [{ block: hi.block, amount: hi.value - lo.value }]
  const mid = await read((lo.block + hi.block) / 2n)
  const halves = await Promise.all([
    findCounterSteps(lo, mid, read),
    findCounterSteps(mid, hi, read),
  ])
  return halves.flat()
}
