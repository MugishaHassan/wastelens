# WasteLens

Tells a canteen cook when to heat each tray, so the last ones stay cold until the lunch line needs them.

**Try it:** https://mugishahassan.github.io/wastelens/

Many canteens get their meals chilled and heat all of them before the doors open, because running out is worse than waste. WasteLens heats what a quiet day needs, follows the line class by class, and calls each extra tray at the last minute that still leaves time to heat it.

| Page | What it does |
|---|---|
| `index.html` | Plays one real school day three ways at once: heat everything, heat more when it looks low, and WasteLens. "Run it yourself" lets you make the calls. |
| `kitchen.html` | The tool for a real kitchen. The cook taps a class when it has eaten. The panel says wait, or how many trays to heat now. It has a practice lunch, needs no account, and works without a connection after the first visit. |
| `proof.html` | The result on 53,266 real lunches, what makes it better or worse, and a button that runs all of them again in your browser. |

## The result

The city of Nantes publishes how many meals each school canteen ordered and how many people ate, every day since 2011. Each lunch was replayed minute by minute with the same code the kitchen page uses.

| On 53,266 lunches | Hot meals left over | More people without a meal |
|---|---:|---:|
| Heat everything first | 500,626 | none |
| Heat more when it looks low | 261,406 | 125,330 |
| **WasteLens** | **362,448** | **782** |

So WasteLens left 27.6% fewer meals over, and 89 more people in every million found no meal. Heating more only when food looks low leaves less over, but far more people go without.

**What is real:** the schools, the days, the meals ordered and the meals eaten. **What is made up:** the order and minute each class arrives, class sizes, and the kitchen (trays of 10, 15 minutes to heat, three at a time). Nobody records those. No real kitchen has used WasteLens yet. `proof.html` shows other kitchens, slow ovens and the cases where it does badly.

## Run it

Open `index.html` in a browser. There is nothing to install or build.

```
node tests/rule-test.cjs            # the rule against brute force, 12,000 random lunches, no peeking at the future
node tests/kitchen-test.cjs         # a usual day, a quiet day, forgotten taps, a slow oven
node tests/nantes-run.cjs check     # all 53,266 lunches, compared with the published result (about a minute)
npm install playwright-core axe-core
node tests/screen-test.cjs          # the pages in Chrome: a whole lunch, offline, phones, accessibility
```

## How it decides

1. **Before lunch** it takes the last 8 lunches on the same weekday, heats what the quietest one needed and keeps the rest cold. It never holds back more than 40% of the food or more than the oven can still heat. With fewer than 5 past lunches it holds nothing back.
2. **During lunch** it corrects the likely total after each class, using Bayes' rule.
3. **A tray is worth heating** if it will probably feed people more than it wastes. One person without food counts as much as ten meals left over.
4. **The call comes** at the last minute that still works, planning for trays 20% slower than the cook said, plus four spare minutes.

| File | Job |
|---|---|
| `live.js` | The rule. Everything else calls it. |
| `kitchen-core.js`, `kitchen.js` | The kitchen page: what the cook tapped, and the screen |
| `line.js`, `trial.js` | One made-up lunch line for a real total, and the count over many lunches |
| `stage.js`, `watch.js`, `proof.js` | Shared drawing, the front page and the proof page |
| `data/nantes.js` | 124,215 canteen days, packed |

## Data and credits

Lunch counts: Ville de Nantes, [Nombre de convives par jour et par cantine à Nantes depuis 2011](https://data.nantesmetropole.fr/explore/dataset/244400404_nombre-convives-jour-cantine-nantes-2011/), Licence Ouverte (Etalab). Left out: closed or blank days, 22 typing errors above 1,200 meals, and 2,407 rows where a canteen reported a day twice. Strike days are counted apart, because kitchens know about them in advance.

An earlier version, a morning planner tested on one Finnish school, is in this repository's history.

The app makes no AI calls.
