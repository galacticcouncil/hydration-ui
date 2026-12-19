# Looper PRIME rewards

Can the looper UI show and claim the PRIME that looper positions earn? This covers both the expected rate and daily earnings, and what is accrued or claimable. Checked 2026-12-16 on mainnet, after the simple looper launched there. This file follows up `docs/looper/rewards.md` (2026-12-14), which covered Lark 3 only.

## Answer

- **Yes, with no contract change.** The rewards runner treats a position like any other supplier. Once the runner has taken a snapshot that includes a position, that position's address appears in `latest.json` (status and estimated accrual) and, after an epoch closes, in `trees/<root>.json` (cumulative amount and Merkle proof). The UI can read these entries by position address instead of by wallet.
- **Claiming takes two calls in one batch:** `URD.claim(position, PRIME, claimable, proof)` pays the position, then `position.execute(PRIME, 0, transfer(owner, amount))` moves the PRIME to the owner's wallet. The first call is permissionless. The second is allowed for the NFT holder only, and only because PRIME is not one of the position's own tokens.
- **The earlier amount>0 failure is explained.** Position #2 holds 0 PRIME, so the transfer fails with `Tokens.BalanceTooLow`. The two other reverts are the contract's own guards: `Unauthorized` (caller is not the holder) and `TargetNotAllowed` (USDT is the position's debt token). They are not bugs.
- **No position can be checked end to end yet.** All three mainnet positions were opened after the newest snapshot (block 18,198,823). None appears in `latest.json` or in a tree yet.
- **The current UI shows PRIME in one place only, and for the wrong account.** The loop APY includes PRIME. That rate is gated on the wallet's own programme status, not the position's. The positions' claimable and accrued figures come only from the Aave RewardsController (GDOT stream), so PRIME never appears there.

## Sources

| Short name | Source |
|---|---|
| UI | this repo, `feat/looper-ui@f9a5c3572` |
| `looper/` | `galacticcouncil/money-market` `origin/hydration@60800b9`, local clone `~/Projects/gc-money-market`, fetched 2026-12-16 (`git ls-remote` heads match) |
| `hydration-rewards` | `galacticcouncil/hydration-rewards` `master@b1fe3bf` (2026-11-26), fresh clone |
| URD | `morpho-org/universal-rewards-distributor` `main@3de504b`, `src/UniversalRewardsDistributor.sol` |
| Files | `https://rewards.play.hydration.cloud/latest.json` (Last-Modified 2026-12-16 10:01 UTC) and `/trees/0x86c2…c144.json` |
| Chain | read-only `eth_call`, `eth_getLogs` and `eth_getCode` on `https://rpc.hydradx.cloud` (chain 222222), blocks 18,200,434–18,200,550. Lark 3 on `https://node3.lark.hydration.cloud` for the bytecode comparison |

## 1. How the money market gets PRIME today

- **Configuration.** Distributor `0x5Ca17568846eD083Fd0eb307382C69232Bd787F0`, data at `https://rewards.play.hydration.cloud` (`apps/main/.env.production:17-18`). Both are read in `apps/main/src/api/rewardsDistributor.ts:65-67`. Development has neither (`.env.development:17-18`), so the feature is mainnet-only.
- **Files and schemas** (`apps/main/src/api/rewardsDistributor.utils.ts`):
  - `latest.json`, format `hydration-rewards-latest/1` (`:52-108`). Fields:
    - `asOf {hour, block, blockTime}`, `reward`, `program` (`maxHollarDebtUsd`, `endsAt`)
    - `assets[name] = {budgetPerDay, eligibleUsd}`
    - `accounts[lowercase addr] = {earning, reason?, hollarDebtUsd}`
    - `latestTree {epoch, root}`
    - `openEpoch {id, start, end, snapshots, expectedSnapshots, accruing[lowercase addr] = raw}`
  - `trees/<root>.json`, format `hydration-rewards-claims/1` (`:35-50`): `claims[lowercase addr] = {claimable, proof[]}`, with the leaf `(address account, address reward, uint256 claimable)`.
- **Everything is keyed by the connected wallet.**
  - `useRewardsAccountAddress` converts the connected account to a lowercase H160 (`rewardsDistributor.ts:366-374`).
  - Claim: `file.claims[account]` (`:407`), then `claimed(account, reward)` and the balances (`:277-317`). The call is `claim(account, reward, claimable, proof)` (`:464-492`).
  - Accrued: `getAccruedRewards` with the live, pending and closed trees and `openEpoch.accruing` (`:585-660`, `rewardsDistributor.utils.ts:295+`).
  - Programme APR: `budgetPerDay / 10^decimals × 365 × price / eligibleUsd` (`rewardsDistributor.utils.ts:418-442`). Map names to reserves with `PROGRAM_ASSET_UNDERLYING`: `HUSDC.wh` is `0x…0072`, `HUSDT.wh` is `0x…0073` (`rewardsDistributor.ts:71-78`). The rate is dropped when the wallet has a `notEarningReason` (`:945-950`). That reason comes from the wallet's `accounts` entry and the wallet's live HOLLAR debt (`:710-760`, `:825-909`).
- **Where the rate enters every APY.** `ReserveApyProvider` reads `useRewardsProgramIncentives()` once (`modules/money-market/apy/ReserveApyProvider.tsx:73-85`). `useResolveReserveApy` then adds it to the supply rate of every reserve (`:289-303`, `effectiveApy.ts:207-242`).

## 2. How the looper UI shows rewards, and why PRIME is missing

- **Loop APY.** `useMultiplyPairMetrics` takes the collateral's `resolveApy(...).supply` (`modules/strategies/multiply/hooks/useMultiplyPairMetrics.ts:80-82`), under the page's `ReserveApyProvider` (`MultiplyPage.tsx:198-200`). For HUSDC.wh and HUSDT.wh loops, PRIME is already in the APY, but:
  - It is gated on the **wallet's** status. A wallet with more than $5 of HOLLAR debt sees no PRIME in the loop APY, even though the position, which borrows USDT or USDC, earns it.
  - The rate is not checked against the **loop's** debt. In advanced mode, a custom H-token/HOLLAR loop would show PRIME but earn none. The simple-mode groups `husdt-wh` and `husdc-wh` borrow only USDT.wh and USDC.wh (`config/pairs.ts:115`, `:161-170`), so the simple looper is not affected today.
- **Claimable rewards.**
  - `useMultiplyRewards` reads `readUserIncentives(config, market, position)` from the Aave RewardsController for each position the wallet holds (`hooks/useMultiplyRewards.ts:42-101`).
  - `buildPositionClaimCalls` wraps `claimAllRewards` in `position.execute` (`utils/rewards.ts:17-31`).
  - The RewardsController streams only GDOT, which is why only GDOT appears (see `docs/looper/rewards.md` §4). The URD is never queried for a position address.
- **Committed debug line.** `hooks/useMultiplyRewards.ts:94-95` reads `// TEMP: do not commit` and filters with `usd > 0 * MIN_CLAIMABLE_INCENTIVES_USDT`.

## 3. Mainnet positions and the rewards files

- **Factory.** The simple factory is `0xc9Efdc68F8a107A27aB4ac614Eb3c5eD25B95522` (`config/pairs.ts:28`). At block 18,200,438, `nextId()` returns 4. `PositionCreated` logs:

  | NFT | Position | Created at block | Owner (live `ownerOf`) | Collateral / debt (block 18,200,503–550) |
  |---|---|---|---|---|
  | 1 | `0xF0F87058E6C7962bc9E5deeE534AB9db199A0ab3` | 18,199,384 | `0x553F…7775` | 96,048.23 aHUSDC.wh / 81,202.04 USDC.wh debt |
  | 2 | `0x2BE60FfC04C12E078d5dF567757dD031b1CdA7C2` | 18,199,882 (tx `0xc3e4ab57…441b`) | `0x553F…7775` | 39,406.45 aHUSDC.wh / 33,252.16 USDT.wh debt |
  | 3 | `0xD3b11e2b5F7cCd013E3B6B74C3797c26B60DBbF8` | 18,200,079 | `0x553F…7775` | 364.67 aVDOT / 526.20 DOT debt |

- **NFT #2 parameters** from `params()`:
  - collateral `0x…0072` (2-Pool-HUSDC, the HUSDC.wh pool share), aToken `0x8894940B…AF4f`, asset 1114
  - debt `0x…0017` (USDT, asset 23), eMode 1, leverage 6.4e18
  - balances: 0 PRIME, 89.79 HDX
- **The runner will pick positions up.**
  - Holders are every address that received an earning aToken, taken from `Transfer` logs (`hydration-rewards/src/lib/holders.ts:1-15`, `:112-116`).
  - On mainnet, aToken `0x8894…AF4f` emitted 27 `Transfer` logs to position #2 in blocks 18,199,882–18,200,282. The first is a mint from `0x0` at 18,199,882.
  - Value is the gross `aToken.balanceOf` (`src/snapshot.ts:271-280`, `src/eligibility.ts:97-103`). Only HOLLAR variable debt on main, GIGAHDX and BIL counts against eligibility, with a $5 allowance (`src/snapshot.ts:8`, `src/eligibility.ts:112-124`, `programs/htoken-no-hollar-borrowers.yaml`).
  - The denylist is empty with `palletAccounts: false` (`config/denylist.json`). Nothing filters contracts: `getCode` appears only in `src/post-roots.ts:302`, for the distributor.
  - The deployed programme matches the cloned source: `latest.json` `program.sha256` = `0xf93a5dc2…dbb9` = `shasum -a 256 programs/htoken-no-hollar-borrowers.yaml`.
- **The files today** (`latest.json`, curl at 10:40 UTC):
  - `asOf.hour` is 2026-12-16 09:00 UTC, at block **18,198,823**. That is before all three positions were opened.
  - `accounts` has 180 entries (161 earning, 19 `hollar_debt`). `openEpoch` is `2026-12-15` (16:00 → 16:00 UTC, 18 of 24 snapshots), and `accruing` has 161 entries.
  - **None of the three position addresses is in `accounts`, `accruing` or the latest tree** (`trees/0x86c2…c144.json`, epoch 2026-12-14, 178 claims). The owner wallet is in all three: earning, 28.27 PRIME accruing, cumulative claimable 542.15 PRIME.
  - Snapshots are hourly, at one pseudo-random block chosen by the hash of the first block after the hour (`src/snapshot.ts:1-5`). Epochs close at 16:00 UTC (`epoch_start_hour_utc: 16`). The app models a timelock between a root's submission and its acceptance (`rewardsDistributor.ts:181-248`).
- **Expected figures for NFT #2.** These are estimates: PRIME at about $1.08 (Hydration explorer via the hydration MCP), and the aToken valued at about $1.
  - HUSDC.wh APR = 275.616 × 365 × 1.08 / 899,020.50 ≈ **12.1 %** on gross supply.
  - Share of the daily budget: 39,406 / 899,020 × 275.616 ≈ **12 PRIME/day**.
  - On equity (≈ 39,406 − 33,252 ≈ $6.2k), that is roughly **6.4 × 12.1 % ≈ 77 %**, before the base supply rate and borrow cost.
  - Positions 1 and 2 add about $135k to `eligibleUsd` for HUSDC.wh (899k → about 1.03M). The rate for every HUSDC.wh supplier then drops to about 10.5 %.

## 4. Contracts: who gets paid and how PRIME gets out

### The mainnet looper runs the reviewed source

There is no source for the mainnet deployment: no branch of `galacticcouncil/money-market` contains `c9Efdc68`. A bytecode comparison against the Lark 3 deployment, which `docs/looper/rewards.md` §1 showed equals source `57a2bc6`, gives:

- **Clone.** Position #2 is an EIP-1167 clone of `0xdae510c0e55d6d6c845366361ed3eb989a064cc0`.
- **Implementation.** That code is 22,226 bytes, the same length as Lark 3's `0xAB90…75C9`. All 37 differing byte runs are immutables: the linked LooperLogic address (`0x0892694d…677c` vs `0x30d154fb…f50f`), the implementation's own address, one 32-byte immutable, and the CBOR metadata hash.
- **LooperLogic** (22,429 bytes) differs in 3 runs (51 bytes). The **factory** (11,626 bytes) differs in 4 runs (92 bytes).
- The source of the reviewed branch therefore applies: `LooperPosition.sol` on `origin/hydration@60800b9`, unchanged in `looper/src` since `46436bb`.

### URD claim

- `claim(account, reward, claimable, proof)` checks the leaf `(account, reward, claimable)` against `root`. It then sends `claimable − claimed[account][reward]` to **`account`** with `safeTransfer`. The NatSpec says "Anyone can claim rewards on behalf of an account" (URD `:108-136`).
- The deployed distributor has the `claim` selector `0xfabed412`, which is `claim(address,address,uint256,bytes32[])`. So the position gets the PRIME, and anyone can trigger the claim.

### Moving PRIME to the owner

- `execute(target, value, data)` runs `_checkCall` and then solady's `execute`, which is owner- or EntryPoint-only (`looper/src/LooperPosition.sol:122-130`).
- `_checkTarget` refuses the position itself, the dispatch precompile, the pool, and the position's coll/aColl/debt/vDebt/fee tokens and their precompiles. It also refuses any target with a non-zero HDX allowance (`:307-319`).
- Selectors for approve, permit and delegation are refused (`:297-305`). `transfer` is not one of them.
- **PRIME (`0x…002b`) is not one of NFT #2's tokens, so the call is allowed.** The exception would be a PRIME-collateral loop (`prime-hollar`). There `execute(PRIME, …)` reverts `TargetNotAllowed`, but that loop borrows HOLLAR and earns no PRIME from the programme anyway.

### Simulations (`eth_call`, latest block, position #2, owner `0x553F…7775`)

| Call | From | Result | Decoded |
|---|---|---|---|
| `execute(PRIME, 0, transfer(owner, 0))` | owner | OK | |
| `execute(PRIME, 0, transfer(owner, 1 / 1000 / 10⁴ / 10⁶))` | owner | revert `0x034d00000000` | `DispatchError::Module{index 77 = Tokens, error 0 = BalanceTooLow}`: the position has 0 PRIME |
| `execute(PRIME, 0, transfer(owner, 0))` | `0x…0001` | revert `0x82b42900` | `Unauthorized()` (solady owner check) |
| `execute(USDT, 0, transfer(owner, 0))` | owner | revert `0xe356c1d3…0017` | `TargetNotAllowed(0x…0017)`: USDT is the debt token |
| `PRIME.transfer(position, 10⁶)` | owner | revert `0x034d00000000` | BalanceTooLow: the owner holds 0 PRIME too |
| `PRIME.transfer(owner / position, 10⁶)` | distributor | OK | positive control |
| `PRIME.transfer(position, 1 or 100)` | distributor | revert `0x034d05000000` | `Tokens.ExistentialDeposit` |

- The Tokens pallet index is 77 (`hydration-node/runtime/hydradx/src/lib.rs:219`). The error order is from `orml_tokens` `Error` (`BalanceTooLow` = 0, `ExistentialDeposit` = 5).
- **PRIME's minimum transfer to an empty account is 9,901 raw (0.009901 PRIME),** found by bisecting the distributor → position transfer.
- So the earlier "only amount 0 passes" result came from the position's empty balance, not from the looper. A claim of less than 0.0099 PRIME into an empty position would also revert, and so would a transfer of less than that to an owner who holds no PRIME. The app's claim status already models the existential deposit (`rewardsDistributor.ts:422-429`).

## 5. A UI approach that works with the current contracts

1. **Read the programme per position.** For each owned position (`useOwnedMultiplyPositions`, closed ones included), look up `latest.accounts[pos]`, `latest.openEpoch.accruing[pos]` and `tree.claims[pos]`, keyed by the lowercase position address. Then read `URD.claimed(pos, PRIME)` and `PRIME.balanceOf(pos)`.
   - The pure helpers already exist: `getOwedReward`, `getRewardsClaimStatus` and `getAccruedRewards` all take `account` as a parameter. Generalise the hooks in `api/rewardsDistributor.ts` to take an address instead of `useRewardsAccountAddress()`.
   - The root, pending root, timelock and tree queries are global and can be shared.
2. **Show the APR per position.**
   - The rate is `getRewardsProgramApr` for the position's collateral (`assets["HUSDC.wh" | "HUSDT.wh"]`).
   - Daily earnings are `aToken balance USD / eligibleUsd × budgetPerDay`.
   - Gate eligibility on the position's own entry, or, before its first snapshot, on its debt not being HOLLAR. Do not use the wallet's entry. For the pair table, take the rate from `latest.assets` and drop it when the pair's debt is HOLLAR, instead of using the wallet-gated `resolveApy` incentive.
3. **Claim in one `submitBatch`** (`Utility.batch_all` of `EVM.call`s from the holder, `modules/strategies/bil/hooks/useVaultWrites.ts:174-212`):
   - `URD.claim(pos, PRIME, claimable, proof)`. The `to` address is the distributor, not the position. This is the same call as `buildClaimCall` (`rewardsDistributor.ts:464-492`) with `account = pos`.
   - `pos.execute(PRIME, 0, transfer(owner, balance + owed))`, where `balance` is `PRIME.balanceOf(pos)` before the claim.
   - Skip the claim when `owed` is 0 or below the existential deposit for a position with no PRIME. Skip the transfer when the total is below the existential deposit and the owner holds no PRIME.
   - Pre-check each pair of calls with `eth_call`, as `useClaimMultiplyRewards` already does (`hooks/useMultiplyRewards.ts:119-137`). The two calls depend on each other, so pre-check only the claim, or the transfer of PRIME the position already holds.
   - Merge the result into `MultiplyRewardsClaim` next to the GDOT rows, and count the calls against `MULTIPLY_MAX_CLAIMS` (`config/constants.ts:16-18`).
4. **Close.** `close` does not sweep PRIME (`docs/looper/rewards.md` §4). Keep closed positions in the list, as the GDOT flow does, because PRIME earned during the last hours becomes claimable only after the epoch closes and the root's timelock ends.

A contract change is not required. A `sweep(token)` or `claimAndForward` helper would cut the second call. It would also cover dust left below the existential deposit, which the batch above leaves in place.

## Not verified

- **A position in the rewards files.** No snapshot after block 18,199,384 existed when checked. Re-check `latest.json` after the next hourly snapshot (positions in `accounts` and `openEpoch.accruing`) and after the 2026-12-16 16:00 UTC close (claim entries in the next tree).
- **A real claim plus transfer with a non-zero amount through a position.** There is no proof for a position yet, and the transfer could not be simulated with a balance because the position holds none. The chain of evidence is: URD source, the `execute` guard, the distributor → position transfer simulation, and the owner-only `execute` with amount 0. These were not run together.
- **The deployed runner's code.** Only the programme file is confirmed, by its sha256. The holder, snapshot and eligibility code was read at `master@b1fe3bf`, which may differ from the running bot.
- **The deployed distributor's source.** Only its `claim` selector and PRIME balance (45,532.95 PRIME) were checked. Its bytecode was not compared with URD `3de504b`.
- **The PRIME price and the aToken's USD value.** These were approximated, so the APR and daily figures are estimates. The app uses the money market oracle (`findRewardPriceUsd`).
- **Mainnet looper source.** It was inferred from the bytecode comparison with Lark 3, not from a published deployment record.
- **Rewards during unwinding.** During a ladder step, aTokens pass through the ICE pallet account (`modlice_ice#…`), which shows up as `Transfer` senders to position #2. Rewards for that window go to that account. The size was not measured.
