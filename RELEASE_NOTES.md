# Release 7.3 — User Defined Annuities

- Added the independent Annuities section and persistent reusable contract library, with per-plan contract copies and project export/import support.
- Supports portfolio-funded and already/outside-funded contracts, initial and deferred purchases, income commencement, monthly/quarterly/six-monthly/annual payments, fixed term and lifetime, annual fixed or model-inflation indexation, and fixed or indexed maturity capital.
- Initial purchases reduce CORE without double-deducting the starting portfolio; future purchases use Bridge Cash then proportional CORE sales. Unaffordable purchases fail without phantom contract payments. Purchased capital is excluded from all CORE sale/rebalance/return/volatility logic.
- Maturity at the exact age boundary appears in Bridge Cash, including the final simulation boundary. The accessible-wealth objective excludes locked future maturity capital. Separate result and comparison metrics report annuity income, maturity receipts, remaining active maturity amounts and scheduled-purchase funding.
- Project loading, old simulation snapshots, Roadmap, allocation and expenditure optimisers, and existing Income-based pensions retain compatibility. Contract-free seeded Monte Carlo results matched 7.2.5c exactly in both review modes. 
- Actual-holdings Live Review instructions are intentionally blocked for annuity plans pending contract-event reconciliation; existing plans without new contracts are unaffected. No insurer-default, mortality/survivor or tax modelling; terms are user-defined scenarios, indexed amounts use model inflation and dates are rounded to model months.
- Regression validation covered exact age-65 maturity with £90k purchase and £4,050/year, fully annuitised liquidity success and pre-maturity shortfalls, deferred purchase success/failure, external lifetime income, escalation, partial-year/quarterly timing, maturity-driven annual prefunding, export/import and template retention. UI logic tested using a DOM stub, not a full browser.

---

# Release 7.2.5c — Persistent User Defined funds

- Add a reusable User Defined category to both fund libraries. Creation and explicit edits save profile assumptions locally (including cash/reinvest treatment, yield, payment frequency, variability and stop age). Removing a holding no longer removes the library entry.
- Custom library profiles are independent of project balances, weights, reserve flags and sale priorities. Re-adding the profile starts with zero allocation and current library assumptions. Saved plans keep their own holdings and assumptions.
- Recover custom profiles from saved working projects and historical simulation plans without modifying historical snapshots. Working plans take precedence over history on first recovery; an existing saved custom profile is not overwritten by loading or importing another plan. Old holding identities are preserved; stable library IDs are attached to working copies.
- Retain the existing project storage key, add a separate user-defined fund storage key, and include the library in project JSON exports. Imports merge absent definitions only. No simulation-engine changes. If a custom fund no longer exists in any saved project/history, it must be recreated once.
- Accumulation and retirement libraries share the same profiles; accumulation continues to use total returns and does not distribute cash. Explicit zero correlations are preserved when loading accumulation holdings.

---

# Release 7.2.5b — Artemis Global Income payout correction

- Artemis Global Income I Inc GBP (GB00B5N99561): the original library ID is retained. New holdings default to cash distributions. Artemis reported 2.62% historic yield at 30 November 2026 and payments on 31 March and 30 September. Editable planning assumptions: 2.6% annualised payout, six-monthly, 20% relative payout variability.
- Artemis Global Income I Acc GBP (GB00B5ZX1M70): a separate accumulation entry. Both classes retain the existing 7.5% nominal total-return, 15.5% volatility and 0.88 correlation assumptions. These are provisional scenarios, not forecasts. Total return includes dividends. The share classes share nearly identical market shocks, not independent diversification.
- Six-monthly payout scheduling is now supported in the model, at months 6 and 12 of each model year. It does not replicate the exact calendar payment dates or unequal historical instalments.
- Saved plans retain their existing holdings and distribution treatment. A legacy I Inc holding with no payout settings is loaded as reinvested, with the new payout inputs prefilled; choose Fund living expenses first to activate them. Any explicitly saved settings, including a zero yield, are preserved. Use Assumptions → Reset if the payout assumptions need restoring, then select cash treatment. Historic results are unchanged; rerun after changing treatment.
- Source: [Artemis Global Income Fund](https://www.artemisfunds.com/en-gb/professional/funds/global-income-fund/) (share-class identifiers, 2.62% historic yield and payment schedule).

---

# Release 7.2.5a — Artemis share classes

- I Acc GBP (GB00BJXPPH66): original identifier and fund ID retained, explicit accumulation label. Existing custom assumptions and payout treatment are not changed.
- I Dist GBP (GB00BJXPPJ80): 4.6% nominal total return, 4.5% volatility, 0.22 correlation proxy, 5.0% quarterly distribution yield (annualised), 15% relative payout variability. All are editable provisional scenario assumptions. The 5.0% payout is based on Artemis' 5.02% published distribution yield at 30 November 2026. The payout is part of total return; if it consistently exceeds total return, nominal capital can erode. 4.6%, 4.5%, 0.22 match the existing accumulation version's assumptions, not a new calibration.
- Both classes invest in the same underlying fund. When held together, their idiosyncratic return shocks have 0.99 correlation in addition to a common market factor; their total return correlations are approximately 0.99 at default settings. Applies in retirement and accumulation; other fund correlations are unchanged. Diversification metadata groups the two classes.
- Existing plans preserve holdings, IDs, payouts and other inputs; the unqualified legacy name is updated on load, past simulation records unchanged.
- Sources: [Artemis fund page](https://www.artemisfunds.com/en-gb/individual/funds/short-duration-strategic-bond-fund/) (identifiers and yield); [AJ Bell income share class](https://www.ajbell.co.uk/market-research/FUND%3ABJXPPJ8) (quarterly income).

---

# Release 7.2.5 — Expanded income library and fund grouping

## Editable income planning profiles (reviewed 1 January 2027)
The revised CVCG and JEPI defaults and nine additions use nominal total returns including payouts, net of assumed fund fees, before inflation and platform fees. Their **return, volatility, correlation, payout variability and future yield assumptions are illustrative, not fitted to complete price histories or forecasts**. Recent published yields, share-class payment frequency and investment mandate inform the scenarios; do not infer future capital gain from a yield alone. Equal assumed return and yield is a roughly level nominal-capital scenario, not a promise, especially where returns are volatile. Man High Yield Opportunities has a deliberately more cautious total-return estimate than its assumed payout; change these inputs to test alternative capital-growth or payout scenarios. Actual trust discounts, gearing, distribution reserves, monthly smoothed or special payments and option dynamics are not explicitly modelled.

| Holding | Identifier | Total return | Volatility | Correlation proxy | Payout | Frequency | Relative payout variability |
|---|---|---:|---:|---:|---:|---|---:|
| CVC Income & Growth Limited GBP (CVCG) | CVCG · JE00B9MRHZ51 | 8.0% | 13.0% | 0.65 | 8.0% | Quarterly | 25% |
| JPM US Equity Premium Income Active UCITS ETF (JEPI / JEIP) | JEPI / JEIP · IE000U5MJOZ6 | 7.2% | 12.5% | 0.85 | 7.2% | Monthly | 25% |
| Fidelity Global Enhanced Income Fund W Income Monthly | GB00BYSYZN97 | 7.0% | 13.5% | 0.84 | 5.2% | Monthly | 20% |
| Murray Income Trust plc (MUT) | MUT · GB0006111123 | 7.1% | 16.5% | 0.72 | 4.0% | Quarterly | 10% |
| UBS Global Enhanced Equity Income Fund C Income | GB00BL0RSP87 | 8.0% | 13.5% | 0.80 | 8.0% | Monthly | 25% |
| The Merchants Trust plc (MRCH) | MRCH · GB0005800072 | 7.1% | 17.0% | 0.74 | 4.3% | Quarterly | 10% |
| Murray International Trust plc (MYI) | MYI · GB00BQZCCB79 | 7.2% | 16.0% | 0.82 | 3.4% | Quarterly | 15% |
| Henderson High Income Trust plc (HHI) | HHI · GB0009580571 | 6.7% | 14.5% | 0.68 | 5.3% | Quarterly | 15% |
| Schroder Income Maximiser Z Income GBP | GB00B53FRD82 | 7.0% | 13.5% | 0.73 | 6.6% | Quarterly | 20% |
| Man High Yield Opportunities Fund D Income (formerly Man GLG) | GB00BJK3W271 | 7.0% | 9.5% | 0.55 | 7.5% | Monthly | 25% |
| Royal London Global Bond Opportunities Fund Z GBP Income | IE00BYTYX230 | 6.5% | 9.0% | 0.50 | 6.5% | Quarterly | 20% |

## Sources and rationale
- **CVC Income & Growth Limited GBP (CVCG)**: GBP shares of a closed-ended credit investment company, primarily senior secured corporate debt below investment grade. AIC quoted 8.26% yield on 30 December 2026; 8.0% planning payout. Credit defaults, liquidity and discount risk; not a cash reserve. Central planning scenario uses 8.0% total return and 8.0% payout (approximately flat nominal capital before market variation), not a guarantee. [Source 1](https://www.theaic.co.uk/companydata/cvc-income-growth-gbx) · [Source 2](https://ig.cvc.com/wp-content/uploads/2026/03/CVC-IG-Annual-Report-2025_Website.pdf)
- **JPM US Equity Premium Income Active UCITS ETF (JEPI / JEIP)**: Issuer indicative income range 7–9%; September 2026 commentary reports trailing yield 7.54%. Central planning scenario: 7.2% nominal total return and 7.2% payout, not a forecast or guaranteed capital preservation. [Source 1](https://am.jpmorgan.com/ch/en/asset-management/institutional/products/jpm-us-equity-premium-income-active-ucits-etf-usd-dist-ie000u5mjoz6)
- **Fidelity Global Enhanced Income Fund W Income Monthly**: Global dividend equities with an option-writing overlay. Monthly income share class; 5.2% planning payout based on the recent payment history and user spreadsheet, not the inconsistent displayed historic-yield field. Special payments can vary. [Source 1](https://www.fidelity.co.uk/factsheet-data/factsheet/GB00BYSYZN97-fidelity-global-enhanced-inc-w-inc-mthly/dividends/1000)
- **Murray Income Trust plc (MUT)**: Primarily UK equities; Artemis now manages the trust. AIC quoted approximately 4.0% yield at 30 December 2026. Gearing and premium/discount movements add risk. [Source 1](https://www.theaic.co.uk/companydata/murray-income)
- **UBS Global Enhanced Equity Income Fund C Income**: Global dividend equities and call option premiums via a master fund. GBP share class; benchmark MSCI ACWI GBP-hedged. Recent published trailing yields varied around 8%; 8.0% planning payout and total return are neutral nominal-capital scenario inputs, not a guaranteed yield. [Source 1](https://www.fidelity.co.uk/factsheet-data/factsheet/GB00BL0RSP87-ubs-global-enhanced-equity-income-c-inc/dividends) · [Source 2](https://www.fundslibrary.co.uk/FundsLibrary.DataRetrieval/Documents.aspx/?docid=e916bb89-879c-4f9f-8df3-9acc83bc6a8a&language=en-GB&type=packet_fund_class_doc_factsheet)
- **The Merchants Trust plc (MRCH)**: Predominantly UK-listed dividend equities, with gearing and market-price discount risk. AIC quoted about 4.34% yield at 30 December 2026; quarterly payments. [Source 1](https://www.theaic.co.uk/companydata/merchants-trust) · [Source 2](https://www.merchantstrust.co.uk/en-gb/performance-and-updates/performance-commentary-and-portfolio)
- **Murray International Trust plc (MYI)**: Global income equities; may invest in debt securities. AIC quoted 3.44% yield at 30 December 2026. Gearing, market-price discounts and overseas currency exposure add risk. Equity share is a rounded planning proxy. [Source 1](https://www.theaic.co.uk/companydata/murray-international)
- **Henderson High Income Trust plc (HHI)**: Approximately 80% equity and 20% fixed-income planning proxy, with UK equity focus and gearing risk. AIC quoted 5.33% yield at 29 December 2026. [Source 1](https://www.theaic.co.uk/companydata/henderson-high-income) · [Source 2](https://www.janushenderson.com/en-gb/uk-investment-trusts/trust/henderson-high-income-trust-plc/)
- **Schroder Income Maximiser Z Income GBP**: UK-focused equity income strategy, aiming for a 7% annual income yield through dividends and option premiums. Morningstar reported 6.63% trailing yield at 1 November 2026. Target not guaranteed. [Source 1](https://www.fidelity.co.uk/factsheet-data/factsheet/GB00B53FRD82-schroder-income-maximiser-inc-z/dividends/1000) · [Source 2](https://api.schroders.com/document-store/SIL-Income-Maximiser-IRA.pdf)
- **Man High Yield Opportunities Fund D Income (formerly Man GLG)**: Mainly sub-investment-grade bonds, with an actively managed, flexible credit strategy. Recent quoted yields vary (Morningstar 6.83%; late-December platform quote about 7.5%). Uses 7.5% planning payout and 7.0% total return, implying modest central nominal capital erosion if sustained. Credit/default risks; not a cash reserve. [Source 1](https://www.man.com/documents/download/RQVWT-NrPBH-OGr6y-bD7vq/Man_Fixed_Interest_ICVC_Prospectus_English_30-10-2026.pdf?type=view) · [Source 2](https://www.trustnet.com/factsheets/O/QIGQ/fund/sectors/)
- **Royal London Global Bond Opportunities Fund Z GBP Income**: Flexible fixed-income portfolio including investment-grade, high-yield and preference securities. Issuer October 2026 factsheet reported 6.50% distribution yield; 6.5% total return and payout are a neutral nominal-capital scenario, not a forecast. Sensitive to credit spreads, interest rates and defaults, not cash-like. [Source 1](https://dl.avl-investmentfonds.de/fds/IE00BYTYX230-KID-EN-20260608.pdf) · [Source 2](https://www.fidelity.co.uk/factsheet-data/factsheet/IE00BYTYX230-royal-london-global-bond-opps-z-inc/dividends)

The UK equity-focused trusts and Schroder profile use a UK-focused equity allocation proxy (not a geographic revenue look-through). UBS uses rounded issuer market exposures with the unclassified remainder placed in Other. HHI and MYI use approximate equity/bond proportions. The two credit funds are identified as credit-sensitive and not automatic defensive reserves; the Royal London profile may contain investment-grade securities as well. Credit exposure represents the entire credit-sensitive sleeve, not the exact below-investment-grade percentage. Man GLG is searchable under its former name. Murray Income is now managed by Artemis.

## Strategy display and saved projects
- CORE grouping is by the chosen treatment in Assumptions, not the legal share-class label: cash distributions appear below **Distributing**, and accumulation/reinvestment settings appear above. A cash-enabled fund with a future stop age remains in the distributing group. Both sections use the same CORE allocation basis.
- Grouping never reorders the stored fund array, changes equal/proportional sales or priority rules, or alters random draws. Inputs, details buttons, removal, reserve switches and pie slice colours use original fund indices.
- Existing project and simulation snapshots are not migrated to new assumptions. Deliberately Reset a selected fund on the Assumptions tab to apply current library return, volatility, correlation and, where available, yield/frequency/variability defaults, preserving payout treatment, stop age and allocation. Compare new simulations rather than modifying saved outputs.

## Validation
- Syntax checks and existing regression suite plus targeted grouping/index, return/payout default, reset, preservation, and seeded simulation tests.
- The browser executable is unavailable in the test container; actual rendering and interaction were tested using a DOM-backed Node regression harness, not a running browser. GitHub deployment was not performed.

---

# Release 7.2.4 — Income fund library

Four new searchable entries, plus the unchanged JEPI / JEIP UCITS ETF already in the library. All five are available in retirement and accumulation fund selection. The following values are **editable planning assumptions, not forecasts or estimates statistically fitted to actual price histories**.

| Holding | Identifier | Nominal total return | Volatility | Correlation proxy | Payout yield | Frequency | Relative payout variability |
|---|---|---:|---:|---:|---:|---|---:|
| CVC Income & Growth GBP | CVCG / JE00B9MRHZ51 | 6.5% | 13.0% | 0.65 | 8.0% | Quarterly | 25% |
| Vanguard Global Equity Income GBP Income | GB00BZ82ZV81 | 7.0% | 13.5% | 0.74 | 2.7% | Quarterly | 20% |
| City of London Investment Trust | CTY / GB0001990497 | 7.0% | 16.0% | 0.72 | 3.8% | Quarterly | 10% |
| JPM US Equity Premium Income UCITS | JEPI / JEIP / IE000U5MJOZ6 | 6.5% | 12.5% | 0.85 | 8.0% | Monthly | 25% |
| JPMorgan Global Growth & Income | JGGI / GB00BYMKY695 | 7.3% | 18.0% | 0.88 | 4.2% | Quarterly | 15% |

Income yield assumptions are rounded from indicative or historical yields, not guaranteed. The pension model distributes a share of current holding value; this does not reproduce exact pay dates, dividend smoothing, JGGI's previous-year-end NAV policy, trust premium/discount changes or credit default events individually. Trust risk is reflected only in the provisional total-return/volatility/correlation inputs and diversification notes. The accumulation stage uses total returns. No changes are made to saved portfolios or to the cash-flow engine.

### Research, 1 January 2027
- CVCG: [AIC snapshot, 30 December 2026](https://www.theaic.co.uk/companydata/cvc-income-growth-gbx), quoted yield 8.26%; [2025 annual report](https://ig.cvc.com/wp-content/uploads/2026/03/CVC-IG-Annual-Report-2025_Website.pdf), 2026 sterling dividend target 9.25p per share. The underlying securities are primarily below investment grade; not a money market or short-duration defensive holding.
- Vanguard: [GBP income share class](https://www.vanguard.co.uk/professional/product/fund/equity/9410/global-equity-income-gbp-income-shares), historical distribution yield 2.66% at 30 November 2026; [quarterly update](https://www.vanguard.co.uk/content/dam/intl/europe/documents/en/global-equity-income-fund-quarterly-update-uk-en-pro.pdf), 0.48% ongoing charge.
- CTY: [AIC snapshot, 30 December 2026](https://www.theaic.co.uk/companydata/city-of-london-investment-trust), quoted yield 3.77%; [issuer dividend information](https://www.janushenderson.com/en-gb/uk-investment-trusts/trust/the-city-of-london-investment-trust-plc/dividends/).
- JGGI: [AIC snapshot, 30 December 2026](https://www.theaic.co.uk/companydata/jpmorgan-global-growth-income), quoted yield 4.17%; [issuer fund information](https://am.jpmorgan.com/gb/en/asset-management/institutional/products/jpmorgan-global-growth-income-plc-gb00bymky695). The trust's annual distribution policy targets at least 4% of prior financial-year-end NAV, not a guaranteed 4% yield on the traded share price.
- Geographic proxies: November 2026 Vanguard portfolio data and [CTY](https://www.theaic.co.uk/companydata/city-of-london-investment-trust/portfolio), [JGGI](https://www.theaic.co.uk/companydata/jpmorgan-global-growth-income/portfolio) AIC portfolio disclosures. Rounded country-group estimates, not full look-through.

### Validation
- JavaScript syntax and regression tests passed (including all 7.2.3 engine checks).
- The selected five holdings at 25/8/27/25/15 CORE weights were added, simulated and saved/reloaded with matching results; distribution defaults and no duplicate JEPI were verified.
- CVCG is reported separately as higher-risk credit, not part of the defensive proxy. Existing holdings were not changed.
- No live browser test or GitHub deployment was performed.

---

# Release 7.2.3 — Annual and monthly funding

## Retirement cash flows
- Annual funding uses the known starting balances and expected payouts, not future realised market returns. It budgets against the largest cumulative spending gap so later receipts cannot pay earlier bills. The forecast incorporates the potential reduction in future payouts from selling fund units at year start.
- Annual spending transfers leave the invested portfolio immediately. Monthly bills are paid from that spending cash and received income. Unused prefunding carries forward without interest and remains separate from Bridge Cash. If received income is below forecast, exceptional additional investment withdrawals are allowed and shown separately. Existing year-end distribution surplus policy is retained.
- Monthly review funds monthly needs directly and uses rolling 12-month performance. A supplied previous annual return anchors only the initial review, not an invented monthly return history.
- Annual living costs and today-basis incomes are valued at the annual review; monthly review updates their inflation basis monthly. Named income begins at its selected age and stops at its end age. One-off expenses and annual financing instalments fall at their commencement-age anniversaries.
- Both Roadmap modes share the Monte Carlo cash-flow path. Example Lifetime is a complete seeded market path; Median Market is an illustrative central market path, not a percentile-by-percentile wealth projection. Wealth at the end age is measured at that birthday, without an additional year of spending.
- Expected nominal returns remain total returns. Payouts are deducted from the paying funds, not added to total return. Explicit option-writing returns and asymmetric covered-call market dynamics are not separately simulated.

## Roadmap and live review
- Monthly funding schedule includes user-defined income names, dividend income, dated one-off expenses, spending-pot usage or monthly CORE and Bridge Cash withdrawals, totals, and shortfalls.
- Annual sale instructions distinguish the initial funding transfer from projected exceptional top-ups and reserve refills. The remaining investment portfolio excludes spending cash.
- Live Annual Review uses the same annual forecast and allows actual unused prefunding to be entered. Monthly mode can project from actual balances, but a confirmed monthly transaction ledger is not included.

## Compatibility and tests
- Existing storage key, project settings, history, sales priorities and fund assumptions retained. Historic results are not recalculated. Rerun strategies for a like-for-like comparison with this release.
- JavaScript syntax and Node regression checks passed, including seeded repeatability, exact project reloads, priority tiers, quarterly distribution timing, annual prefunding versus monthly sales, zero-volatility growth, forecast shortfalls, capital-expense timing, named income/expenditure rendering, cash-flow conservation and Monte Carlo/Roadmap reconciliation. A real browser was not available in the test environment; check the deployed UI after uploading.

---

# Release 7.2.2 — Distribution-funded spending

## Funding policy
- Paid distributions are included in total returns and deducted from paying funds. Cash flows apply other income first, then actual distribution receipts, then the existing Bridge Cash / CORE withdrawal rules. Periodic receipts not immediately needed are available for subsequent months of the same retirement year, without interest. They are not part of the strategic reserve.
- Remaining distribution income at year end (or the final partial simulation year) is either added to Bridge Cash or reinvested in the funds that paid it, in proportion to remaining attributed receipts. Actual payouts may vary; no future payments are advanced. Historic plans default to year-end surplus to Bridge Cash; their existing per-fund payout/accumulation treatment is preserved.
- The simulation includes received but unused payouts in interim total wealth. Coverage measures the share of the after-other-income funding need met by received distribution income. Surplus received income can also clear unmet spending from earlier months.
- The distribution-funded Roadmap is an annual review with monthly funding. It uses its existing median or seeded annual returns smoothed through the year, annual projected spending/income apportioned monthly, and scheduled large expenditure in month 1. It is illustrative, not a selected monthly Monte Carlo path. A strong-year cash refill still occurs at the review. The Roadmap shows received and used payouts, the residual withdrawals and year-end surplus separately. For plans without enabled positive-yield payouts, the original annual prefunding Roadmap is retained.
- Live Annual Review remains a separate full-year prefunding calculation (future payouts not assumed). Confirming records that prefunding plan, not the alternative staged projection. A live monthly transaction ledger is not included.

## Compatibility and validation
- Storage key unchanged; the new surplus setting is saved and restored with projects and simulations. Existing historical simulations are not recalculated.
- Regression tests include exact seeded accumulation-only outputs versus 7.2.1; unchanged saved holdings; priority rules; quarterly payment timing; first-year coverage; both surplus destinations; cash-flow conservation; deterministic Monte Carlo/Roadmap reconciliation; and project restore/default behaviour. JavaScript syntax checked. Actual browser executable was unavailable in the test environment; live deployment should be checked after upload.

---

# Release 7.2.1 — Sale priorities and income funds

## Strategy and comparison
- Comparison holding values are unchanged; fund percentages now match the Strategy page's CORE denominator. Cash share of SIPP is labelled separately. Total CORE and Total SIPP are shown separately. The allocation-difference count remains based on total SIPP weights and explicitly says so.
- In Retirement Strategy, switch on weak-year and/or strong-year fund sale priorities independently. Assign every holding a rank 1 to 4 in the dedicated compact table. 1 sells first; ties sell proportionally to remaining value. A tier is exhausted before the next is used. Unassigned funds default to 4.
- Existing sale methods are retained; each year type uses the default method if its corresponding priority toggle is off. Weak-year priority mode replaces the defensive-reserve shortcut but still honours the selected cash-first or CORE-first rule. Strong-year sale priority also applies to refilling Bridge Cash. The existing cash-flow timing difference between monthly Monte Carlo and annual Roadmap is unchanged.
- Both modes and per-fund ranks are saved with projects, exports and simulation snapshots. Older saved plans default to priorities off. The existing storage key is unchanged; prior results remain historical.
- Annual Roadmap and live Annual Review use the same tier-sale function as the Monte Carlo. Optimisers use whichever priorities the user has set; they do not search new priority orders.

## Covered Call & Premium Income library
The new category contains the following profiles. These are **illustrative scenario inputs**, not predictions or claims of observed fund volatility/correlation. Expected nominal total return includes distributions; the model subtracts payouts from invested assets. A yield higher than assumed total return can diminish capital. The fund identities, distribution frequency and product descriptions were checked on 31 December 2026. Some are new and lack long histories. The 25% relative payout variability is an editable scenario placeholder, not an empirical estimate. For WEEK, weekly cash receipts are aggregated to monthly simulation intervals. No dedicated currency-hedging or covered-call asymmetric-return model is added.

| Fund | ISIN | Total return % | Vol % | Correlation proxy | Modelled payout % | Frequency |
|---|---|---:|---:|---:|---:|---|
| JPM JEPI/JEIP | IE000U5MJOZ6 | 6.5 | 12.5 | .85 | 8 | Monthly |
| JPM JEPG | IE0003UVYC20 | 6.5 | 12.5 | .84 | 8 | Monthly |
| JPM JEPQ | IE000U9J8HX9 | 7.0 | 17.5 | .88 | 10 | Monthly |
| JPM JEPE | IE00064TWYK9 | 6.3 | 13.5 | .78 | 7 | Monthly |
| iShares WINC | IE000KJPDY61 | 6.3 | 13.0 | .86 | 10 | Monthly |
| iShares WCGH | IE000B2UB1Q3 | 6.3 | 12.5 | .86 | 10 | Monthly |
| HANetf WEEK | IE000I50V6C7 | 6.2 | 14.0 | .85 | 8 | Weekly, modelled monthly |
| Global X XYLU/XYLP | IE0002L5QB31 | 6.0 | 13.5 | .88 | 9 | Monthly |
| NEOS SPYI (US non-UCITS) | US78433H3030 | 6.3 | 14.5 | .88 | 10.5 | Monthly |

Source notes and provider pages:
- [JPM premium income range](https://am.jpmorgan.com/gb/en/asset-management/per/funds/etfs/jpm-equity-premium-income-etfs/) and [Q3 2026 equity premium income commentary](https://am.jpmorgan.com/content/dam/jpm-am-aem/emea/regional/en/literature/commentary/jpm-equity-premium-income-commentary-ce-en.pdf) — indicative JEPI/JEPG income range 7–9%, JEPQ 9–11%. These are not guaranteed. [JEPI share class](https://am.jpmorgan.com/ch/en/asset-management/institutional/products/jpm-us-equity-premium-income-active-ucits-etf-usd-dist-ie000u5mjoz6), [JEPQ share class](https://am.jpmorgan.com/de/en/asset-management/institutional/products/jpm-nasdaq-equity-premium-income-active-ucits-etf-usd-dist-ie000u9j8hx9), [JEPE share class](https://am.jpmorgan.com/lu/en/asset-management/adv/products/jpm-europe-equity-premium-income-active-ucits-etf-eur-dist-ie00064twyk9). JEPE's 7% is an illustrative scenario, not an issuer target.
- [WINC issuer](https://www.ishares.com/uk/individual/en/products/335083/ishares-world-equity-high-income-active-ucits-etf-winc) and [WCGH issuer](https://www.blackrock.com/uk/individual/products/354010/ishares-world-equity-high-income-active-ucits-etf) — WINC trailing yield 12.63% at 29 Dec 2026, while the model uses 10% for both. WCGH is a newer hedged share class of the same underlying strategy, not an independent holding. Diversification Check now flags this.
- [WEEK issuer](https://hanetf.com/fund/week-weekly-world-income-etf/) — weekly-paying fund launched September 2026; 8% is a hypothetical scenario, not a verified sustainable yield or issuer target.
- [XYLU issuer](https://globalxetfs.eu/funds/xylu) — S&P 500 synthetic buy-write strategy, monthly distributing class; 9% modelled payout.
- [NEOS US SPYI issuer](https://neosfunds.com/spyi/) — separate US-domiciled fund, not a UCITS alternative and not the State Street SPDR global tracker also known as SPYI. Included for model comparisons only; verify broker/investor eligibility independently. Issuer reported trailing distribution rate of 12.51% at 30 Nov 2026; model uses 10.5%; payments may include return of capital.

Regional diversification estimates use coarse underlying market proxies, not live fund holdings. New fund assumptions can be edited on Assumptions; the underlying fund details indicate provisional confidence.

## Validation
All JavaScript syntax checks and scripted tests passed. Tests compare 500 seeded paths with legacy 7.2.0a (identical with priority switches off), verify strategy load and exact saved allocations, tie splitting, priority exhaustion, separate good/poor-year sales, cash ordering, strong-year cash refills, annual funding, Monte Carlo routing, repeatability, library identities and grouped weekly payout conservation. Full browser UI testing was unavailable in the build environment.

---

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
