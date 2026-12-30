import { type Ladder, type Stall } from "@/modules/strategies/looper/config/abi"

export type StatePoint = {
  block: bigint
  principal: bigint
  nonce: bigint
  ladder: Ladder
  stalled: Stall
}

/** Both ends inclusive, as `eth_getLogs` takes them. */
export type BlockWindow = { fromBlock: bigint; toBlock: bigint }

// getLogs takes 1-2 ms per block and only two run at a time, while a halving
// costs one ~40 ms read; much narrower windows split a ramp into more getLogs
export const MAX_LOG_WINDOW = 125n

// Every deposit or withdrawal raises the nonce, even when they cancel out in the
// principal. A ladder that ends moves only `ladder` or `stalled`.
const isSame = (a: StatePoint, b: StatePoint) =>
  a.principal === b.principal &&
  a.nonce === b.nonce &&
  a.ladder === b.ladder &&
  a.stalled === b.stalled

export const findChangedWindows = async <P extends StatePoint>(
  lo: P,
  hi: P,
  read: (block: bigint) => Promise<P>,
  maxWindow = MAX_LOG_WINDOW,
): Promise<BlockWindow[]> => {
  if (hi.block <= lo.block || isSame(lo, hi)) return []
  if (hi.block - lo.block <= maxWindow)
    return [{ fromBlock: lo.block + 1n, toBlock: hi.block }]
  const mid = await read((lo.block + hi.block) / 2n)
  const halves = await Promise.all([
    findChangedWindows(lo, mid, read, maxWindow),
    findChangedWindows(mid, hi, read, maxWindow),
  ])
  return halves.flat()
}
