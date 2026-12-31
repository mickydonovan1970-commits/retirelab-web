# Release 7.2.0a — Saved strategy integrity

- Fixed a stale accumulation override/median being automatically reapplied when a strategy or project is loaded, and during passive rendering or currency refresh.
- Restoring the portfolio does not rescale holdings. SIPP and cash edits use unrounded CORE weights, including while the total is temporarily zero or too small during typing.
- Added an explicit Apply median estimate control. An accumulation result can still be applied by selecting the median or running the enabled calculation with median selected. Direct manual pot edits do not change retirement age.
- Commit payout treatment directly on input/change; show accumulation/no cash payouts explicitly for reinvested funds with a configured yield in saved comparison details.
- Original storage key, saved historical results and simulation mathematics are unchanged. Rerun any comparisons affected by the earlier bug after reloading the intended strategy.
- Validation: all JavaScript syntax checks and scripted regression tests passed, including exact £200,000 snapshot restoration despite a stale £190,000 accumulation override, preservation of weights during manual edits, currency refresh, explicit median handoff, no distributions after mode selection, unchanged history and repeatability across 500 seeded simulation paths. Browser UI testing was unavailable; these tests use the actual JS functions in a Node VM with simulated DOM controls.

---

# Release 7.2.0 — Distributions & Annual Review

## Distribution modelling
- All existing funds default to reinvestment, unless the user selects payout treatment in Assumptions.
- Expected nominal return remains total return; fund payouts are deducted from simulated fund holdings and never added on top of total return.
- The monthly Monte Carlo uses payouts to offset spending gaps in payment months, with surplus credited to Bridge Cash. Frequency refers to the simulated retirement-year payment cycle, not a fund's exact calendar dates.
- Optional variability scales the expected yield using the existing fund market shock. This is an illustrative correlation, not a guaranteed distribution forecast.
- Annual Roadmap collects distributions during each year for the next year-start funding calculation; it uses smooth monthly subperiod returns within the sampled annual market return and does not accrue intra-year cash interest on distributions. It is not an exact replication of each monthly Monte Carlo path.
- First-year median cash distributions and direct funding-need coverage appear in Results and comparison history. No live yield data or specific distribution fund forecasts added.

## Annual Review (first version)
- Uses the same year-start funding calculation as the planning Roadmap, including weak-year defensive reserve, good-year budgets, equal/proportional/overweight sales and cash refill.
- Prior CORE return = (current actual CORE + actual distributions paid out − prior post-funding CORE) / prior post-funding CORE. This assumes no other net external transfers; the prior reference may be manually adjusted if necessary. No basis means first review, previous return zero.
- Annual spending and one-off unexpected spending leave the investment model at the start of the year. The results show exact fund sale amounts, residual Bridge Cash and CORE, concentration warnings and a median-market annual projection anchored to actuals. No new Monte Carlo is run by this panel.
- Practice defaults on. Turning it off allows confirmation of a project-specific annual record after verifying actual values. Records snapshot the strategy and do not alter the original planning inputs. The next live record must have a consecutive age. Changes to the previously recorded strategy are flagged at confirmation.
- Confirmed records travel with project export/import and duplication; no automatic changes to broker holdings. Actual changes to fund units or transactions between reviews must be accounted for manually.

## Calculation corrections
- Evaluate CORE trigger at the beginning of a review period using completed market returns, not remaining balances after sales. Annual first review uses 0% prior return; monthly review chains up to 12 available completed months.
- Defensive reserve sales are now proportionally allocated across designated reserve funds, as in the Roadmap.
- These corrections can change Monte Carlo results from older releases, even for reinvesting funds. Compare fresh runs with each other. Previously saved results are not recalculated.
- The monthly Monte Carlo and annual Roadmap still use different cash-flow timing; annual review is model-based and pre-tax.

## Validation
All JavaScript files pass Node syntax checks. Deterministic and seeded calculation tests cover payment conservation, frequency/stop age, withdrawal coverage, Roadmap distribution movement, reserve sales, refill reconciliation, actual-anchored projection, and repeatability. Full browser testing was not possible in this build environment; user should test the UI and project export/import prior to relying on it.

## Not yet included
Individual gilt/bond maturity ladder; flexible major expenditure/house purchase timing and floor rules; dedicated distribution/house capital preservation scenario; currency-risk simulation.

---

7.1.16 — Strategy Comparison now shows full fund allocations, cash, reserve flags, totals, expandable full assumptions, and allocation-difference count. CORE allocation table keeps Remove buttons visible with horizontal scrolling on narrow screens.

7.1.16: Fund Library cache-busting and console diagnostics for Jupiter/Absolute Return visibility. No simulation changes.

7.1.16 — Fix Fund Library category navigation so Jupiter Merian Absolute Return is visible and searchable.

# RetireLab Release 7.1.16 — Defensive Reserve Strategy

7.1.16 — Added Jupiter Merian Global Equity Absolute Return I GBP Hedged Acc to Fund Library. Assumptions are illustrative and editable; not a bond/cash substitute.

- Added **Use cash, then defensive reserve, then CORE** as a Weak CORE Years strategy.
- Any CORE fund can be explicitly designated as a **Defensive reserve** in the CORE allocation table.
- In a weak year, spending uses Bridge Cash first; if cash is insufficient, designated defensive funds are sold next; only then does RetireLab fall back to the selected normal CORE sale method.
- Strong-year sales and Bridge Cash refills continue to use the existing CORE sale method.
- Defensive-reserve status is stored with the fund in saved projects.
- The first version deliberately does **not** automatically rebuild the defensive reserve after recovery years.
- Existing withdrawal strategies, Monte Carlo assumptions, optimiser scoring and fund assumptions are otherwise unchanged.

# RetireLab Release 7.1.11 — Current Age State Fix

- Fixed a state-sync bug that could reset Dashboard Current Age when Starting SIPP Cash was adjusted.
- Passive accumulation handoff refreshes now preserve Dashboard Current Age.
- Explicit accumulation handoff changes can still align Current Age with the selected retirement age.
- No changes to Monte Carlo methodology, optimiser scoring, fund assumptions, or saved project data.

# RetireLab Release 7.1.10 — DGRG Fund Library Addition

## Added

- Added **WisdomTree US Quality Dividend Growth UCITS ETF** to the Fund Library.
- LSE ticker: **DGRG**
- ISIN: **IE00BZ56RG20**
- Category: **US Equity**
- Type: **US quality dividend-growth equity ETF**
- RetireLab planning defaults: **7.5% nominal return / 16.0% volatility / 0.88 correlation proxy**.
- The fund description reflects its rules-based focus on profitable, dividend-paying US companies with quality and growth characteristics and its dividend-weighted methodology.

These figures are editable planning assumptions for Monte Carlo modelling, not forecasts. No optimiser logic, existing fund assumptions, project persistence, or retirement-plan calculations have been changed.
