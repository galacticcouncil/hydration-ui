import { range } from "remeda"
import { type Hex, type PublicClient } from "viem"

import { LOOPER_FACTORY_ABI } from "@/modules/strategies/looper/config/abi"

/** Reads started in one tick are folded by viem into multicalls. */
// ponytail: one read per id ever minted; an indexer of Transfer events would
// replace the scan
export const readOwnedPositionIds = async (
  evm: Pick<PublicClient, "readContract">,
  factory: Hex,
  account: Hex,
): Promise<bigint[]> => {
  const contract = { address: factory, abi: LOOPER_FACTORY_ABI } as const
  const [nextId, balance] = await Promise.all([
    evm.readContract({ ...contract, functionName: "nextId" }),
    evm.readContract({
      ...contract,
      functionName: "balanceOf",
      args: [account],
    }),
  ])
  if (balance === 0n) return []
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
