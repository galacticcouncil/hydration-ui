import {
  markets,
  readReserves,
  summarizeReserves,
} from "@galacticcouncil/money-market/core"
import {
  type MoneyMarketConnection,
  moneyMarketKeys,
  RESERVES_STALE_TIME,
  useMarketPositions,
  useMarketReserves,
  useMoneyMarket,
} from "@galacticcouncil/money-market/react"
import {
  type EvmCall,
  type MarketDescriptor,
  type MarketPositions,
} from "@galacticcouncil/money-market/types"
import {
  getAssetIdFromAddress,
  safeConvertAnyToH160,
} from "@galacticcouncil/utils"
import { useAccount, useEvmAddress } from "@galacticcouncil/web3-connect"
import { queryOptions, useQueries, useQuery } from "@tanstack/react-query"
import Big from "big.js"
import { getUnixTime } from "date-fns"
import { millisecondsInHour, millisecondsInMinute } from "date-fns/constants"
import { useCallback, useMemo } from "react"
import {
  encodeFunctionData,
  erc20Abi,
  type Hex,
  isAddress,
  zeroHash,
} from "viem"

import { AAVE_GAS_LIMIT } from "@/api/aave"
import {
  claimsFileSchema,
  getAccruedRewards,
  getHollarDebtUsd,
  getOwedReward,
  getRewardsClaimStatus,
  getRewardsProgramApr,
  getRewardsReadTime,
  getRewardsRetryInterval,
  getRewardsRootsRefetchInterval,
  getRewardsTokenAddress,
  getScaledHollarDebt,
  hasRewardsProgramEnded,
  isRewardsLatestStale,
  latestFileSchema,
  PROGRAM_ASSET_UNDERLYING,
  type RewardsAccruedStage,
  type RewardsClaimsFile,
  type RewardsClaimStatus,
  type RewardsIncentive,
  type RewardsLatestFile,
  type RewardsPendingRoot,
  suppliesRewardsProgramAsset,
} from "@/api/rewardsDistributor.utils"
import { ENV } from "@/config/env"
import { useAssets } from "@/providers/assetsProvider"
import { type TProviderContext, useRpcProvider } from "@/providers/rpcProvider"
import { scaleHuman } from "@/utils/formatting"

const DISTRIBUTOR_ADDRESS = ENV.VITE_REWARDS_DISTRIBUTOR_ADDRESS
const DATA_URL = ENV.VITE_REWARDS_DISTRIBUTOR_URL.replace(/\/+$/, "")
const IS_CONFIGURED = !!DISTRIBUTOR_ADDRESS && !!DATA_URL

// Morpho's Universal Rewards Distributor, the calls the app makes.
const DISTRIBUTOR_ABI = [
  {
    type: "function",
    name: "root",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "pendingRoot",
    stateMutability: "view",
    inputs: [],
    outputs: [
      { name: "root", type: "bytes32" },
      { name: "ipfsHash", type: "bytes32" },
      { name: "validAt", type: "uint256" },
    ],
  },
  {
    type: "function",
    name: "timelock",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "claimed",
    stateMutability: "view",
    inputs: [
      { name: "account", type: "address" },
      { name: "reward", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "claim",
    stateMutability: "nonpayable",
    inputs: [
      { name: "account", type: "address" },
      { name: "reward", type: "address" },
      { name: "claimable", type: "uint256" },
      { name: "proof", type: "bytes32[]" },
    ],
    outputs: [{ name: "amount", type: "uint256" }],
  },
] as const

// The chain is picked at run time and the address at build time, so every key
// carries the chain the answer was read from.
const queryKey = ({ genesisHash }: TProviderContext, ...rest: string[]) => [
  "rewardsDistributor",
  genesisHash,
  DISTRIBUTOR_ADDRESS ?? "",
  ...rest,
]

const fetchPublicFile = async (path: string): Promise<unknown> => {
  const res = await fetch(`${DATA_URL}/${path}`)
  // not written yet: no root accepted, or no snapshot taken
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Rewards file ${path}: HTTP ${res.status}`)
  return res.json()
}

/** Whether the distributor exists on the connected chain. */
export const rewardsDistributorDeployedQuery = (rpc: TProviderContext) =>
  queryOptions({
    queryKey: queryKey(rpc, "deployed"),
    enabled: rpc.isReady && IS_CONFIGURED,
    staleTime: Infinity,
    queryFn: async () => {
      if (!DISTRIBUTOR_ADDRESS) return false
      const code = await rpc.evm.getCode({ address: DISTRIBUTOR_ADDRESS })
      return !!code && code !== "0x"
    },
  })

/** The root claims are made against. A newer one may wait out its timelock. */
export const rewardsDistributorRootQuery = (
  rpc: TProviderContext,
  isDeployed: boolean,
) =>
  queryOptions({
    queryKey: queryKey(rpc, "root"),
    enabled: rpc.isReady && isDeployed,
    staleTime: 5 * millisecondsInMinute,
    queryFn: async () => {
      if (!DISTRIBUTOR_ADDRESS) return null
      const root = await rpc.evm.readContract({
        address: DISTRIBUTOR_ADDRESS,
        abi: DISTRIBUTOR_ABI,
        functionName: "root",
      })
      return root === zeroHash ? null : root
    },
  })

/**
 * The root waiting out the timelock and the unix time, in seconds, from which
 * anyone may accept it; null when there is none. The owner can revoke it.
 * Read for a connected account only, with the live root, which it keeps fresh.
 */
export const rewardsDistributorPendingRootQuery = (
  rpc: TProviderContext,
  isDeployed: boolean,
  account: Hex | undefined,
) =>
  queryOptions({
    queryKey: queryKey(rpc, "pendingRoot"),
    enabled: rpc.isReady && isDeployed && !!account,
    staleTime: millisecondsInMinute,
    // from the last read and not the clock, so it is the same on every render
    refetchInterval: ({ state }) =>
      getRewardsRootsRefetchInterval(state.data?.validAt, state.dataUpdatedAt),
    queryFn: async (): Promise<RewardsPendingRoot | null> => {
      if (!DISTRIBUTOR_ADDRESS) return null
      const [root, , validAt] = await rpc.evm.readContract({
        address: DISTRIBUTOR_ADDRESS,
        abi: DISTRIBUTOR_ABI,
        functionName: "pendingRoot",
      })
      // The live root is read after it and put in its own query, which the
      // claim reads too. A root accepted between the two reads is then pending
      // and live at once, which counts once; in the other order it would be
      // neither, and its amount would show as not claimable yet.
      const liveRoot = await rpc.evm.readContract({
        address: DISTRIBUTOR_ADDRESS,
        abi: DISTRIBUTOR_ABI,
        functionName: "root",
      })
      rpc.queryClient.setQueryData(
        rewardsDistributorRootQuery(rpc, isDeployed).queryKey,
        liveRoot === zeroHash ? null : liveRoot,
      )

      if (validAt === 0n) return null
      // a pending zero hash would leave nothing claimable and has no tree
      return { root: root === zeroHash ? null : root, validAt: Number(validAt) }
    },
  })

/**
 * Seconds between a root's submission and the time it may be accepted from.
 * Read for a connected account only.
 */
export const rewardsDistributorTimelockQuery = (
  rpc: TProviderContext,
  isDeployed: boolean,
  account: Hex | undefined,
) =>
  queryOptions({
    queryKey: queryKey(rpc, "timelock"),
    enabled: rpc.isReady && isDeployed && !!account,
    // only the owner changes it
    staleTime: millisecondsInHour,
    queryFn: async () => {
      if (!DISTRIBUTOR_ADDRESS) throw new Error("No rewards distributor")
      const timelock = await rpc.evm.readContract({
        address: DISTRIBUTOR_ADDRESS,
        abi: DISTRIBUTOR_ABI,
        functionName: "timelock",
      })
      return Number(timelock)
    },
  })

/** Every account's cumulative amount and proof under one root. */
export const rewardsDistributorClaimsQuery = (
  rpc: TProviderContext,
  root: Hex | null | undefined,
) =>
  queryOptions({
    queryKey: queryKey(rpc, "claims", root ?? ""),
    enabled: !!root,
    // a root's file never changes; a missing one may still be on its way
    staleTime: ({ state }) => (state.data ? Infinity : millisecondsInMinute),
    queryFn: async () => {
      const json = await fetchPublicFile(`trees/${root}.json`)
      if (json === null) return null

      const file = claimsFileSchema.parse(json)
      if (file.root.toLowerCase() !== root?.toLowerCase()) {
        throw new Error(`Rewards tree ${root} holds root ${file.root}`)
      }
      return file
    },
  })

/** Prefix of every account's claimed amount, to invalidate after a claim. */
export const rewardsDistributorAccountKey = (rpc: TProviderContext) =>
  queryKey(rpc, "account")

/** What the account has claimed, and the balances a claim depends on. */
export const rewardsDistributorAccountQuery = (
  rpc: TProviderContext,
  reward: Hex | undefined,
  account: Hex | undefined,
) =>
  queryOptions({
    queryKey: [
      ...rewardsDistributorAccountKey(rpc),
      account ?? "",
      reward ?? "",
    ],
    enabled: rpc.isReady && !!reward && !!account,
    staleTime: millisecondsInMinute,
    queryFn: async () => {
      if (!DISTRIBUTOR_ADDRESS) throw new Error("No rewards distributor")
      if (!reward || !account) throw new Error("No reward or account")

      const [claimed, accountBalance, distributorBalance] = await Promise.all([
        rpc.evm.readContract({
          address: DISTRIBUTOR_ADDRESS,
          abi: DISTRIBUTOR_ABI,
          functionName: "claimed",
          args: [account, reward],
        }),
        rpc.evm.readContract({
          address: reward,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [account],
        }),
        rpc.evm.readContract({
          address: reward,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [DISTRIBUTOR_ADDRESS],
        }),
      ])

      return { claimed, accountBalance, distributorBalance }
    },
  })

/** Who is earning as of the newest hourly snapshot, and each asset's budget. */
export const rewardsDistributorLatestQuery = (
  rpc: TProviderContext,
  isDeployed: boolean,
) =>
  queryOptions({
    queryKey: queryKey(rpc, "latest"),
    enabled: isDeployed,
    staleTime: 5 * millisecondsInMinute,
    refetchInterval: 5 * millisecondsInMinute,
    queryFn: async () => {
      const json = await fetchPublicFile("latest.json")
      return json === null ? null : latestFileSchema.parse(json)
    },
  })

/** The reward token's price at the money market's oracle, which values the snapshots too. */
export const findRewardPriceUsd = (
  reserves: ReadonlyArray<{ underlyingAsset: string; priceInUsd: string }>,
  reward: string,
) =>
  reserves.find(
    ({ underlyingAsset }) =>
      underlyingAsset.toLowerCase() === reward.toLowerCase(),
  )?.priceInUsd

/**
 * The reward token's price in the main market, whichever market a page has
 * selected: the program runs on that market's reserves only. Summarised once
 * per read, since a price does not accrue between reads.
 */
export const useRewardPriceUsd = (reward: string | undefined) => {
  const { data: marketReserves } = useMarketReserves(markets.hydration_v3)

  return useMemo(() => {
    if (!marketReserves || !reward) return undefined

    return findRewardPriceUsd(
      summarizeReserves({
        ...marketReserves,
        currentTimestamp: Math.floor(Date.now() / 1000),
      }),
      reward,
    )
  }, [marketReserves, reward])
}

/**
 * The given account, else the connected wallet's, as an H160. Lowercase: the
 * claim and snapshot files key their accounts that way.
 */
const useRewardsAccountAddress = (override?: string) => {
  const { account } = useAccount()
  const address =
    override !== undefined
      ? override.toLowerCase()
      : account
        ? safeConvertAnyToH160(account.address).toLowerCase()
        : ""

  return isAddress(address) ? address : undefined
}

export type RewardsDistributorAccountEntry = {
  /** Lowercase, as the files key their accounts. */
  account: Hex
  /** The cumulative amount and proof under the tree's root, if it lists the account. */
  claim: { claimable: bigint; proof: Hex[] } | undefined
  /** Raw estimate earned in the open epoch so far; 0 when none. */
  accruing: bigint
  /** The newest snapshot's entry; absent before the account's first one. */
  status: RewardsLatestFile["accounts"][string] | undefined
}

/** What the live tree and latest.json hold for one account, whatever its case. */
export const getRewardsDistributorAccountEntry = ({
  account,
  liveTree,
  latest,
}: {
  account: string
  liveTree: RewardsClaimsFile | null | undefined
  latest: RewardsLatestFile | null | undefined
}): RewardsDistributorAccountEntry => {
  const key = account.toLowerCase() as Hex
  const entry = liveTree?.claims[key]

  return {
    account: key,
    claim: entry
      ? { claimable: BigInt(entry.claimable), proof: entry.proof }
      : undefined,
    accruing: BigInt(latest?.openEpoch?.accruing?.[key] ?? 0),
    status: latest?.accounts[key],
  }
}

export type RewardsDistributorClaim = {
  status: RewardsClaimStatus
  /** The reward token's id in the asset registry, "" when it is not known. */
  assetId: string
  symbol: string
  /** Unclaimed amount in the reward token's own units. */
  owed: string
  /** Its value at the money market's price, "0" when there is none. */
  owedUsd: string
}

type ClaimCall = {
  /** The root the proof was built under. */
  root: Hex
  account: Hex
  reward: Hex
  claimable: bigint
  proof: Hex[]
}

const useRewardsDistributorState = (accountOverride?: string) => {
  const rpc = useRpcProvider()
  const { getAsset } = useAssets()
  const account = useRewardsAccountAddress(accountOverride)

  const { data: isDeployed = false } = useQuery(
    rewardsDistributorDeployedQuery(rpc),
  )
  const { data: root } = useQuery(rewardsDistributorRootQuery(rpc, isDeployed))
  const { data: file } = useQuery(rewardsDistributorClaimsQuery(rpc, root))

  const entry = account ? file?.claims[account] : undefined
  const reward = entry ? file?.reward : undefined

  const { data: state } = useQuery(
    rewardsDistributorAccountQuery(rpc, reward, account),
  )

  const asset = reward ? getAsset(getAssetIdFromAddress(reward)) : undefined

  return useMemo(() => {
    // without the registry entry there are no decimals to show the amount in
    if (!root || !account || !reward || !entry || !state || !asset) {
      return { status: "none" as const, asset, owed: 0n, call: null }
    }

    const claimable = BigInt(entry.claimable)
    const owed = getOwedReward(claimable, state.claimed)
    const status = getRewardsClaimStatus({
      owed,
      accountBalance: state.accountBalance,
      distributorBalance: state.distributorBalance,
      existentialDeposit: BigInt(asset.existentialDeposit),
    })

    const call: ClaimCall = {
      root,
      account,
      reward,
      // the cumulative amount the proof was built for, not what is still owed
      claimable,
      proof: entry.proof,
    }

    return { status, asset, owed, call }
  }, [account, asset, entry, reward, root, state])
}

/** An account's unclaimed rewards on the distributor; the connected wallet's by default. */
export const useRewardsDistributorClaim = (
  account?: string,
): RewardsDistributorClaim => {
  const { status, asset, owed, call } = useRewardsDistributorState(account)
  const rewardPriceUsd = useRewardPriceUsd(call?.reward)

  return useMemo(() => {
    const owedHuman = asset ? scaleHuman(owed, asset.decimals) : "0"

    return {
      status,
      assetId: asset?.id ?? "",
      symbol: asset?.symbol ?? "",
      owed: owedHuman,
      owedUsd: rewardPriceUsd
        ? Big(owedHuman).times(rewardPriceUsd).toString()
        : "0",
    }
  }, [asset, owed, rewardPriceUsd, status])
}

const buildClaimCall = async (
  rpc: TProviderContext,
  { root, account, reward, claimable, proof }: ClaimCall,
): Promise<EvmCall | undefined> => {
  if (!DISTRIBUTOR_ADDRESS) throw new Error("No rewards distributor")

  // A root accepted since the proof was loaded makes the claim revert; the
  // fresh root moves the hooks on to its tree, and the next attempt uses that.
  const currentRoot = await rpc.queryClient.fetchQuery({
    ...rewardsDistributorRootQuery(rpc, true),
    staleTime: 0,
  })
  if (currentRoot !== root) return undefined

  const args = [account, reward, claimable, proof] as const

  return {
    to: DISTRIBUTOR_ADDRESS,
    data: encodeFunctionData({
      abi: DISTRIBUTOR_ABI,
      functionName: "claim",
      args,
    }),
    abi: DISTRIBUTOR_ABI.filter(({ name }) => name === "claim"),
    functionName: "claim",
    args,
    gasLimit: AAVE_GAS_LIMIT,
  }
}

/**
 * Builds the account's claim as a call for a money-market action plan, or
 * nothing when the claim would revert: nothing owed, below the existential
 * deposit, underfunded, or a replaced root.
 */
export const useGetRewardsDistributorClaimCall = (account?: string) => {
  const rpc = useRpcProvider()
  const { status, call } = useRewardsDistributorState(account)

  return useCallback(async () => {
    if (status !== "claimable" || !call) return undefined
    return buildClaimCall(rpc, call)
  }, [call, rpc, status])
}

export type RewardsDistributorAccrued = {
  /** The reward token's id in the asset registry, "" when it is not known. */
  assetId: string
  symbol: string
  /** In the order they become claimable; empty when all earned is claimable. */
  stages: {
    stage: RewardsAccruedStage
    /** In the reward token's own units; an estimate while accruing. */
    amount: string
    /** When it should become claimable; absent when unknown or not ahead. */
    claimableAt: Date | undefined
  }[]
}

const NO_ACCRUED: RewardsDistributorAccrued = {
  assetId: "",
  symbol: "",
  stages: [],
}

/**
 * A root's tree as the accrued hook reads it, for a connected account only.
 * One that failed to load or is not served yet is asked for again, which the
 * claim's own read of the same query leaves to the next mount.
 */
export const rewardsDistributorAccruedTreeQuery = (
  rpc: TProviderContext,
  root: Hex | null | undefined,
  account: Hex | undefined,
) =>
  queryOptions({
    ...rewardsDistributorClaimsQuery(rpc, account ? root : undefined),
    refetchInterval: ({ state }) => getRewardsRetryInterval(state),
  })

/** The account's claimed amount as the accrued hook reads it: again after a read that failed. */
export const rewardsDistributorAccruedAccountQuery = (
  rpc: TProviderContext,
  reward: Hex | undefined,
  account: Hex | undefined,
) =>
  queryOptions({
    ...rewardsDistributorAccountQuery(rpc, reward, account),
    refetchInterval: ({ state }) => getRewardsRetryInterval(state),
  })

/**
 * The accrued hook's answer from what it has read. Nothing without the
 * registry's entry for the reward token, as for the claim, whose amount the
 * block would otherwise show as zero above rewards that are owed.
 */
export const getRewardsDistributorAccrued = ({
  account,
  asset,
  ...reads
}: Omit<Parameters<typeof getAccruedRewards>[0], "account"> & {
  account: string | undefined
  asset: { id: string; symbol: string; decimals: number } | undefined
}): RewardsDistributorAccrued => {
  if (!account || !asset) return NO_ACCRUED

  return {
    assetId: asset.id,
    symbol: asset.symbol,
    stages: getAccruedRewards({ account, ...reads }).map(
      ({ stage, amount, claimableAt }) => ({
        stage,
        amount: scaleHuman(amount, asset.decimals),
        claimableAt:
          claimableAt === undefined ? undefined : new Date(claimableAt),
      }),
    ),
  }
}

/**
 * What an account has earned on the distributor and cannot claim yet; the
 * connected wallet's by default.
 */
export const useRewardsDistributorAccrued = (
  accountOverride?: string,
): RewardsDistributorAccrued => {
  const rpc = useRpcProvider()
  const { getAsset } = useAssets()
  const account = useRewardsAccountAddress(accountOverride)

  const { data: isDeployed = false } = useQuery(
    rewardsDistributorDeployedQuery(rpc),
  )
  const { data: pending, dataUpdatedAt: pendingReadAt } = useQuery(
    rewardsDistributorPendingRootQuery(rpc, isDeployed, account),
  )
  // the same query as the claim's, so the lines and the amount above them
  // count from one root; the read of the pending root keeps it fresh
  const { data: liveRoot } = useQuery(
    rewardsDistributorRootQuery(rpc, isDeployed),
  )
  const { data: timelock } = useQuery(
    rewardsDistributorTimelockQuery(rpc, isDeployed, account),
  )
  const { data: latest, dataUpdatedAt: latestReadAt } = useQuery(
    rewardsDistributorLatestQuery(rpc, isDeployed),
  )

  // roots that are the same one share a query
  const { data: liveTree } = useQuery(
    rewardsDistributorAccruedTreeQuery(rpc, liveRoot, account),
  )
  const { data: pendingTree } = useQuery(
    rewardsDistributorAccruedTreeQuery(rpc, pending?.root, account),
  )
  const { data: closedTree } = useQuery(
    rewardsDistributorAccruedTreeQuery(rpc, latest?.latestTree?.root, account),
  )

  const reward = getRewardsTokenAddress({ liveTree, pendingTree, latest })
  const { data: state } = useQuery(
    rewardsDistributorAccruedAccountQuery(rpc, reward, account),
  )
  const asset = reward ? getAsset(getAssetIdFromAddress(reward)) : undefined

  // Times are judged as of the newest read instead of a ticking clock, so a
  // line changes when a read does. The pending root is next read 75 seconds
  // after its validAt, so its line can name that time for about a minute
  // after it has passed, and in a hidden tab until the tab is shown again.
  const now = getRewardsReadTime(pendingReadAt, latestReadAt)

  return useMemo(
    () =>
      getRewardsDistributorAccrued({
        account,
        asset,
        claimed: state?.claimed,
        timelock,
        now,
        liveRoot,
        liveTree,
        pending,
        pendingTree,
        latest,
        closedTree,
      }),
    [
      account,
      asset,
      closedTree,
      latest,
      liveRoot,
      liveTree,
      now,
      pending,
      pendingTree,
      state?.claimed,
      timelock,
    ],
  )
}

export type RewardsProgram = {
  /** Why the connected account earns nothing, when it supplies and does not. */
  notEarningReason: string | undefined
  /**
   * The newest snapshot found too much HOLLAR debt, which has been repaid
   * since: the account earns again from the next hourly check.
   */
  earningResumes: boolean
  /**
   * Supplies an earning asset now, undefined until read. Notices are for such
   * an account only: the file lists an excluded account whatever it holds.
   */
  suppliesEarningAsset: boolean | undefined
  /** HOLLAR debt now over the counted markets, in dollars; suppliers only. */
  hollarDebtUsd: string | undefined
  maxHollarDebtUsd: string
  latest: RewardsLatestFile | undefined
}

/** The account's positions now, as far as the program's rule looks at them. */
export type RewardsProgramLive =
  | { supplies: false }
  | {
      supplies: true
      /** Over the markets the program counts, in dollars. */
      hollarDebtUsd: string
    }

const NO_PROGRAM: RewardsProgram = {
  notEarningReason: undefined,
  earningResumes: false,
  suppliesEarningAsset: undefined,
  hollarDebtUsd: undefined,
  maxHollarDebtUsd: "0",
  latest: undefined,
}

/**
 * The program as the account meets it, from latest.json and the time it was
 * read at, in milliseconds. Nothing once the file is stale or the program has
 * ended: no rate then, and no account is told that it earns nothing.
 *
 * Both are judged at the read and not by a running clock, so the answer is
 * the same on every render between two reads.
 *
 * Positions now, when known, decide the HOLLAR rule, as the next hourly check
 * will see them; only the file knows an exclusion.
 */
export const getRewardsProgram = ({
  latest,
  account,
  readAt,
  live,
}: {
  latest: RewardsLatestFile | null | undefined
  /** Lowercase, as the file keys its accounts. */
  account: string | undefined
  readAt: number
  live?: RewardsProgramLive
}): RewardsProgram => {
  if (
    !latest ||
    isRewardsLatestStale(latest.asOf.hour, readAt) ||
    hasRewardsProgramEnded(latest.program, readAt)
  ) {
    return NO_PROGRAM
  }

  const status = account ? latest.accounts[account] : undefined
  const fileReason =
    status?.earning === false ? (status.reason ?? "unknown") : undefined
  const maxHollarDebtUsd = latest.program.maxHollarDebtUsd
  const hollarDebtUsd = live?.supplies ? live.hollarDebtUsd : undefined

  if (!live || (fileReason !== undefined && fileReason !== "hollar_debt")) {
    return {
      notEarningReason: fileReason,
      earningResumes: false,
      suppliesEarningAsset: live?.supplies,
      hollarDebtUsd,
      maxHollarDebtUsd,
      latest,
    }
  }

  // only more than the allowance disqualifies, as at the runner
  const isOverAllowance =
    live.supplies && Big(live.hollarDebtUsd).gt(maxHollarDebtUsd)

  return {
    notEarningReason: isOverAllowance ? "hollar_debt" : undefined,
    earningResumes:
      live.supplies && !isOverAllowance && fileReason === "hollar_debt",
    suppliesEarningAsset: live.supplies,
    hollarDebtUsd,
    maxHollarDebtUsd,
    latest,
  }
}

/** What the program tells an account about a change to its HOLLAR debt. */
export type HollarDebtChangeNotice = "notEarning" | "earningResumes"

/**
 * What changing the HOLLAR debt by `changeUsd` (negative for a repay) means for
 * a supplier's rewards; nothing when its earning does not change.
 */
export const getHollarDebtChangeNotice = (
  {
    latest,
    notEarningReason,
    earningResumes,
    suppliesEarningAsset,
    hollarDebtUsd,
    maxHollarDebtUsd,
  }: RewardsProgram,
  changeUsd: string,
): HollarDebtChangeNotice | undefined => {
  if (!latest || !suppliesEarningAsset || hollarDebtUsd === undefined) {
    return undefined
  }
  // an exclusion is the denylist's, and no amount of debt changes it
  if (notEarningReason !== undefined && notEarningReason !== "hollar_debt") {
    return undefined
  }

  // only more than the allowance disqualifies, as at the runner
  if (Big(hollarDebtUsd).plus(changeUsd).gt(maxHollarDebtUsd)) {
    return "notEarning"
  }

  return notEarningReason === "hollar_debt" || earningResumes
    ? "earningResumes"
    : undefined
}

/**
 * A market's reserves under the money market's own query, read only while
 * `enabled`: the HOLLAR rule needs them only where the account holds debt.
 */
const hollarDebtReservesQuery = (
  config: MoneyMarketConnection["config"],
  market: MarketDescriptor,
  enabled: boolean,
) =>
  queryOptions({
    queryKey: moneyMarketKeys.reserves(market.market),
    queryFn: () => readReserves(config, market),
    staleTime: RESERVES_STALE_TIME,
    refetchInterval: RESERVES_STALE_TIME,
    enabled,
  })

const hasHollarDebt = (
  data: MarketPositions | undefined,
  market: MarketDescriptor,
) =>
  getScaledHollarDebt(data?.positions ?? [], market.addresses.HOLLAR_TOKEN) > 0n

/**
 * The account's positions now, under the money market's query keys so its own
 * actions refresh them; GIGAHDX and BIL are read for a supplier only.
 */
const useRewardsProgramLive = (
  latest: RewardsLatestFile | undefined,
): RewardsProgramLive | undefined => {
  const { config } = useMoneyMarket()
  const evmAddress = useEvmAddress()
  // the money market's own form of the address, which its query keys carry
  const user =
    latest && evmAddress && isAddress(evmAddress) ? evmAddress : undefined

  // the markets whose HOLLAR debt the program counts, as the rewards runner's
  // config/mainnet.json lists them; the earning assets are in the main one
  const { hydration_v3: main, gigahdx_v3: gigahdx, bil_v3: bil } = markets

  const { data: mainData } = useMarketPositions(user, main)
  const underlyings = useMemo(
    () =>
      Object.keys(latest?.assets ?? {}).flatMap(
        (name) => PROGRAM_ASSET_UNDERLYING[name] ?? [],
      ),
    [latest],
  )
  const supplies = mainData
    ? suppliesRewardsProgramAsset(mainData.positions, underlyings)
    : undefined

  const debtUser = supplies ? user : undefined
  const { data: gigahdxData } = useMarketPositions(debtUser, gigahdx)
  const { data: bilData } = useMarketPositions(debtUser, bil)

  const { data: mainReserves } = useQuery(
    hollarDebtReservesQuery(
      config,
      main,
      !!debtUser && hasHollarDebt(mainData, main),
    ),
  )
  const { data: gigahdxReserves } = useQuery(
    hollarDebtReservesQuery(
      config,
      gigahdx,
      !!debtUser && hasHollarDebt(gigahdxData, gigahdx),
    ),
  )
  const { data: bilReserves } = useQuery(
    hollarDebtReservesQuery(
      config,
      bil,
      !!debtUser && hasHollarDebt(bilData, bil),
    ),
  )

  return useMemo(() => {
    if (supplies === undefined) return undefined
    if (!supplies) return { supplies: false }
    if (!mainData || !gigahdxData || !bilData) return undefined

    const hollarDebtUsd = getHollarDebtUsd(
      [
        { market: main, data: mainData, reserves: mainReserves },
        { market: gigahdx, data: gigahdxData, reserves: gigahdxReserves },
        { market: bil, data: bilData, reserves: bilReserves },
      ].map(({ market, data, reserves }) => ({
        hollar: market.addresses.HOLLAR_TOKEN,
        positions: data.positions,
        reserves,
      })),
      getUnixTime(Date.now()),
    )

    return hollarDebtUsd === undefined
      ? undefined
      : { supplies: true, hollarDebtUsd }
  }, [
    bil,
    bilData,
    bilReserves,
    gigahdx,
    gigahdxData,
    gigahdxReserves,
    main,
    mainData,
    mainReserves,
    supplies,
  ])
}

/**
 * The reward program's newest snapshot, left out once stale or ended, with the
 * HOLLAR rule judged on the account's positions now once they are read.
 * Another account than the connected wallet is judged from the file alone:
 * only the wallet's own money-market positions are read.
 */
export const useRewardsProgram = (accountOverride?: string): RewardsProgram => {
  const rpc = useRpcProvider()
  const account = useRewardsAccountAddress(accountOverride)

  const { data: isDeployed = false } = useQuery(
    rewardsDistributorDeployedQuery(rpc),
  )
  const { data: latest, dataUpdatedAt } = useQuery(
    rewardsDistributorLatestQuery(rpc, isDeployed),
  )

  const fromFile = useMemo(
    () => getRewardsProgram({ latest, account, readAt: dataUpdatedAt }),
    [account, dataUpdatedAt, latest],
  )
  const live = useRewardsProgramLive(
    accountOverride === undefined ? fromFile.latest : undefined,
  )

  return useMemo(
    () =>
      live
        ? getRewardsProgram({ latest, account, readAt: dataUpdatedAt, live })
        : fromFile,
    [account, dataUpdatedAt, fromFile, latest, live],
  )
}

/**
 * The program's yearly rate per reserve, keyed by the reserve's lowercase
 * underlying address. Empty for an account the program does not pay.
 */
export const getRewardsProgramIncentives = (
  { latest, notEarningReason }: RewardsProgram,
  rewardPriceUsd: string | undefined,
) => {
  const incentives = new Map<string, RewardsIncentive>()
  if (!latest || notEarningReason || !rewardPriceUsd) return incentives

  for (const [name, { budgetPerDay, eligibleUsd }] of Object.entries(
    latest.assets,
  )) {
    const underlying = PROGRAM_ASSET_UNDERLYING[name]
    const apr = getRewardsProgramApr({
      budgetPerDay,
      eligibleUsd,
      rewardDecimals: latest.reward.decimals,
      rewardPriceUsd,
    })

    if (underlying && apr) {
      incentives.set(underlying, {
        incentiveAPR: apr,
        rewardTokenAddress: latest.reward.address,
        rewardTokenSymbol: latest.reward.symbol,
      })
    }
  }

  return incentives
}

/**
 * What the program pays the connected account on each main-market reserve, to
 * add to that reserve's own supply incentives. The reserves of another market
 * are not in it, whatever their addresses: read it for the main market only.
 */
export const useRewardsProgramIncentives = () => {
  const program = useRewardsProgram()
  const rewardPriceUsd = useRewardPriceUsd(program.latest?.reward.address)

  return useMemo(
    () => getRewardsProgramIncentives(program, rewardPriceUsd),
    [program, rewardPriceUsd],
  )
}

export type RewardsDistributorAccount = RewardsDistributorAccountEntry & {
  /** Raw amounts; undefined until read. */
  claimed: bigint | undefined
  /** The account's own balance of the reward token. */
  balance: bigint | undefined
}

/**
 * The distributor's figures for several accounts at once, such as looper
 * positions: each one's claim and proof under the live root, open-epoch
 * estimate, snapshot status, claimed amount and reward-token balance. The
 * files and roots are the queries every other hook reads.
 */
export const useRewardsDistributorAccounts = (accounts: readonly string[]) => {
  const rpc = useRpcProvider()
  const { getAsset } = useAssets()

  const { data: isDeployed = false } = useQuery(
    rewardsDistributorDeployedQuery(rpc),
  )
  const { data: root } = useQuery(rewardsDistributorRootQuery(rpc, isDeployed))
  const { data: liveTree } = useQuery(rewardsDistributorClaimsQuery(rpc, root))
  const { data: latest } = useQuery(
    rewardsDistributorLatestQuery(rpc, isDeployed),
  )

  const reward = isDeployed
    ? getRewardsTokenAddress({ liveTree, pendingTree: undefined, latest })
    : undefined
  const asset = reward ? getAsset(getAssetIdFromAddress(reward)) : undefined

  const keys = accounts.map((account) => account.toLowerCase() as Hex)
  const states = useQueries({
    queries: keys.map((account) =>
      rewardsDistributorAccountQuery(rpc, reward, account),
    ),
    combine: (results) => results.map(({ data }) => data),
  })

  const data = useMemo(
    () =>
      keys.map(
        (account, i): RewardsDistributorAccount => ({
          ...getRewardsDistributorAccountEntry({ account, liveTree, latest }),
          claimed: states[i]?.claimed,
          balance: states[i]?.accountBalance,
        }),
      ),
    // keys is a new array each render; its contents are what matter
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [keys.join(), liveTree, latest, states],
  )

  return {
    /** False on a chain without the distributor, where nothing is shown. */
    isDeployed,
    distributor: DISTRIBUTOR_ADDRESS,
    root,
    liveTree,
    latest,
    reward,
    asset,
    /** The distributor's own balance of the reward token, which a claim draws on. */
    distributorBalance: states.find(Boolean)?.distributorBalance,
    accounts: data,
  }
}
