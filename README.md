# WasteLens

Tells a canteen cook which trays to heat now and which to keep cold, so spare food is only heated when the lunch line needs it.

**Try it:** https://mugishahassan.github.io/wastelens/

A canteen has to order spare meals, because running out is worse than waste. But once a chilled tray has been heated, it cannot go back in the fridge. WasteLens heats what a quiet day needs, follows the line class by class, and calls each spare tray at the last minute that still leaves time to heat it.

| Page | What it does |
|---|---|
| `index.html` | Plays one real school lunch three ways at once: heat everything, heat more when it looks low, and WasteLens. Below it is that school's whole year. "Run it yourself" lets you make the calls. |
| `kitchen.html` | The tool for a real kitchen. The cook taps a class when it has eaten. The panel says wait, or how many trays to heat now. It has a practice lunch, needs no account, and works without a connection after the first visit. |
| `proof.html` | The result on 39,091 real lunches, what makes it better or worse, and a button that runs all of them again in your browser. |

## The result

The city of Nantes in France publishes how many meals each school canteen ordered and how many people ate, every day since 2011. Each lunch was replayed minute by minute with the same rule the kitchen page uses.

| On 39,091 lunches | Hot meals left over | More people without a meal |
|---|---:|---:|
| Heat everything first | 388,232 | none |
| Heat more when it looks low | 211,846 | 46,344 |
| **WasteLens** | **280,446** | **114** |

So WasteLens left 27.8% fewer hot meals over, and 17 more people in every million found no meal. On 88% of the days every tray went in the oven in the end and nothing changed. The saving comes from the quiet days.

**What is real:** the schools, the days, the meals ordered and the meals eaten. **What is made up:** the order and minute each class arrives, the class sizes, and the kitchen (trays of 10, 15 minutes to heat, six at a time, a cook who needs 2 minutes to answer). Nobody records those. No real kitchen has used WasteLens yet. `proof.html` shows other kitchens, slow ovens, an oven that stops, and the cases where it does badly.

## Run it

Open `index.html` in a browser. There is nothing to install or build.

```
node tests/rule-test.cjs            # the rule against brute force, 12,000 random lunches, no peeking at the future
node tests/kitchen-test.cjs         # a usual day, a quiet day, forgotten taps, a slow oven
node tests/nantes-run.cjs check     # all 39,091 lunches, compared with the published result (about a minute)
node tests/nantes-run.cjs same      # the same lunches through the code of the kitchen page: every tray at the same minute
npm install playwright-core axe-core
node tests/screen-test.cjs          # the pages in Chrome: a whole lunch, offline, phones, accessibility
```

## How it decides

1. **Before lunch** it takes the last 8 lunches on the same weekday, heats what the quietest one needed and keeps the rest cold. If more meals are ordered than on those days, it expects more people. A strike or a trip, when less than half the usual number came, does not count as a quiet day. It never holds back more than 40% of the food or more than the oven can still heat. With fewer than 5 past lunches it holds nothing back.
2. **During lunch** it corrects the likely total after each class, using Bayes' rule.
3. **A tray is worth heating** when at least one of its ten meals will probably be eaten. One person without food counts as much as ten meals left over.
4. **The call comes** at the last minute that still works, planning for trays a quarter slower than the cook said, two minutes for the cook to answer, and three spare minutes. It stays on the screen until somebody answers it.

| File | Job |
|---|---|
| `live.js` | The rule. Everything else calls it. |
| `kitchen-core.js`, `kitchen.js` | The kitchen page: what the cook tapped, and the screen |
| `line.js`, `trial.js` | One made-up lunch line for a real total, and the count over many lunches |
| `stage.js`, `watch.js`, `proof.js` | Shared drawing, the front page and the proof page |
| `data/nantes.js` | 124,215 canteen days, packed |

## Data and credits

Lunch counts: Ville de Nantes, [Nombre de convives par jour et par cantine à Nantes depuis 2011](https://data.nantesmetropole.fr/explore/dataset/244400404_nombre-convives-jour-cantine-nantes-2011/), Licence Ouverte (Etalab).

Left out of the data file: closed or blank days, 22 typing errors above 1,200 meals, and 2,407 rows where a canteen reported a day twice. Left out of the test: 1,282 lunches on days when most of the city stayed home, such as strikes, because kitchens know about those in advance, and 21 dates on which the file repeats the number ordered as the number eaten.

The settings were chosen on one Finnish school and 50 other Nantes canteens. The 29 canteens in the test were kept apart. An earlier version, a morning planner, is in this repository's history.

The app makes no AI calls.
