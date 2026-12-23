# Looper review fixes (PR #4164)

**Status:** ready-for-agent
**Tracked:** in this file. No GitLab or GitHub issues.
**Branch:** `feat/looper-ui`
**Written:** 2026-12-23 against `a6d91bb3f`. The review itself covers `02e8485a2`, 9 commits earlier.

## Tickets

Work top to bottom, one commit per row. Tick the box when the commit lands.

|     | #   | Issue  | Fix                                                 | Blocked by             |
| --- | --- | ------ | --------------------------------------------------- | ---------------------- |
| [x] | 1   | A2     | A refused transaction shows an error                | none                   |
| [x] | 2   | A1     | An unlinked account can open                        | none, but land after 1 |
| [x] | 3   | A8, A9 | A withdraw never leaves an unclosable remainder     | none                   |
| [x] | 4   | A10    | A stalled close says what is owed and how to finish | none                   |
| [x] | 5   | A7     | Max and the fee budget check leave room for the fee | none                   |
| [x] | 6   | D1     | The inline swap always stops waiting                | none                   |
| [x] | 7   | B1     | Debt shown is the debt owed                         | none                   |
| [x] | 8   | F1     | Single logos keep their chain badge                 | none                   |

**A10 is new.** The review doesn't have it: a close can stall near health factor 1.05 without any earlier withdraw.

### Commits

- One commit per ticket, with the issue ID in brackets at the end of the subject.
- **No `Co-Authored-By` line, and no other attribution line.**
- Format is the repo's `type(scope): description`, in lowercase apart from the ID.

```
fix(looper): show an error when a transaction is refused before signing (A2)
fix(looper): include the evm binding in the dry run of unlinked accounts (A1)
fix(looper): close instead of leaving a remainder that can't be closed (A8, A9)
fix(looper): explain a stalled close and how to finish it (A10)
fix(looper): leave room for the transaction fee in max and the fee budget (A7)
fix(trade): settle an inline swap against the balance at submit (D1)
fix(looper): show the debt owed while a position builds or unwinds (B1)
fix(asset-logo): keep the chain badge on single collapsed logos (F1)
```

**Before ticket 1:** the working tree has uncommitted edits to `strategies.json` and `LooperPositionDetailModal`. Tickets 3 and 4 also edit `strategies.json`. The owner commits or stashes those edits first. Stage files by name, never `git add -A`.

## Problem Statement

People using the Looper run into these problems:

- **They can't open a position and aren't told why.** With an account that has no linked EVM address, Open flickers and nothing happens. The same silence follows any transaction the app refuses before signing.
- **They can get stuck on the way out.** Withdrawing almost everything can leave a remainder that Close can't finish, or pay out less than the window promised. Close can also stall when health factor is near 1.05, which is when leaving matters most. The message then says "the last bit of debt" even if most of the debt is left.
- **They see wrong numbers.** Max offers an amount that can't be sent, and debt reads too low while a position builds or unwinds.
- **Screens outside the Looper got worse.** An inline swap can wait forever after the funds have arrived, and some asset logos lost their chain badge.

## Solution

- Every refused transaction shows an error next to the button, and the form keeps what was typed.
- An unlinked account opens a position like any other.
- A withdraw that would leave too little becomes a close, and the window says so before the user confirms.
- A stalled close shows how much is owed and the steps that finish it.
- Max is an amount that can really be sent.
- Debt is what the position owes on chain.
- An inline swap always ends in a result.
- Chain badges are back where they were.

## User Stories

**Refused transactions (A2)**

1. As a user opening a position, I want to see an error when the app refuses my transaction, so that I know it didn't go through.
2. As a user opening a position, I want my amount and leverage kept after a refusal, so that I can adjust and retry.
3. As a user adding to a position, I want the Add window to stay open until my transaction is submitted, so that a refusal doesn't just close it.
4. As a user who closes the review or rejects in the wallet, I want no error, so that my own choice isn't reported as a failure.
5. As a user who changes the amount after a refusal, I want the old error to go away, so that it doesn't seem to apply to the new amount.

**Unlinked accounts (A1)**

6. As a user whose account has no linked EVM address, I want to open a position in one transaction, so that I don't have to link it first.
7. As a user with a linked account, I want opening to work as it does today, so that the fix costs me nothing.
8. As a user whose transaction would really fail, I want it still refused before signing, so that I don't pay for a failed transaction.

**Near-full withdraws (A8, A9)**

9. As a user withdrawing nearly everything, I want the position closed when the rest couldn't be closed later, so that no funds get stuck.
10. As a user, I want the window to tell me a withdraw will close the position before I confirm, so that the close is no surprise.
11. As a user, I want "You receive" to match what I'm paid, so that I can trust it.
12. As a user making a normal partial withdraw, I want nothing to change, so that I keep my position.
13. As a user, I want the button disabled while the exit cost loads, so that I don't confirm before the app knows whether this closes the position.
14. As a user whose exit quote can't be read, I want the app to assume the worst cost my trade limit allows, so that I still don't end up stuck.
15. As a user whose position has no debt, I want to withdraw any part of it, so that the rule doesn't apply where nothing can get stuck.

**Stalled closes (A10)**

16. As a user whose close stalled, I want to see how much debt is left, so that I know how serious it is.
17. As a user whose close stalled, I want clear steps to finish it, so that I don't need support.
18. As a user at risk of liquidation, I want the message to say so, so that I act in time.
19. As a user following the steps, I want to copy the position address there, so that I send funds to the right place.
20. As a user sending debt to the position, I want to know any excess comes back, so that I can round up.
21. As a user whose partial withdraw stalled, I want the message to fit that too, so that it doesn't talk about a close.

**Max and fees (A7)**

22. As a user paying fees in the asset I deposit, I want Max to leave room for the fee, so that Max can be sent.
23. As a user paying fees in HDX, I want to be told when my HDX covers the fee budget but not the fee as well, so that the button isn't enabled for something that fails.
24. As a user paying fees in another asset, I want Max to stay my full balance, so that nothing is held back.

**Inline swap (D1)**

25. As a user swapping into the collateral, I want the form to continue once funds arrive, so that I'm not stuck on "Swapping into…".
26. As a user whose fee is paid in the asset I'm buying, I want the swap not to count as done when only the fee was taken, so that I don't continue too early.
27. As a user, I want waiting to end by the swap's deadline whatever happens, so that I can always carry on.

**Debt (B1)**

28. As a user watching my position build, I want to see the debt I already owe, so that I'm not shown zero while I'm borrowing.
29. As a user closing a position, I want the close window to show the same debt as the details, so that the two agree.

**Logos (F1)**

30. As a mobile user choosing an asset, I want its chain badge, so that I can tell Asset Hub USDT from other USDT.
31. As a user of e-mode, I want chain badges in the asset list, so that I know which assets it covers.
32. As a Looper user, I want its compact logos to look as they do now, so that the fix doesn't clutter them.

## Implementation Decisions

### 1. A2: show the refusal

- The dry-run check throws a dedicated error class instead of a plain `Error`. `NothingClaimableError` is the precedent.
- The open form and the Add window render an error `Alert` above the button when the mutation failed with that class. Text: the existing `looper.dryRunFailed`.
- Any other failure shows nothing new. A closed review or a wallet rejection isn't a failure, and a transaction that fails on chain already has its toast.
- The Add window closes when its mutation succeeds, not right after it starts. That happens on submission, so it doesn't stay open until the block lands.
- The error clears when the amount changes and when the window opens. The position mutations outlive the window, so opening it must reset them.

### 2. A1: dry-run what will be signed

- When the account is unlinked, the dry run gets the transaction with `bind_evm_address` in front. The existing `prependEvmBindingTx` does this and never binds twice.
- This goes in the shared `getDryRunError`, so every caller gets it. Juicer already puts the binding first, so its transactions stay the same.
- Read the link state fresh, as Juicer does. The cached value can be an hour old.
- Only the dry run gets the wrapped copy. `createTransaction` still gets the original, because the review step adds the binding and refreshes the link state itself.

### 3. A8 and A9: one guard on Withdraw

- One pure function decides whether a withdraw is partial or a close. It sits with the other projection helpers. The window and the submit handler both use its answer.
- Max still always closes.
- The rule comes from the contract's own unwind maths. A withdraw becomes a close when `left × room < 1.5 × floor`:

  ```
  // validated in a simulation of the contract's unwind; amounts in collateral
  left     = net value − amount − exit cost
  deployHf = max(LT × target / (target − 1), minHf)
  L        = deployHf / (deployHf − LT)
  room     = 0.9 × (L − stepHf × (L − 1) / LT)
  floor    = max(minIntentAToken,
                 minIntentDebt × debtPrice / collateralPrice / (1 − tradeLimit))
  ```

  - `0.9` is the contract's `CAP_BPS`.
  - `LT` is the reserve's liquidation threshold, or its e-mode category's when the position uses that e-mode.
  - `1.5` leaves room for the price to move between the withdraw and a later close. At 1.0 the simulation still found stuck closes.

- **Don't use a flat percentage.** The limit runs from 0.9% to 7.8% of net value on today's positions.
- The rule is off when the position has no debt.
- `minIntentAToken` and `minIntentDebt` are already read with the position's params but dropped. Keep them on the position.
- **Exit cost:** use the quote the window already loads. While it loads, or while the typed amount is still being debounced, the submit button is disabled. If the quote can't be read, use the trade limit as the cost.
- **When the amount closes the position**, the window looks as it does for Max: the close summary, the "Withdraw & Close" button and the close toasts. It also says why. Suggested text: "This would leave too little to close later, so the whole position will be closed."

### 4. A10: a stalled close

- **Cause.** The contract stops with `TailUnfunded` when the next swap would be below the position's minimum size, or would take health factor under 1.05. The second case can leave up to all of the debt. The contract comments list it as a known gap, so this ticket only changes what the app says.
- **Short text**, in the status tooltip and the activity list. Replace "The last bit of debt could not be repaid." with "Stopped with debt still to repay." It covers both a close and a partial withdraw.
- **Full explanation**: an `Alert` at the top of the position details, which the detail modal and the position page share. It shows while the position is paused with this stall and contains:
  - the debt still owed
  - the steps: send slightly more than that amount of the debt asset to the position address, then press Resume
  - the position address, with copy
  - that anything left over is paid back when the position closes
  - below health factor 1.1: that the position can be liquidated until this is done
- For a partial withdraw, leave out the line about being paid back.
- The app's own Transfer window accepts the position's address, so no new sending screen is needed.
- **Don't merge the text before the steps have worked once on the test network.** They ask people to send funds to a contract, and so far only the simulation has confirmed them.

### 5. A7: leave room for the fee

- Estimate the fee from a reference open transaction with the existing `useMaxBalanceWithFee`. Juicer's deposit form is the pattern, including its 3% buffer.
- The fee depends on the gas limits, not the amount, so one estimate per pair is enough. Use it for Add too: Add costs a little less, so Max is slightly low there but never fails.
- **Max:** when the account pays fees in the collateral, subtract the fee and the existential deposit.
- **Fee budget:** when the account pays fees in the fee budget's asset (HDX), require budget plus fee. The low-budget message shows that total. Hold back the same total when the user swaps from HDX into the collateral.
- Until the estimate is ready, Max and submit are disabled. The form already has a flag for this.
- Correct the comment that says the balance already leaves room for the fee.

### 6. D1: settle against the balance at submit

- Keep the balance read when the swap is submitted. Stop reading it again at confirmation.
- **Intent swaps** have landed when the balance is _above_ that value.
- **Router swaps** keep today's check, any change. Their fee and payout land in the same block.
- A filled intent whose balance never rises, such as a swap worth less than its fee, counts as success at the deadline. This replaces the current rule of waiting past it.

### 7. B1: debt owed

- Read the position's variable debt token balance with its other values, and use it for the row's debt.
- The close window uses the row's debt instead of its own formula.
- Position size, exposure and leverage keep their current maths. They describe the exposure already built, not what is owed.

### 8. F1: chain badges

- `collapsed` affects arrays of assets only. A single asset keeps its badge.
- Looper views that show a compact single logo without a badge pass `hideChain` instead.
- The logo stack needs a way to pass `hideChain`: the Looper loops table hides badges, the e-mode list shows them.

## Testing Decisions

**What a good test is here:** it gives a function the inputs a user's situation produces and checks the decision or number that comes out. It doesn't check which helpers ran. Vitest in this repo covers pure logic only, so components are checked by eye.

**Seams.** Five exist already; the dry run is the only new test file.

| Issue       | Seam                                           | Cases                                                                                                                           |
| ----------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| A1          | shared dry run (new test file, stubbed `papi`) | unlinked: binding comes first; linked: unchanged; already bound in the batch: not added twice; a real failure is still returned |
| A8, A9      | projection helpers                             | the table below; Max; no debt; unreadable quote                                                                                 |
| A7          | pay-balance helper                             | fee in the collateral; fee in HDX; fee in another asset; balance smaller than the fee                                           |
| D1          | inline swap settlement                         | payout before confirmation; fee taken before the fill; filled but no rise at the deadline; router unchanged                     |
| B1          | position rows                                  | debt while building; debt of zero; no price                                                                                     |
| A2, A10, F1 | none, by eye                                   | see below                                                                                                                       |

- D1 changes one existing test on purpose: "waits for the balance of a resolved intent even past its deadline".
- The binding helper, projection, pay, settlement and position row tests are the prior art.

**Guard fixtures**, read from mainnet on 2026-12-23. For each, just above the limit stays a withdraw and just below becomes a close.

| Position        | LT   | Target | Trade limit | minIntentAToken | minIntentDebt | Collateral price in debt | Closes when `left` is under |
| --------------- | ---- | ------ | ----------- | --------------- | ------------- | ------------------------ | --------------------------- |
| #3 vDOT/DOT     | 0.95 | 7.3    | 5%          | 0.504998724     | 0.8457593877  | 1.67576                  | 2.629 vDOT                  |
| #9 PRIME/HOLLAR | 0.88 | 3      | 2%          | 180             | 193.8599676   | 1.07810                  | 498.4 PRIME                 |
| #10 USDT/SOL    | 0.90 | 4      | 2%          | 0.1             | 0.001805466   | 0.0169433                | 0.3624 USDT                 |
| #12 tBTC/HOLLAR | 0.85 | 2      | 2%          | 0.0001          | 4.52776850469 | 47257.0                  | 0.0002179 tBTC              |

All use minHf 1.10 and stepHf 1.05.

**Check by eye** on the mainnet dev server, at desktop and phone width, without signing unless noted:

- **A2:** force a refusal in Open and in Add. The error shows, the amount stays, the window stays open.
- **A1:** an unlinked account with collateral and HDX reaches the review window.
- **A8, A9:** on a position with debt, type amounts either side of the limit and watch the window switch.
- **A7:** Max reaches the review window for an account that pays fees in the collateral.
- **A10:** on the test network, with signing: stall a close, follow the steps, and see it finish.
- **B1:** on the test network, watch debt while a position builds.
- **F1:** the mobile Limit, TWAP and cross-chain selectors and the e-mode list show badges. Looper logos look the same as before.

**Done** when every row in the ticket table is ticked, `yarn lint` and `yarn test` pass, and each check above is reported with where it was viewed.

## Out of Scope

- **The other open review findings:** A3, A4, A5, A6, B2, B3, B4, C1, C2, C3, C4, D2, E2, E3, E4, E5, E6, E8 (Withdraw half), F2, F3, F5, F6, F7, G1. E1 and E7 are already fixed.
- **A button that repays and resumes in one transaction.** It would beat the A10 instructions, and the same mechanism would solve the fee budget top-up (A4). Worth its own spec.
- **A Close button on closed positions that still hold funds** (suggested in A9). The guard stops the app from creating them, and none of the 5 closed positions on mainnet holds anything.
- **Contract changes**, including the stall near health factor 1.05.

## Further Notes

**What is confirmed, and how**

- **A1, live:** 3 of 3 unlinked mainnet accounts fail an EVM call with `BalanceLow` in a dry run, and pass with the binding in front.
- **A8 and A9, simulation:** all 10 open positions have a range of near-full withdraws that leaves Close stuck.
- **The guard, simulation:** about 28,000 allowed withdraws across those 10 positions, at three fill costs. No stuck close, no stalled withdraw, no short payout.
- **A10, simulation:** sending the remaining debt and pressing Resume finished all 2,089 stalled closes tried.
- The simulation is a port of the unwind logic from the local contracts repo at `57a2bc6`. The deployed contract behaves like that version: it caps the trade limit at 5% and has no gift sweep.

**Known limits**

- On made-up positions with near-worst fills and a further 1.5% price move against the user, 7 of about 46,000 closes still stuck. The A10 message covers those.
- Also on made-up positions, a few near-full withdraws paid up to 1.6% less than shown.
- #13 (USDC/ETH short) is at health factor 1.0955. It reaches the A10 stall if ETH rises about 4%, so A10 may be needed soon.
- A5 stays open, so a single-call transaction that reverts can still pass the dry run. A first open isn't affected: it always includes an approval and is sent as a batch.
