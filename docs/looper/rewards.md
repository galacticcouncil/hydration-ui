# Looper rewards

Does the looper contract handle claimable incentives, and can a user claim what a looped position earns? Checked 2026-12-14.

## Answer

- **Reward handling in the looper: no.** Nothing in its source mentions rewards, incentives or claiming, and open, deposit, withdraw and close do nothing about them.
- **Claim function: no.** But the NFT holder can claim through the position's generic `execute(address,uint256,bytes)`, so rewards are not locked in.
- **The position contract earns the rewards, not the user's wallet.** Each position is its own contract and its own Aave user.
- **The UI does not cover this.** Both claim flows look up the connected wallet only. The loop APY does include the incentives, so the UI shows a yield it gives no way to collect.
- **It matters for listed loops.** HUSDT.wh and HUSDC.wh loops against USDT/USDC meet the rules of the live PRIME programme. That programme pays the position address, and `close` does not forward the PRIME.

The looper is deployed on Lark 3 only. Its addresses have no code on mainnet, so no mainnet rewards are affected yet.

## Sources

| Short name | Source |
|---|---|
| `looper/` | `galacticcouncil/money-market`, `origin/hydration@60800b9` (local clone `gc-money-market`, not checked out) |
| RewardsController (RC) | `@aave/periphery-v3` source in `deployments/hydration/solcInputs/f83ccc030186e5b58439131350431de3.json`, same branch |
| `hydration-rewards` | `galacticcouncil/hydration-rewards@b1fe3bf` |
| URD | `morpho-org/universal-rewards-distributor@3de504b`, `src/UniversalRewardsDistributor.sol` |
| solady | `Vectorized/solady@acd959a`, the commit the looper pins |
| `hydration-node` | local `master@64f627a84` (v57.0.0) |
| UI | this repo, `feat/looper-ui@3e1d77fbc` |
| Chain | read-only `eth_call`: Lark 3 at blocks 145990-146022 and later, mainnet at 18130239 |

## 1. Contracts and deployment

- `LooperFactory` mints one NFT and one EIP-1167 clone per position (`looper/src/LooperFactory.sol:48-61`).
- `LooperPosition` is the clone implementation. `LooperLogic` is a library it delegatecalls (`looper/src/LooperLogic.sol:15-18`).
- Recorded Lark 3 addresses, built from commit `57a2bc6` (`looper/deployments/lark-3.json`):
  - Factory `0xfD5FA4b31258f6cC6Faa00C6d0a3847480435BA5`
  - Position implementation `0xAB90A501a5bcdFAe29c63d519B8746E87a9575C9`
  - Logic `0x30d154fB3DaA33cF3a3A23c0F89346dE9287f50f`
- **Source matches the deployment.** I compiled the source with solc 0.8.22 and the `foundry.toml` settings. All three runtime bytecodes equal the Lark 3 code, ignoring immutables, library links and the metadata hash. Between `57a2bc6` and `60800b9` only the deployment JSON changed.
- **UI address matches** (`apps/main/.env.production:19`). The UI's provider list also points at Lark 3 (`apps/main/src/config/rpc.ts:22`).
- **UI ABI** is a hand-written subset with no conflict found. It already has `execute(address,uint256,bytes)` (`apps/main/src/modules/strategies/multiply/config/abi.ts`, `LOOPER_POSITION_ABI`).
- One stale UI comment says the NFT is not enumerable (`useMultiplyPositions.ts`, doc comment). It is `ERC721Enumerable` (`LooperFactory.sol:20`).

## 2. Who holds the aTokens and debt

The per-position clone, in every variant:

| Action | Call | Line in `LooperLogic.sol` |
|---|---|---|
| Supply | `pool.supply(coll, amount, address(this), 0)` | 106 |
| Borrow | `pool.borrow(debt, amount, 2, 0, address(this))` | 611 |
| Repay | `pool.repay(debt, amount, 2, address(this))` | 607, 616 |
| Withdraw | `pool.withdraw(coll, amount, owner)` | 391, 411 |

The library runs by delegatecall, so `address(this)` is the position. The contract says so too: "The clone is the Aave user" (`looper/src/LooperPosition.sol:18-19`). Whoever holds the NFT owns the position (`LooperPosition.sol:183-185`).

## 3. Reward-related code

**None.** Searches that support this:

- `git grep -niE 'reward|incentiv|claim|setClaimer|rescue|skim'` over `looper/` (excluding `lib` and `deployments`) on `origin/hydration`, `origin/ys-looper-fixes`, `origin/feat/looper`, `origin/feat/looper2` and `ys-looper-6551`: no hits.
- `git log --all -i -G'reward|incentiv|claim' -- looper/src looper/script looper/test`: no commits, so it was never added and removed.
- The deployed bytecode of all three contracts lacks the selectors of `claimAllRewards`, `claimAllRewardsOnBehalf`, `claimAllRewardsToSelf`, `claimRewards` and `setClaimer`.

### What can move rewards

| Function | Access | Effect on rewards |
|---|---|---|
| `execute(address target, uint256 value, bytes data)` (`LooperPosition.sol:122-130`) | NFT holder, or the EntryPoint (solady `ERC4337.sol:181-185`), which is `address(0)` on Lark 3 | Calls any allowed target as the position |
| `executeBatch(Call[] calls)` (`LooperPosition.sol:132-137`) | Same | Same |
| `_sweep`, internal, run when a close finishes (`LooperLogic.sol:388-395`) | Reached through `close()` | Sends only the debt asset, raw collateral and fee asset to the holder |

`execute` refuses these targets: the position, the dispatch precompile, the pool, the position's own tokens, and any contract with a non-zero HDX allowance from the position (`LooperPosition.sol:309-319`). It also refuses approval and delegation selectors (`:297-305`). The RC is not refused.

### Claim through `execute`, simulated on Lark 3

For all 12 existing positions I ran `position.execute(RC, 0, claimAllRewards(assets, owner))` as an `eth_call`:

- From the NFT holder it succeeds, including on the two closed positions.
- From another address it reverts `Unauthorized`.
- The holder calling `claimAllRewardsOnBehalf` directly reverts. It needs a claimer set by the emission manager (RC `:39-42`, `:156-169`, `:179-182`), and every position's claimer is `address(0)`.

Every position had zero accrued at the time, so these runs prove access, not a non-zero payout.

## 4. What happens to the rewards

| | Aave incentives | PRIME programme (URD) |
|---|---|---|
| Accrues to | Position | Position |
| Live now | GDOT on aGDOT supply only, until 2027-01-15 14:00 UTC (mainnet and Lark 3) | PRIME on HUSDC, HUSDT, HUSDC.wh and HUSDT.wh supply, until 2027-01-15 16:00 UTC |
| Contract | RC `0x7472a3D0891Df2401D981A5954d07E364f05060F` | `0x5Ca17568846eD083Fd0eb307382C69232Bd787F0` |
| Who can claim | NFT holder, through the position | Anyone, for any account (URD `:115-117`) |
| Call | `position.execute(RC, 0, claimAllRewards([aToken, vDebt], recipient))` | `URD.claim(position, PRIME, claimable, proof)`, then `position.execute(PRIME, 0, transfer(recipient, amount))` |
| Paid to | Any recipient the caller names (RC `:147-153`) | The position only (URD `:133`) |

**During the position.** Rewards build up against the position address. Claiming Aave incentives to the holder's wallet does not touch the ladder's balances.

**After close.** Nothing is claimed or forwarded. Accrued Aave rewards stay booked to the position in the RC (`RewardsDistributor.sol:327-331`). The NFT is not burned, so the holder can still claim.

**If the NFT is sold.** The right to unclaimed rewards goes with it, because `owner()` is read live. This follows from the code; the contract does not mention it.

### By variant

- **HUSDT.wh / HUSDC.wh against USDT or USDC** (`config/pairs.ts:150-159`): no Aave stream, but they fit the PRIME programme.
  - The programme excludes accounts with more than $5 of HOLLAR debt (`hydration-rewards/programs/htoken-no-hollar-borrowers.yaml`). These loops borrow USDT or USDC.
  - Contracts are not excluded: the deny list is empty (`hydration-rewards/config/denylist.json`).
  - PRIME is not one of these positions' own tokens, so `execute(PRIME, transfer)` is allowed. Simulated OK on positions 7 and 8.
- **Any H-token against HOLLAR:** earns no PRIME, because of the HOLLAR rule.
- **GDOT collateral** (possible as a custom loop): earns the live GDOT stream. The reward is the position's own aToken (asset 69). Claimed to the holder it arrives normally. Claimed to the position, it becomes extra collateral that a close pays out.
- **PRIME/HOLLAR, vDOT/DOT, crypto loops:** no live rewards from either system.

### Not claimable rewards

- **Yield inside a token** (vDOT staking, PRIME yield, pool fees, interest on a pool's aTokens) is in the token's value. It reaches the holder through withdraw and close.
- **Liquidity-mining rewards** belong to farm deposits. The looper never makes one, so it earns none.

### Can anything be stranded?

- **Not permanently, in the cases above.** PRIME sent to the position waits for a transfer, and `close` leaves it there unless PRIME is one of the swept assets.
- **The factory holds nothing.** It transfers straight from the user to the position (`LooperFactory.sol:56-58`, `:67`).
- **There are no flash loans.** Leverage is built in steps through swap intents (`LooperLogic.sol:477-509`).
- **A small loss while unwinding (inference).** Each exit step reserves aTokens for the swap. For ERC20-backed assets the node moves them to a shared reserve account (`hydration-node/pallets/currencies/src/lib.rs:622-643`). Rewards for that short window should go to that account, not the position. Deadlines are 5 minutes (`LooperLogic.sol:24`), so the amount should be small.

## 5. What the UI needs

**Today's flow misses looped positions:**

- Aave claims read incentives for the connected address and claim from it (`modules/money-market/rewards/RewardsModal.tx.ts:32-46`; also `modules/portfolio/overview/Rewards/WalletRewardsSection.claim.ts:56-66`).
- PRIME claims look up the connected account in the tree (`api/rewardsDistributor.ts:367-374`, `:407`).
- The loop APY takes the collateral's supply rate including both incentives (`useMultiplyPairMetrics.ts:74-76`, `modules/money-market/apy/effectiveApy.ts:187-191`, `:207-242`).
- Closed positions are dropped from the list (`useMultiplyPositions.ts:123`), so rewards left after a close would be invisible.

**To cover them, with no contract change:**

1. Read `readUserIncentives(config, market, position.address)` for each position.
2. Build the claim with `buildClaimAllRewards({ userIncentives, to: wallet })`, then wrap each call in `position.execute`. The close flow already wraps gift transfers this way (`useMultiplyPositionWrites.ts:180-204`).
3. For PRIME, look up `claims[position]`, call `URD.claim`, then transfer the PRIME out with `execute`. Skip the transfer when PRIME is one of the position's own tokens, because `execute` refuses it; `close` handles it instead.
4. Include closed positions. A claim sent with `close` misses what accrues during the unwind, and PRIME becomes claimable only after the daily epoch and a 12-hour timelock.

Until that exists, consider leaving incentives out of the loop APY or labelling them.

## Not verified

- A claim with a non-zero amount through a position. No Lark 3 position has accrued rewards, and the node ignored `eth_call` state overrides.
- The full PRIME path for a position (tree entry, claim, transfer out). The programme snapshots mainnet, where no position exists. Only a zero-amount transfer was simulated.
- The size of the loss during unwinding, and whether Lark 3 runs the same node code as `64f627a84`.
- Whether the contract team plans a claim function, or a mainnet deployment with different code. Remote branch heads matched the local clone for the looper branches; open pull requests were not checked.
- The garden's looper review notes (`research/money-market-pr97-pashov-2026-11-13/`) say nothing about rewards. They cover an older commit, `63c8920`.
