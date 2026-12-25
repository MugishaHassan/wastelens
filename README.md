# WasteLens

Tells a school cook how much to cook first, how much to hold back, and the last minute to call for more.

- **index.html** is the cook's page. It opens on Wednesday 19 March 2025: cook 415, hold 15, last call 12:45. Change the time to 12:52 to see one batch left and 19 people uncovered. "My kitchen" keeps the usual amount until five lunches are recorded, and stores them in this browser under `wastelens-today-v1`.
- **evidence.html** is the 155-day school replay behind it. **planner.html** is a separate cost planner with fictional shilling prices.
- `today-core.js` holds the decision rule. It uses the same optimizer and capacity rule as the replay.
- Run `node today-test.cjs`, `node verify.cjs`, `node policy-test.cjs`, `node drill-test.cjs` and `node measures-test.cjs`. No packages are needed.

Meals and refills are simulated from recorded diner counts. No kitchen has used WasteLens and no food savings have been measured.

## Notes on the replay

**Two checks to try.** At the default settings, find 31 October 2024 under “Would it work in another month?” Both plans need three refill days. The constant reserve leaves 140 fewer surplus portions at the same coverage. In “Try staggered requests”, set five minutes left and inspect 19 March. Five portions were called and ready. Ten were never ordered. The replay CSV separates the total missed amount into ordered late and not ordered. Only ordered food counts toward maximum excess. A call exactly at cutoff counts as ordered. A finish exactly at cutoff counts as on time.

Open **evidence.html** for the school replay. Move the batch slider, test a late second round, then click March 19. In Weighed waste, change streams to see different menus, download the CSV template or print a trial. **planner.html** has the separate kitchen planner and a direct link back to the evidence. See DATA.md for the CC BY 4.0 source and methods. Run node verify.cjs for an independent calculation.

Open planner.html directly in Chrome or Edge. No installation or network access is required. The sample contains 40 fictional service days. No real student information is used.

## Reproduce the comparison

- Choose Restore sample under Meal log, then Reset settings on Lunch plan. Friday should show 155 meals. With a 9× penalty it shows 180.
- Reset settings. Backtest evaluates 25 dates. Usual count 200 gives 553 leftovers and 11 missed meals. WasteLens gives 106 and 64.
- Return to Lunch plan and allow three on-demand batches. Backtest again. The last two rows show 562 and 0 versus 122 and 15.
- The replay excludes attendance shocks. The initial forecast never sees the current day's demand. Optional top-ups use actual requests and assume enough staff and ingredients. Penalties reflect choices, not currency. Costs account only for per-meal cost.
- Under Meal log export before replacing. Import UTF-8 CSV with date,demand as the header followed by unique YYYY-MM-DD dates (2000–2099) and nonnegative whole counts through 10000. Up to 3000 rows and 150 KB. No extra columns or quoted fields. An example file is included.

## How to inspect the code

engine.js contains the sample, validation, penalty, optimizer, top-up and rolling evaluation. planner.js handles the interface, printing and local persistence. In the browser the app uses the wastelens-v1 key. Settings reset on reload, the meal log is retained if browser permissions allow. Anonymous aggregate totals only.

The optimizer is a planning aid. Check shortages before adopting any recommendation. No claims of deployed savings.

## Service check

Open Service check before treating a forecast as a cooking plan. Without a verified limit it never starts lower than the usual count rounded up to a batch, and can increase surplus. With a verified maximum, hold enough first-round meals and immediately available backup batches to cover that ceiling. Never substitute a demand estimate for a guaranteed upper limit. The selected reserve must be achievable within service time. If the simulated count exceeds the limit, the simulation falls back to the unknown-limit plan and reports any remaining gap. It cannot reverse a decision already made in the kitchen.

Example with Friday, 5 per batch, 200 usual and a 3× penalty. Set both limit and simulation to 180. Set three extra batches. The protected plan calls for 165 now plus capacity for 15. Try 230 requests and inspect the fallback. Today's ceiling is never retroactively applied to past days.

## Check the forecast against a simpler plan

Use Test a kitchen’s timing. At 12 minutes and 5 minutes per batch, the 20-day gaps are 34 for the split and 39 for the constant reserve. At 15 minutes both reach 29. Click Trace a refill to inspect the underlying day. Use the export for the full audit trail.

Use Replay your own service log with 40 to 3000 daily counts including unserved requests. Weighed waste takes a different CSV. Pair two service dates for the selected menu. Export the pairs before leaving. The comparison pools weights and served counts, keeps missed requests separate and flags any missed meal. The pair log is local to this visit.

Run node policy-test.cjs to verify the two policies across six chronological 20-day windows, nine reserves and nine timing limits. No dependencies required. The batch results are retrospective scenarios. See DATA.md for the source and limitations.

## Timing drill and the cost of protecting coverage

At 12 minutes, use Match reserve to time. Holding only 10 portions changes the split from 1,049 surplus and 34 uncovered to 1,104 and 29. The control enforces a capacity bound under the stated assumptions. It does not infer demand perfectly or promise on-time meals.

Choose Replay a timed drill to record each completed batch in cumulative seconds. The stopwatch uses this browser’s clock. Keep the tab active and allow the kitchen to work normally. Alternatively enter observed elapsed times separated by commas. Example only — 240, 550, 910. With 15 minutes, only the first two make it. The replay cannot measure how early a shortage becomes visible. Export timings before leaving. Use the same menu and waste stream when resuming a paired comparison.

Weighed waste checks the earlier priorities against later measurements. Run node measures-test.cjs to reproduce both streams, missing data handling and resume validation.

## When two fast shifts hide a third

In “Can every shift finish in time?” try the three fictional shifts. All have 720 seconds. Their third batches arrive at 660, 720 and 740 seconds. An average of 707 seconds looks fast enough, but one shift misses the cutoff. Across 20 lunches that shift leaves 34 places uncovered, against 29 with the fixed plan. A ten-portion reserve holds the gap at 29 under all three timings, at a cost of 55 extra surplus portions for the slow shift.

Each observation is replayed separately against the same demand log. Enter your own cumulative completion times or use the timer. Export the comparison to save it. Reopening recalculates the results for the current log and reserve. The slowest recorded shift is no guarantee for tomorrow. Run node drill-test.cjs to check 549 cutoff and reserve combinations.

## Count the food that misses lunch

Select “No refill arrives in time” with three batches held back. Across the 20 test lunches, 15 requested portions miss service under the forecast split and 50 under the constant reserve. If every one is finished and unused, total excess reaches 1,064 and 1,011 portions respectively. The replay CSV reports both limits day by day. A kitchen could cancel a batch or safely reuse some food, so neither figure measures actual discarded food.

A Ugandan school can try the separate shilling planner and record a local shift without uploading student names. The Finnish school supplied the historical data. The timings and Ugandan costs are examples.

## When requests arrive one at a time

Would you accept 85 extra surplus portions to avoid three refill days? With 15 minutes left, both plans leave 29 places uncovered if all requests come at once. The forecast needs a refill on just 19 March. This makes one day disproportionately important.

Choose “Try staggered requests”. In this simulated stress test, staff request batches at minutes 0, 6 and 12. One station takes five minutes per batch. Each batch waits until both its request and the previous batch are ready. The finishes are 5, 11 and 17. Only ten portions make it before lunch ends. Over 20 lunches, the forecast leaves 34 places uncovered. The constant reserve leaves 39 because 4 April also needs a third batch. Match the reserve to time and both return to 29. The forecast now costs 60 extra surplus portions for three fewer refill days.

The replay CSV includes the call interval and finish times for both plans. Actual arrival counts remain unknown. A dry run should record requests as they arrive, staff time, weighed leftovers and requests that went unserved.
