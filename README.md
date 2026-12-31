# RetireLab 7.2.1

Retirement Decision Laboratory — distribution-aware planning and annual reviews.

## Deploy
Unzip this package and copy its **contents** into the existing retirelab-web repository, replacing matching files. Keep index.html in the root and preserve the css/ and js/ folders. Commit and push with GitHub Desktop. Refresh the deployed site after GitHub Pages finishes.

Existing local projects and simulation histories use the same storage key. Export important projects before upgrading. Confirmed annual reviews are stored with the project, not sent to a service.

## 7.2.1 — Sale priorities and income fund library
- Compare Strategies: fund percentages now use CORE (excluding starting cash), with separate CORE and SIPP totals.
- Strategy: independent weak-year and strong-year sale-priority checkboxes. Four tiers, 1 first to 4 last. Tied funds sell proportionally by remaining balance. Existing rules remain unchanged unless enabled; weak priorities replace the reserve shortcut but retain cash ordering.
- Monte Carlo, optimisers, Roadmap and Annual Review all follow the same tier ordering; strong-year refills also use strong-year priorities.
- Nine new searchable fund profiles in Covered Call & Premium Income: JEPI/JEIP, JEPG, JEPQ, JEPE, WINC, WCGH, WEEK, XYLU/XYLP, NEOS SPYI (US non-UCITS, modelling only). Payouts are prefilled with editable planning assumptions. WEEK is grouped monthly.
- Published fund identity and distribution policy are researched; return, volatility, correlation proxy, payout yield and variability are provisional modelling assumptions, not forecasts. Total return already includes payout. WINC/WCGH are share classes of the same underlying fund.

## 7.2.0a — Saved strategy integrity
- Loading a saved strategy restores its exact SIPP, cash, holdings and distribution treatment. A stale accumulation estimate no longer replaces the retirement pot on load, refresh or currency changes.
- Editing SIPP or cash preserves unrounded CORE weights and no longer clips cash while typing a replacement total.
- Accumulation estimates are applied only by deliberate selection or calculation; the explicit Apply median estimate button is available when an enabled calculation exists.
- Distribution controls commit immediately and comparisons explicitly identify reinvested funds with configured yields. Historical simulations remain unchanged; rerun affected comparisons.

## What is new
- Assumptions → Fund distributions: optional user-entered yield, payment frequency, payout variability, reinvest/cash treatment, and stop age. Total return includes the payout.
- Roadmap → Already retired? Annual Review: enter actual holdings, prior CORE reference, actual distributions, planned and unexpected expenses, and income. Calculate fund-level sales, refill and remaining invested assets, and a newly anchored illustrative annual median roadmap. Practice mode is selected by default. Confirmed reviews stay with the project and are included in export/import and duplication.
- The Monte Carlo now uses completed, time-weighted market returns to evaluate strategy triggers, including payouts and excluding withdrawals. Existing saved results are historical; rerun them before comparing against new results.

See RELEASE_NOTES.md for limitations and validation.

7.1.16 — Strategy Comparison now shows full fund allocations, cash, reserve flags, totals, expandable full assumptions, and allocation-difference count. CORE allocation table keeps Remove buttons visible with horizontal scrolling on narrow screens.

7.1.16: Fund Library cache-busting and console diagnostics for Jupiter/Absolute Return visibility. No simulation changes.

# RetireLab

**7.1.16:** Added Jupiter Merian Global Equity Absolute Return Fund I GBP Hedged Acc (IE00BLP5S809) to the fund library with editable illustrative assumptions (5.0% return, 6.0% volatility, 0.20 correlation proxy).

**7.1.16:** Added a fund-designated defensive-reserve withdrawal strategy for weak CORE years. Cash is used first, then designated defensive funds, then the normal CORE sale method.


**7.1.11:** Fixed a state-sync bug where changing Starting SIPP Cash could reset Dashboard Current Age to the accumulation retirement age.

**7.1.10:** Added WisdomTree US Quality Dividend Growth UCITS ETF (DGRG) to the Fund Library.

Retirement Decision Laboratory — Release 7.1.16.

## Upload
Unzip this package and copy its contents into the existing `retirelab-web` repository folder, replacing matching files. Commit and push the changes with GitHub Desktop.
