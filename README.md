# RetireLab 7.3

Retirement Decision Laboratory — distribution-aware planning and annual reviews.

## Deploy
Unzip this package and copy its **contents** into the existing retirelab-web repository, replacing matching files. Keep index.html in the root and preserve the css/ and js/ folders. Commit and push with GitHub Desktop. Refresh the deployed site after GitHub Pages finishes.

Existing local projects and simulation histories use the same storage key. Export important projects before upgrading. Confirmed annual reviews are stored with the project, not sent to a service.

## 7.3 — User Defined Annuities

The Strategy tab has an Annuities section alongside the existing accumulating and distributing CORE holdings. Enter a quote or hypothetical contract: purchase price and age, funding source, income commencement, annual income, frequency, level/fixed-escalating/inflation-linked payments, fixed term or lifetime, and nominal or inflation-linked maturity capital. No provider rates are assumed.

- **Do not subtract the purchase price yourself.** Keep the starting pot at its before-purchase value. Portfolio-funded contracts purchased at retirement reduce CORE automatically, preserving the entered Bridge Cash and rescaling the existing CORE allocation weights. Initial purchases appear in the starting allocation chart. If cash plus initial purchases exceed the pot, resolve the warning before running.
- Deferred purchases are evaluated at their scheduled model month. Bridge Cash is used first, then proportional CORE sales; this purchase is a separate capital transaction, not a spending withdrawal. Purchases must be fully funded. A failed purchase earns no income or maturity payment and registers a plan failure. Only purchases falling within the simulated horizon are checked. Contracts funded outside the starting portfolio never deduct capital; historical purchases must use that option. Annuity assets themselves are never in the market-sale, reserve, rebalancing or optimiser fund pool.
- Fixed-term duration runs from income commencement. Payment months are counted from commencement, with receipts in the last model month of each payment period (monthly, quarterly, six-monthly or annual). Any partial final period is prorated. Escalation is applied on payment-year anniversaries. Linked amounts follow simulated inflation without index caps/floors; previous indexation is estimated using mean inflation if commencement/purchase predates the simulation. Dates are rounded to model months. Lifetime payments continue to the model horizon; no longevity, death benefits or survivor modelling.
- At the exact maturity boundary (including the simulation end age), the promised capital is transferred to Bridge Cash, first addressing any arrears, then any scheduled purchase at the same boundary. It is unavailable beforehand. Subsequent income stops. Contract assumptions are user-supplied nominal or model-linked cash flows, not a live guarantee or valuation. Income should use the same spendable amount basis as Income; no tax, insurer-default or contract surrender model is added.
- Results, saved comparisons and Roadmap distinguish accessible wealth, income and capital receipts. Remaining active maturity capital is a separate contractual amount (indexed to date for linked contracts), not included in accessible wealth or the capital objective until received. Successful annuity plans may have zero accessible wealth if all spending is funded; a historical shortfall remains a failure even after maturity.
- Annual review prefunding accounts for active annuity income and known fixed maturity amounts only after they become due; it does not assume a deferred portfolio-funded purchase succeeds. Monthly mode follows actual monthly events. Indexed maturity amounts are not anticipated by annual prefunding. The CORE allocation optimiser and expenditure optimiser hold contract terms fixed.
- The Annuity Library stores reusable user-defined templates locally. Project exports include the templates. Existing saved projects, simulations, user-defined funds, the Income tab (including GAR and State Pension), and storage keys remain compatible. On import, missing templates are merged; existing contracts in other plans are not rewritten.
- **Live Review limitation:** projected Roadmap, Monte Carlo and optimisers support annuities; actual-holdings transaction instructions/confirmation are deliberately disabled in plans containing the new contracts until actual contract purchase/maturity tracking is added. Existing Income-only live reviews continue to work.
- **Validation:** JavaScript syntax checks; deterministic monthly/annual cash-flow, locked capital, end-age maturity, funded/failed deferred purchases, inflation escalation, external lifetime income, payment schedule, and library persistence tests; exact same no-annuity Monte Carlo outputs as 7.2.5c on the tested seeded scenarios. Builder tested with a DOM stub; full browser end-to-end testing was unavailable in the packaging environment.

Example: retain a £200,000 starting SIPP and £47,500 Bridge Cash. Add a portfolio-funded £90,000 fixed-term annuity, purchase/commencement age 59, six-year term, £4,050 annual income, monthly payments, no escalation, £90,000 nominal maturity. CORE becomes £62,500; initial accessible wealth £110,000; maturity is received at 65 even when the simulation ends at 65. Remove any earlier mock-annuity fund or duplicated income rows first. The £4,050 is an illustrative input, not a quote.

## 7.2.5c — Persistent User Defined funds
- The User Defined category is shared by the Strategy and Accumulation Fund Libraries. A custom fund remains in the library after removal from the portfolio, switching projects or reloading the same browser.
- Return, volatility, correlation and distribution assumptions are retained. Explicit edits update the corresponding saved defaults for future additions; existing holdings and simulations in other plans are not overwritten. Re-added holdings start at zero allocation, with plan-specific sale priorities and reserve flags set separately.
- Older custom holdings are recovered from saved projects and simulation snapshots where possible, without changing historical records. If all copies were deleted before upgrading there is nothing to recover.
- Project exports include user-defined library profiles; imports merge missing profiles without overwriting local definitions. The library is stored locally in the browser, not a cloud service.
- No changes to market-return, drawdown or distribution calculations.

## 7.2.5b — Artemis Global Income payout correction
- Separate I Inc GBP and I Acc GBP profiles, with a 2.6% editable six-monthly payout for I Inc. New I Inc holdings default to cash spending and appear under Distributing.
- Existing legacy I Inc holdings keep their original cash/reinvest treatment; missing payout inputs are prefilled. To activate cash payouts, use Assumptions → Fund distributions → Fund living expenses first. Reset restores the library yield/frequency/variability if needed; weights are unchanged.
- Six-monthly payout timing is supported in the funding engine and displays (months 6 and 12 of each model year).

## 7.2.5a — Artemis share classes
- Existing Artemis Short-Duration Strategic Bond Fund now explicitly labelled I Acc GBP (same library identity and risk assumptions). I Dist GBP added with 5.0% editable quarterly payout. Both share classes have nearly identical simulated market shocks if held together.
- Saved holdings and their settings are retained; only the old default label is updated on load.

## 7.2.5 — Expanded income library and fund grouping
- Nine additional income share classes and trusts, with editable payout frequency, yield and provisional net nominal total-return/risk assumptions.
- CVCG: 8.0% total return and payout; JEPI / JEIP: 7.2% total return and payout. These are approximately level-capital nominal scenario assumptions, not guaranteed capital preservation.
- Retirement Strategy separates accumulating/reinvesting holdings from cash-distributing holdings, keeping the original fund identities, pie colours, allocation total and withdrawal priority order.
- Loading an older saved project preserves its original assumptions. Assumptions → Reset restores the selected holding's current library assumptions, including payout yield/frequency/variability, without altering its cash/reinvest choice, stop age or allocation.
- See Release Notes for new profiles, sources and limitations.

## 7.2.4 — Income fund library
- Four new distributing profiles: CVC Income & Growth GBP (CVCG), Vanguard Global Equity Income GBP Income, City of London Investment Trust (CTY), and JPMorgan Global Growth & Income (JGGI).
- The existing JPM US Equity Premium Income UCITS ETF (JEPI / JEIP) is unchanged.
- Newly added distributing holdings default to the cash payout mode, with editable quarterly yield and variability. Return is nominal total return including income, not price return plus income.
- CVCG has a separate higher-risk credit classification and does not default to a defensive reserve. CTY and JGGI are equity trusts, including gearing and discount risks in the qualitative profile; geographic breakdowns use rounded mandate/holdings proxies.
- Existing project allocations, assumptions and engine are unchanged. See Release Notes for sources and scenario defaults.

## 7.2.3 — Annual and monthly funding
- Annual review: forecast income and fund distributions, then transfer the year's required investment-funded spending at the start of the year. The spending pot is outside invested wealth and separate from Bridge Cash; unused spending cash carries into the next year without interest.
- Monthly review: assess funding and make sales monthly, with a rolling 12-month market return. The Roadmap shows the relevant funding method and named income sources and expenditures, including annual totals and any shortfalls.
- Forecast fund payouts are not guaranteed. If actual payments fall short of the annual budget, an additional withdrawal can be required. Additional sales use the locked annual review decision.
- The Monte Carlo, Median Market and Example Lifetime Roadmaps share the retirement cash-flow engine. One-off costs and financed annual instalments fall at the start of the scheduled age year. The model stops at the stated end age.
- Covered-call funds continue to use total-return assumptions including payouts; no separate option-premium return is added.
- Saved projects and past results are preserved. Rerun previous strategies before comparing, since funding and expenditure timing can affect results.

## 7.2.2 — Distribution-funded spending
- Assumptions → Fund distributions: choose **Fund living expenses first** for each distributing fund. Payouts are part of total return, not additional growth.
- Strategy → Fund distribution income: choose whether unused year-end distributions refill Bridge Cash or are reinvested in the paying funds. Payments fund current spending and planned expenditure after other income, before existing cash/CORE sales. Unused received payments can fund later months of the same year.
- Roadmaps with payout-enabled funds show the payout-funded portion, remaining funding requirement, projected in-year CORE sales, and an expandable monthly funding breakdown. No future payouts counted as money already received. The annual trigger and sale priorities continue to govern residual funding. Roadmap returns are smoothed within the year; the planned annual large expenditure is placed in month 1.
- Accumulating-only plans keep their full annual prefunding Roadmap and unchanged Monte Carlo calculations. Live Annual Review still offers full-year prefunding without assuming future payouts; the alternative staged roadmap is explicitly separate.
- Saved projects and simulations retain their settings and historic outputs. Rerun distribution scenarios to compare the revised timing.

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
