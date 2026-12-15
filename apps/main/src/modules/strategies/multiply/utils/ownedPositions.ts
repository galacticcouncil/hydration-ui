import { range } from "remeda"
import { type Hex, type PublicClient } from "viem"

import { LOOPER_FACTORY_ABI } from "@/modules/strategies/multiply/config/abi"

/**
 * Ids of every position whose NFT `account` holds, closed ones included. Scans
 * `ownerOf` over every id, live because the NFT can be transferred.
 *
 * All reads start in one tick, so a client with `batch.multicall` folds them
 * into a few `eth_call`s; never await between them.
 */
// ponytail: O(ids ever minted) reads, one round trip; an indexer of Transfer events replaces it when that hurts
export const readOwnedPositionIds = async (
  evm: Pick<PublicClient, "readContract">,
  factory: Hex,
  account: string,
): Promise<bigint[]> => {
  const contract = { address: factory, abi: LOOPER_FACTORY_ABI } as const
  const nextId = await evm.readContract({ ...contract, functionName: "nextId" })
  const ids = range(1, Number(nextId)).map(BigInt)

  const owners = await Promise.all(
    ids.map((id) =>
      evm.readContract({ ...contract, functionName: "ownerOf", args: [id] }),
    ),
  )
  return ids.filter(
    (_, i) => owners[i]!.toLowerCase() === account.toLowerCase(),
  )
}
