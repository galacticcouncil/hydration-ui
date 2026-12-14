import { chunk, range } from "remeda"
import { type Hex, type PublicClient } from "viem"

import { LOOPER_FACTORY_ABI } from "@/modules/strategies/multiply/config/abi"

// lark3 caps a JSON-RPC batch at 10 and Multicall3 is not deployed.
export const SCAN_CHUNK = 10

/**
 * Every position whose NFT `account` holds, closed ones included. Scans
 * `ownerOf` over every id, live because the NFT can be transferred.
 */
export const readOwnedPositions = async (
  evm: Pick<PublicClient, "readContract">,
  factory: Hex,
  account: string,
): Promise<{ id: bigint; address: Hex }[]> => {
  const contract = { address: factory, abi: LOOPER_FACTORY_ABI } as const
  const nextId = await evm.readContract({ ...contract, functionName: "nextId" })

  const owned: bigint[] = []
  for (const ids of chunk(range(1, Number(nextId)), SCAN_CHUNK)) {
    const owners = await Promise.all(
      ids.map((id) =>
        evm.readContract({
          ...contract,
          functionName: "ownerOf",
          args: [BigInt(id)],
        }),
      ),
    )
    owners.forEach((owner, i) => {
      if (owner.toLowerCase() === account.toLowerCase())
        owned.push(BigInt(ids[i]!))
    })
  }

  return Promise.all(
    owned.map(async (id) => ({
      id,
      address: await evm.readContract({
        ...contract,
        functionName: "predict",
        args: [id],
      }),
    })),
  )
}
