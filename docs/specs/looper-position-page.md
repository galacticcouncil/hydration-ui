# Looper position page

A dedicated page for one looper position at `/strategies/looper/positions/$id`. It holds every stat, the PnL chart (yield positions included), every action and the position's activity history. Desktop uses a two-column layout with the left column wider. Below `lg` the page switches to **Stats | Chart** tabs, and on phones the actions sit in a bar pinned to the bottom of the screen.

Decided on wayfinder map [Chart: Looper position detail page](https://gitlab.com/emildoescode/hydration-ui/-/work_items/177). Each section links the ticket that holds the full decision.

## 1. Scope

- **In scope:**
  - The new route and page.
  - A "vs holding" series in `LooperPnlHistory` for yield positions, shown on the page and in the existing detail modal.
  - A new chain read path for a position's event history. Activity uses it, and the chart's cost basis and markers move to it.
  - A "View full details" link in `LooperPositionDetailModal`.
- **Not in scope:**
  - Removing `LooperPositionDetailModal` or changing what a row click does. The page sits alongside the modal for user testing.
  - Viewing positions of other accounts.
  - Indexer or backend work.
- **Gating:** the existing `looperEnabled` flag. No new flag.

## 2. Domain facts the page relies on

- **Identity.** A position is an ERC-721 minted by `LOOPER_FACTORY`. `$id` is its NFT id (a bigint; mainnet ids start at 1). Its contract address is `factory.predict(id)`, which is fixed.
- **Count.** An account can own many positions, including several on one pair.
- **Closed is a state, not an end.** A closed position stays owned. The contract allows a deposit that re-opens it, and `nonce` keeps counting across cycles. One `$id` can therefore be open or closed.
- **Kinds.** `yield` (same e-mode category) or `directional`. A directional position may have a trade side (`long` / `short`).
- **Data source.** Everything is read from the chain (`useLooperPositions`, `usePositionPnlHistory`). There is no indexer.

## 3. Route

- **File:** `apps/main/src/routes/strategies/looper/positions/$id.tsx`.
- **Pending state:** `pendingComponent: StrategyPageSkeleton`. See §10 for what renders after the route resolves.
- **Providers:** the page needs the same ones as `LooperPage`: `ReserveApyProvider` → `LoopOptionsProvider` → `LooperRewardsProvider`.
- **Flag off:** when `looperEnabled` is off, render `<Navigate to="/strategies" />`, as `LooperPage` does.
- **Crumb:** a custom crumb component (pattern: `ReserveCrumb`) reading **"{COLL}/{DEBT} #{id}"**, placed after the Looper crumb. Back goes to `/strategies/looper`.
- **Title:** reuse `getPageMeta("strategiesLooper")`.
- **Entry point:** a **"View full details"** link in `LooperPositionDetailModal` that navigates to the page. Nothing else changes in the positions list or the portfolio.

## 4. Desktop layout (≥ `lg`)

Decision: [Position page desktop layout](https://gitlab.com/emildoescode/hydration-ui/-/work_items/181), variant A.

The rough prototype is `?variant=A` on the throwaway branch [`prototype/looper-position-page`](https://gitlab.com/emildoescode/hydration-ui/-/tree/prototype/looper-position-page). Use it **as a reference only**: its labels, styling and placeholder blocks are not to be copied. Polish everything to the standard of `ReserveDetailPage`.

```
┌ Header ────────────────────────────────────────────────────────────┐
│ [logos] COLL/DEBT  (status chip)                 [Add] [⋯ more]    │
├ Left (wide) ──────────────────────────────┬ Sidebar ───────────────┤
│ Headline stats strip (Paper)              │ Details list (Paper)   │
│ PnL chart card                            │ Pair block (Paper)     │
│ Activity card                             │                        │
└───────────────────────────────────────────┴────────────────────────┘
```

- **Header** follows the `ReserveDetailPage` header row:
  - **Left:** `LooperPositionTitle`, with the `LooperPositionStatus` chip when the status is not `active`.
  - **Right:** the actions bar (§8).
- **Below the header:** `TwoColumnGrid template="sidebar" breakpoint="lg"`.

## 5. Stats

Decision: [Position page stats inventory](https://gitlab.com/emildoescode/hydration-ui/-/work_items/180). The stats fall into four groups, and none is repeated in another.

1. **Chart figures.** These come with `LooperPnlHistory` (§6): PnL (or vs-holding), net value, cost basis and exit cost.
2. **Headline stats strip.** Live health of the position.
   - **Net APY**: `NetApyValue`, with its breakdown.
   - **Health factor**: `LooperHealthFactor`.
   - **Leverage**: current / target. While the ladder is building or unwinding, show `LooperProgress` instead (percent plus the leverage it is heading to).
   - **Total PnL incl. rewards**: `LooperPositionTotals`.
3. **Details list.** Use the modal's `SDetails` rows and formatting (`LooperPositionDetailModal.tsx`).
   - Collateral (size)
   - Debt
   - Entry price and liquidation price, only when the position has a trade side
   - Deposited
   - Trade limit, with Edit (opens the `tradeLimit` modal)
   - Fee budget
   - PRIME rewards status: per day, claimable or not earning. Its **Claim** link opens the existing `LooperRewardsModal`, which claims for **all** positions. The page has no per-position claim button.
   - **New: Opened**, the date of the creation block. It is already found and persisted (`states/looper.ts` `creationBlocks`).
   - **New: Position contract**, the address with an explorer link, plus the NFT `#id`.
4. **Pair block.**
   - Collateral and debt sides, with `PairRiskIndicator`.
   - The supply and borrow `PairRateCard`s.
   - A **"Pair details"** link that opens the existing `LooperPairDetailsModal`, which holds How it works, capacity and risk.

**Closed position.** Keep:
- Realized PnL, with `LooperClosedPnlBreakdown`
- Deposited
- Payout
- Opened
- **Closed** date (new)
- Position contract
- The pair block

Hide health factor, leverage, net APY, debt, trade limit, fee budget and rewards.

## 6. PnL chart

Decision: [Yield position PnL chart: what it plots](https://gitlab.com/emildoescode/hydration-ui/-/work_items/179).

- **Every position gets `LooperPnlHistory`.** Today it is shown only for `kind === "directional"`.
- **Series mode.** `LooperPnlHistory` gains `"usd" | "debt"`.
  - `usd` is today's USD PnL series.
  - `debt` is **vs-holding**: the position's value in the debt asset against the debt-unit cost basis. Build it with a sibling of `toPnlChartSeries`, from `toCostSteps(..., "debt")` and the `debtPrice` already in every `PnlHistoryPoint`. No new reads.
- **Which mode is offered.**
  - **Yield positions whose debt is not a stablecoin:** a switch between **PnL (USD)** and **vs {debt symbol}**, defaulting to vs {debt symbol}.
  - **Stablecoin-debt yield positions** (where `vsHolding` is `null` by design) **and directional positions:** USD only, with no switch.
- **The figures follow the series.** In `debt` mode, vs-holding, net value, cost basis and exit cost are all in the debt asset.
- **Unit toggle.** The existing `usd | percent` toggle becomes `debt amount | percent` in `debt` mode.
- **Markers.** The existing deposit and withdrawal markers show in both modes.
- **Ranges, paint, tooltip and crosshair** are unchanged.
- **Modal.** In `LooperPositionDetailModal`, the chart **replaces** the yield PnL / vs-holding / net-value grid. Remove the `kind` branch.

## 7. Activity history

Decisions: [Position activity history: events and presentation](https://gitlab.com/emildoescode/hydration-ui/-/work_items/182), built on the research [What looper position history can be rebuilt from chain](https://gitlab.com/emildoescode/hydration-ui/-/work_items/178) ([findings](https://gitlab.com/emildoescode/hydration-ui/-/blob/research/looper-position-history/docs/research/looper-position-history.md)).

### 7.1 Read path

This replaces `readPrincipalChanges` and `readClosePayout`.

1. **Events ABI.** Add the full `ILooperPosition` event set to `config/abi.ts`:
   - `Deposited(amount)`
   - `RungSubmitted(kind, nonce, amountIn, minOut)`
   - `RungFilled(kind, nonce, amountOut)`
   - `RungReturned(kind, nonce)`
   - `LadderCompleted(leverage)`
   - `LadderStopped(reason, remainder)`
   - `WithdrawRequested(amount)`
   - `Withdrawn(requested, paid)`
   - `Closed()`
   - `Cancelled()`
   - The factory's `PositionCreated` is already there.
2. **Find the windows that changed.** Bisect `readPoint` on **`(principal, nonce)`** from the creation block to head. Stop once a window is **≤ 2 000 blocks**; do not go down to single blocks. Every deposit or withdraw starts a ladder, which raises `nonce`, so changes that cancel out are still found. This fixes the gap noted at `usePositionPnlHistory.ts:247-252`.
3. **Read their logs.** Run one `eth_getLogs({ address: position })` per changed window, with no topic filter, and decode it with the ABI above. Each event gets a block, a tx hash and its amounts.
4. **Close payout.** Read it from `getTransactionReceipt(Closed.txHash)`: the Aave `Withdraw` (`user = position`, `to = owner`) plus the ERC-20 `Transfer(position → owner)` logs for collateral, leftover debt and the fee refund.
5. **PRIME claims.** Bisect the distributor's `claimed(position, PRIME)`, which only ever grows. Then read that block's logs or receipt to get the tx hash. Claims can come **after** close, and one tx can claim for several positions.
6. **RPC constraints.** Run `getLogs` at most 2 at a time, with retry and fallback to another endpoint. The Hydration RPC times out at 10 s and throttles above about 2 concurrent requests.
7. **Caching.** Cache by block like `pastPoints`. Past windows never change.
8. **Same source for the chart.** The PnL chart's cost basis and markers come from these events.

### 7.2 Rows

One row per user action. Ladder rungs are never rows of their own.

| Row | From | Secondary line |
|---|---|---|
| Opened | `PositionCreated` + first `Deposited` (one tx) | principal; "Building…" until `LadderCompleted`, then "leverage built to X" |
| Added | `Deposited` | "Building…" → "leverage built to X" |
| Withdrawn | `WithdrawRequested` → `Withdrawn(requested, paid)` | "requested X → paid Y"; pending until `Withdrawn` |
| Closed | `WithdrawRequested(max)` → `Closed` | payout: collateral + leftover debt + fee refund (from the receipt); pending until `Closed` |
| Re-opened | `Deposited` after a `Closed` | as Added |
| Paused | `LadderStopped(reason, remainder)` | the reason |
| Cancelled | `Cancelled` | none |
| Resumed | inferred: the first rung event after a stop | none |
| PRIME claimed | `claimed()` delta | the amount |

- **No rows for:**
  - trade limit (`setSlippage`) and `setFeeReserve` changes, which emit no event and have no tx hash
  - fee budget top-ups, which would need a full scan
  - Aave incentive claims
  - NFT transfers
- **Row fields:**
  - date and time
  - type
  - amount in the collateral asset, plus USD at that time (prices come from `readPoint` at the block)
  - the secondary line from the table
  - an explorer link to the tx
- **Order:** one flat list, newest first. Re-open cycles are not grouped.

### 7.3 Presentation

- **Pattern:** the borrow history pattern, a `DataTable` with **Type** and **Description** columns in the `BorrowHistoryTable` style. The empty state follows `BorrowHistoryPlaceholder`.
- **Length:** show the newest 10 rows, with **"Show all"** to expand.
- **Loading:** the card loads after the rest of the page, with skeleton rows in the meantime.
- **Errors:** an RPC error shows an inline error with **Retry**. Nothing else on the page is affected.

## 8. Actions bar

Decision: [Position page mobile: Stats / Chart tabs and fixed action bar](https://gitlab.com/emildoescode/hydration-ui/-/work_items/183). Modelled on `ReserveActions` (`ReserveDetailPage.tsx`).

**Placement.** One `FixedActionsBar` that is the header actions from `md` up and is pinned to the bottom of the screen below `md`.

**Contents:**

| State | Lead button | "More" menu (`ActionsCell` pattern / `getPortfolioLooperActions`) |
|---|---|---|
| active | **Add** (`deposit`), full width on phones | Withdraw, Edit trade limit, Close |
| paused | **Resume** (`writes.resume`) | Add, Withdraw, Close (as `canDeposit` / `canExit` allow) |
| building / withdrawing / closing | disabled, labelled with the status ("Building…") | none |
| closed | no bar | none |

**Modals.** All actions open the existing modals through `LooperPositionModals` (`deposit`, `withdraw`, `close`, `tradeLimit`).

## 9. Below `lg`

Decision: [Position page mobile: Stats / Chart tabs and fixed action bar](https://gitlab.com/emildoescode/hydration-ui/-/work_items/183).

- **One column.** Top to bottom:
  1. Header
  2. Headline stats as a horizontal-scroll strip (pattern: `StatsPanel` in `ReserveDetailPage`)
  3. **Stats | Chart** `ToggleGroup` (pattern: `PoolStatsShell`)
- **Tabs:**
  - **Stats** (default): details list → pair block → activity.
  - **Chart:** the PnL chart with its figures, ranges and yield switch.
- **Tab state:** local component state, not in the URL.
- **Bar:** stays in the header on tablet (`md`–`lg`) and is pinned to the bottom on phones (below `md`), per §8.

## 10. States

Decision: [Position page states](https://gitlab.com/emildoescode/hydration-ui/-/work_items/184).

| State | Page shows |
|---|---|
| Flag off | `<Navigate to="/strategies" />` |
| Not connected | page frame + crumb, `EmptyState` "Connect your wallet to see this position" with `Web3ConnectButton` |
| Not found: not the owner, unknown id, non-numeric id, account switched while on the page | `EmptyState` "Position not found" with a "Back to Looper" link. The cases aren't told apart: the page only reads owned positions. |
| Loading | route `StrategyPageSkeleton`. Then the frame renders at once and each block loads on its own (`ValueStats isLoading`, `ChartState isLoading`, skeleton activity rows) |
| Building / withdrawing / closing / paused | status chip in the header; `LooperProgress` in the headline while the ladder runs; bar per §8 |
| Brand-new position | the chart figures show at once. The chart area shows `ChartState`'s empty state ("PnL history builds up over time") until there are ≥ 2 history points. Activity shows "Opened · Building…" |
| After Close | same URL, no redirect. Busy "Closing…", then the closed read-only view (§5): no bar, a "Closed" row with the payout |
| Closed | the read-only view: closed stats, chart up to the close, activity, no bar |

## 11. Conventions

- Strings go in `apps/main/src/i18n/locales/en/strategies.json` under `looper.positionPage.*`.
- Numbers and dates go through i18n interpolation.
- Follow `CODING_STANDARDS.md`, and run the `hydration-ui-conventions` skill on the branch.
- **Verify by eye** on the mainnet dev server (`dev:production`) with an account that owns positions, at both desktop and phone widths.

## 12. Implementation issues

The issues are listed in order. Issues 1 and 2 can run in parallel with issue 3.

1. [#186](https://gitlab.com/emildoescode/hydration-ui/-/work_items/186) **Looper: windowed position event history read path** (§7.1). The events ABI, the bisect + `getLogs` reader, the receipt payout and PRIME claims. The chart's cost basis and markers move to it. Unit tests for event → row mapping and window bisection.
2. [#187](https://gitlab.com/emildoescode/hydration-ui/-/work_items/187) **Looper: vs-holding series for yield positions in `LooperPnlHistory`** (§6), including the modal change.
3. [#188](https://gitlab.com/emildoescode/hydration-ui/-/work_items/188) **Looper position page: route, states and desktop layout** (§3, §4, §5, §10). Includes the modal "View full details" link.
4. [#189](https://gitlab.com/emildoescode/hydration-ui/-/work_items/189) **Looper position page: actions bar** (§8). Blocked by 3.
5. [#190](https://gitlab.com/emildoescode/hydration-ui/-/work_items/190) **Looper position page: activity history card** (§7.2, §7.3). Blocked by 1 and 3.
6. [#191](https://gitlab.com/emildoescode/hydration-ui/-/work_items/191) **Looper position page: below-`lg` tabs and pinned bar** (§9). Blocked by 3 and 4.
7. [#192](https://gitlab.com/emildoescode/hydration-ui/-/work_items/192) **Looper position page: release check on mainnet** (`ready-for-human`). Blocked by all of the above.
