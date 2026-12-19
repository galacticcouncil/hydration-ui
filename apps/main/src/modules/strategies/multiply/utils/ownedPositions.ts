import { range } from "remeda"
import { type Hex, type PublicClient } from "viem"

import { LOOPER_FACTORY_ABI } from "@/modules/strategies/multiply/config/abi"

/**
 * Ids of every position whose NFT `account` holds, closed ones included. The NFT can be
 * transferred, so ownership is read live. Never await between reads: one tick is one multicall.
 */
// one read per id ever minted; an indexer of Transfer events would replace the scan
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
