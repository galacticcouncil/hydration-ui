import { queryOptions } from "@tanstack/react-query"
import {
  erc20Abi,
  getContract,
  type Hex,
  parseAbiItem,
  zeroAddress,
} from "viem"

import {
  EXECUTION_CONTROLLER_ABI,
  MAIN_DEBT_ABI,
  POOL_ABI,
  SUBLOOP_ABI,
  VAULT_ABI,
  YIELD_ACCOUNTING_ABI,
} from "@/modules/strategies/juicer/config/abi"
import {
  HOLLAR_ADDRESS,
  POOL_ADDRESS,
  SUBLOOP_ADDRESS,
} from "@/modules/strategies/juicer/config/constants"
import { type JuicerVaultConfig } from "@/modules/strategies/juicer/config/vaults"
import {
  DEFAULT_BAND,
  type DeploymentState,
  type HeadroomState,
  relevers,
} from "@/modules/strategies/juicer/utils/headroomExit"
import { juicerQueryKeys } from "@/modules/strategies/juicer/utils/queryKeys"
import { TProviderContext } from "@/providers/rpcProvider"

/**
 * What a headroom exit is judged on, at one block, with how the keeper will
 * deploy waiting credit before the exit starts.
 */
export type HeadroomSnapshot = HeadroomState & {
  /** the block's timestamp, ms: exits start relative to it */
  observedAt: number
}

const REBALANCED = parseAbiItem(
  "event Rebalanced(uint256 ltvBefore, uint256 ltvAfter)",
)
/** how far back the vault's rebalances are read to time the keeper */
const CADENCE_WINDOW_BLOCKS = 3_000n
const CADENCE_GAPS = 20
/**
 * a longer pause between rebalances means nothing was waiting to deploy: with
 * credit waiting the keeper borrows a slice every 6-54 s (4.lark)
 */
const IDLE_GAP_SECONDS = 90

// block timestamps never change; keep them for the session
const blockTimes = new Map<bigint, number>()

/**
 * Seconds per deploying rebalance: each borrows one entry slice the moment the
 * lane admits it, faster than the loop then buys with it. They come in pairs
 * (6 s then 54 s apart on 4.lark), so the rate is the mean gap, not the median.
 * Unknown, it deploys at once: the earliest the headroom can close.
 */
const measureDeploySeconds = async (
  evm: TProviderContext["evm"],
  vault: Hex,
  head: bigint,
) => {
  const logs = await evm.getLogs({
    address: vault,
    event: REBALANCED,
    fromBlock: head > CADENCE_WINDOW_BLOCKS ? head - CADENCE_WINDOW_BLOCKS : 0n,
    toBlock: head,
  })
  const blocks = [...new Set(logs.map((l) => l.blockNumber))]
    .filter((b): b is bigint => b !== null)
    .slice(-(CADENCE_GAPS + 1))
  await Promise.all(
    blocks
      .filter((b) => !blockTimes.has(b))
      .map(async (b) =>
        blockTimes.set(
          b,
          Number((await evm.getBlock({ blockNumber: b })).timestamp),
        ),
      ),
  )
  const gaps = blocks
    .slice(1)
    .map((b, i) => blockTimes.get(b)! - blockTimes.get(blocks[i]!)!)
    .filter((gap) => gap > 0 && gap <= IDLE_GAP_SECONDS)
  return gaps.length === 0
    ? 0
    : gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length
}

/** How the keeper deploys into the vault's loop: its slice and pace. */
const readDeployment = async (
  evm: TProviderContext["evm"],
  vault: JuicerVaultConfig,
  credit: bigint,
  head: bigint,
): Promise<DeploymentState> => {
  const options = { blockNumber: head }
  const subLoop = getContract({
    address: SUBLOOP_ADDRESS,
    abi: SUBLOOP_ABI,
    client: evm,
  })
  const readSliceHollar = async () => {
    const [controller, primeAToken] = await Promise.all([
      subLoop.read.executionController(options),
      subLoop.read.primeAToken(options),
    ])
    const execution = getContract({
      address: controller,
      abi: EXECUTION_CONTROLLER_ABI,
      client: evm,
    })
    // the entry lane each rebalance's borrow is fitted to
    const lane = await execution.read.lane([
      SUBLOOP_ADDRESS,
      HOLLAR_ADDRESS,
      primeAToken,
    ])
    const [, , sliceHollar] = await execution.read.limits([lane], options)
    return sliceHollar
  }
  const [sliceHollar, sliceSeconds] = await Promise.all([
    readSliceHollar(),
    measureDeploySeconds(evm, vault.vaultAddress, head),
  ])
  return { credit, sliceHollar, sliceSeconds }
}

/** What a waiting exit is judged on as the keeper will start it, at one block. */
export const exitHeadroomQuery = (
  { isReady, evm }: TProviderContext,
  vault: JuicerVaultConfig,
) =>
  queryOptions({
    queryKey: juicerQueryKeys.exitHeadroom(vault.vaultAddress),
    enabled: isReady,
    queryFn: async (): Promise<HeadroomSnapshot | null> => {
      const block = await evm.getBlock()
      const options = { blockNumber: block.number }
      const subLoop = getContract({
        address: SUBLOOP_ADDRESS,
        abi: SUBLOOP_ABI,
        client: evm,
      })
      const contract = getContract({
        address: vault.vaultAddress,
        abi: VAULT_ABI,
        client: evm,
      })
      const [
        [enabled, gapBps],
        band,
        [collateral, aToken, mainDebt, accounting],
      ] = await Promise.all([
        // off, or a loop from before headroom exits: every exit unwinds, and
        // its claim on the loop is still what the estimate needs
        subLoop.read
          .exitHeadroom([vault.vaultAddress], options)
          .catch(() => [false, 0] as const),
        // the headroom cap sits at its delever point; a loop from before
        // per-vault bands keeps the original one, as CompoundLogic does
        subLoop.read.rebalanceBand([vault.vaultAddress], options).then(
          ([targetGapBps, releverGapBps, deleverGapBps]) => ({
            targetGapBps,
            releverGapBps,
            deleverGapBps,
          }),
          () => DEFAULT_BAND,
        ),
        Promise.all([
          contract.read.asset(),
          contract.read.collateralAToken(),
          contract.read.mainDebt(),
          contract.read.yieldAccounting(),
        ]),
      ])
      // not launched: no ledger to read, and no exits to judge
      if (mainDebt === zeroAddress) return null
      const balanceOf = (token: Hex) =>
        evm.readContract({
          address: token,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [vault.vaultAddress],
          ...options,
        })
      const ledger = getContract({
        address: mainDebt,
        abi: MAIN_DEBT_ABI,
        client: evm,
      })
      const fund = getContract({
        address: accounting,
        abi: YIELD_ACCOUNTING_ABI,
        client: evm,
      })
      const [
        reserveConfig,
        account,
        supplied,
        idle,
        roundingReserve,
        totalAssets,
        queuedCollateral,
        totalSupply,
        queuedShares,
        syntheticSupplied,
        loopShares,
        queuedDebt,
        reservedShares,
        sourceEquity,
        sourceShares,
        [activeDebt, , activeCash],
        protocolReserve,
        credit,
      ] = await Promise.all([
        evm.readContract({
          address: POOL_ADDRESS,
          abi: POOL_ABI,
          functionName: "getConfiguration",
          args: [collateral],
          ...options,
        }),
        evm.readContract({
          address: POOL_ADDRESS,
          abi: POOL_ABI,
          functionName: "getUserAccountData",
          args: [vault.vaultAddress],
          ...options,
        }),
        balanceOf(aToken),
        balanceOf(collateral),
        contract.read.roundingReserve(options),
        contract.read.totalAssets(options),
        contract.read.totalQueuedCollateral(options),
        contract.read.totalSupply(options),
        contract.read.totalQueuedShares(options),
        contract.read.syntheticSupplied(options),
        contract.read.loopShares(options),
        contract.read.totalQueuedDebt(options),
        fund.read.reservedShares(options),
        subLoop.read.equityOf([vault.vaultAddress], options),
        subLoop.read.sharesOf([vault.vaultAddress], options),
        ledger.read.activePosition(options),
        ledger.read.protocolReserve(options),
        contract.read.reinvestAssets(options),
      ])
      const state: HeadroomState = {
        headroomOn: enabled,
        gapBps,
        reserveConfig,
        band,
        supplied,
        idle,
        roundingReserve,
        totalAssets,
        queuedCollateral,
        supply: totalSupply - queuedShares,
        collateralBase: account[0],
        debtBase: account[1],
        syntheticSupplied,
        loopShares,
        reservedShares,
        sourceEquity,
        sourceShares,
        activeDebt,
        activeCash,
        queuedDebt,
        protocolReserve,
      }
      return {
        ...state,
        // the keeper deploys waiting credit, or relevers to the band target
        deployment:
          credit > 0n || relevers(state)
            ? await readDeployment(evm, vault, credit, block.number)
            : null,
        observedAt: Number(block.timestamp) * 1000,
      }
    },
    // consumers treat a missing snapshot as unknown headroom
    select: (snapshot) => snapshot ?? undefined,
    refetchInterval: 30_000,
  })
