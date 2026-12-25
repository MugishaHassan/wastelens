# School evidence and reproducibility

**Original data.** Arja Kuusisto, Jenni Latva and Ella Wilén (2026). *Food waste dataset: secondary school in Finland 2024-2025*. Zenodo. [DOI 10.5281/zenodo.20825233](https://doi.org/10.5281/zenodo.20825233). Licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). The creators did not endorse this project.

## Changes

The source file Food waste data school Finland 2024-2025.xlsx was checked against the publisher's MD5 digest 3f7e610fedc1810f7e8bc1bd47103ee7. The local finland.js array contains the 155 rows with dates, preserving their order. The five columns are DATE (ISO day), MENU (numeric identifier), KSW kg (kitchen and serving waste), PW kg (plate waste) and DINERS. Daily totals in kilograms are the measured amounts. Blank weights are null. No school identity, pupil names, individual records, allergy information, meal names or locations beyond the published region are included. The extracted records retain the CC BY 4.0 license. Models, calculations and commentary are additions by this project.

## Measured facts

- 155 dates from August 8, 2024 through April 11, 2025. 61,652 diner visits. A visit is not a unique person.
- Kitchen/serving waste: 1,243.88 kg across 154 observed days, divided by 61,233 matching visits. September 2, 2024 lacks a kitchen weight. Plate waste: 1,407.754 kg across all 155 days.
- Report each stream as 1,000 times the sum of kilograms divided by its matching diner total. Rank menus only when at least three nonmissing days are available. A high average is a prompt to investigate. Meal composition, portion sizes and menu repetition can all affect the comparison.

## Model and limitations

Run `node verify.cjs` or use evidence.html offline. The first 135 days were the study baseline and the last 20 included a separate intervention by the source researchers. We use the split for a retrospective replay. It is not an independent clinical or causal experiment. The software design was refined after reading the initial replay, so the split policy needs replication on another school before deployment.

1. Interpret recorded diners as the number to cover. This cannot measure unmet demand, actual cooking surplus or avoided waste.
2. Use five-portion batches. Minimize one point for each surplus portion plus three per uncovered diner, preferring the higher count on ties. Fit a fixed plan to the baseline only. Forecast each subsequent day using up to eight earlier same-weekday observations. Update after scoring that day.
3. The fixed comparator cooks all 430 portions at the start. The default staged policy holds at most 15 of these portions for a second round. Its first round is the forecast clipped to 415–430. It can use no more than 430 portions in total. When staff can see incoming demand before service closes, release whole batches up to that limit. When releases are late, credit none to timely coverage.
4. Because the staged policy can reach the fixed count if needed, unchanged coverage in the on-time scenario follows from the rule. It is not evidence of better forecasting. A kitchen could also stage a simple fixed number of batches without a forecast. The comparison is specifically with cooking the whole order at once. The replay does not establish that forecasting beats every alternative.
5. Measured kilograms and modelled portions are deliberately separate. Costs, staff availability, fuel, actual demand, nutritional adequacy and service speed are unknown. No realized saving, avoided emissions or causal reduction is claimed. Record these in a prospective trial before using a split in service. Do not assume a Finnish school represents a Ugandan one.

The synthetic example.csv used on the separate planning screen has no connection to these school records. It expects date,demand. The Weighed waste tool accepts date,menu,kitchen_kg,plate_kg,diners locally for exploratory analysis only. Its data does not alter the fixed reference replay.

## Retrospective check on menu priorities

Each 20-day block uses only earlier measurements to rank menus. Take the five highest pooled grams per diner among IDs with three measurements or more. Compare later measured grams divided by visits within flagged and unflagged groups. Flagged days do not include missing weights. This is exploratory and uses a single school. A menu ID is a rotation position. The final block coincides with an intervention.

The default final kitchen comparison is 7.7 versus 10.4 g per diner. For plates it is 30.6 versus 16.5. In each case four days were flagged and sixteen were outside that group. A pooled mean cannot tell which individual meal to change. The comparisons provide no causal evidence or proof of avoided waste.

Use node measures-test.cjs for the rank and pooled weight checks. The paired trial tab uses staff-entered data separately. Any missed request in either service triggers a review. It does not certify a change as safe.
