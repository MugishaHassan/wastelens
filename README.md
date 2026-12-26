# WasteLens

Keep the spare food. Just don't heat it yet. WasteLens tells a canteen cook which trays can stay cold, and rings at the last safe minute if one is needed after all.

**Try it:** https://mugishahassan.github.io/wastelens/

A cook who is [afraid of running out](https://doi.org/10.3390/resources11010005) heats everything. But heating is the moment a spare meal is lost: French food rules say that a chilled dish must be [eaten on the day it is first reheated](https://www.legifrance.gouv.fr/loda/id/JORFTEXT000021573483), while one that was never opened and stayed below 3 °C [can be served the next day](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000028081402), until its use-by date.

On most days every tray may be needed, and WasteLens says so before lunch: nobody has to tap. On a quiet day it heats the trays that are almost sure to be needed, follows the line class by class, and keeps the others cold until the last minute that still leaves time to heat them.

| Page | What it does |
|---|---|
| `index.html` | Plays one real school lunch three ways at once: heat everything, heat more when it looks low, and WasteLens. Below it are that school's whole year and the paper card. "Run it yourself" lets you make the calls. |
| `kitchen.html` | The tool for a real kitchen. The cook taps a class when it has eaten. The panel says wait, or how many trays to heat now. Before lunch it gives one time to write on paper, in case the phone stops. After lunch it learns from the leftovers, and asks what happens to the trays that stayed cold. It has a practice lunch, prints the rule on a card for a kitchen without a phone, needs no account, and works without a connection after the first visit. |
| `proof.html` | The result on 33,101 real lunches, what makes it better or worse, and a button that runs all of them again in your browser. |

## The result

The city of Nantes in France publishes how many meals each school canteen ordered and how many people ate, every day since 2011. Each lunch up to March 2020, when Covid closed the schools, was replayed minute by minute with the same rule the kitchen page uses.

| On 33,101 lunches | Hot meals left over | More people without a meal | Days when somebody has to count |
|---|---:|---:|---:|
| Heat everything first | 280,911 | none | none |
| By eye: heat more when nothing is left in reserve | 161,447 | 35,986 | none |
| By eye: heat more when only two trays are left | 232,999 | 3,158 | none |
| Two trays stay cold every day, and go in when the counter runs low | 251,269 | 2,068 | none |
| Decide once, before lunch, with one tray to spare | 257,773 | 32 | none |
| A sum with a pencil after each class, one tray to spare | 226,495 | 74 | 91% |
| The same sum, two trays to spare | 246,181 | 0 | 91% |
| WasteLens on a phone, if the cook counts every day | 227,741 | 10 | 91% |
| The same sum, only on the days WasteLens picks | 242,572 | 21 | 15% |
| WasteLens on paper | 241,455 | 4 | 15% |
| **WasteLens on a phone** | **239,656** | **5** | **15%** |

WasteLens left 14.7% fewer hot meals over. In the strictest test, with no class ever away, it was 7.6%. 44% of all the spare meals are left on 15% of the days. WasteLens finds those days before lunch, and on the others the cook has nothing to tap during lunch. On 5% of the lunches some trays stayed cold to the end, about 24 meals each time. With the lunches after March 2020, when far more children stayed home, the cut would be 20%.

The risk is 5 more people without a meal, among 5,693,075 who ate, when every class is counted and nothing breaks. In harder tests, where meals go uncounted, the oven stops or class sizes jump, it was 22 to 289. When the last class was twice its usual size and nobody knew, it was 5,191.

**If the school also counts its children in the morning,** WasteLens takes the number as one more clue. With a count that is 5% off it cut 26%, and 40 more people went without a meal. Heating only for that count, and one tray more, cut 42%, but left 8,662 people without.

**Two trays every day** is what some French canteens do, for example in [Couëron](https://www.lagazettedescommunes.com/1037128/cantines-scolaires-green-menu-facilite-le-don-des-surplus-aux-associations/). A careful cook, who heats them when three hot trays are left, cut 6% and left 488 more people without a meal. If the classes came evenly instead of in rushes, a cook who waits until two are left would leave 6, not 2,068. **Deciding once before lunch** cut 1% in the strictest test, and WasteLens 8%, so watching the line does most of the work.

**What the pencil shows.** With two trays to spare it leaves nobody extra without a meal, and it is safer than the phone when the oven stops (0 more people without a meal, against 166). It costs a sum after every class on 91% of the days. WasteLens saves about as much and says in the morning which days are worth the work. For the same work it saves more: 19% against 12%, and 15% against 10% in the strictest test. When things go wrong the careful pencil is safer: counting every day left 48 to 827 people without a meal in the harder tests. WasteLens also learns how many meals nobody counted.

**The pencil rule:** after each class, divide the people so far by the share of the classes that has eaten. Heat for that number, and one tray more, or two to be careful.

**What is real:** the schools, the days, the meals ordered and the meals eaten. **What is made up:** the order and minute each class arrives, the class sizes, and the kitchen (trays of 10, 15 minutes to heat, six at a time, a cook who needs 2 minutes to answer). Nobody records those. **What is assumed:** that these kitchens heated everything first, that they knew before lunch which classes were away, and that every class is counted. No real kitchen has used WasteLens yet. `proof.html` shows other kitchens, slow ovens, an oven that stops, a phone that dies, and the cases where the pencil is better.

## Run it

Open `index.html` in a browser. There is nothing to install or build.

```
node tests/rule-test.cjs            # the rule against brute force, 3,000 random lunches cooked five ways, no call depends on the size of a class still to come
node tests/kitchen-test.cjs         # a usual day, a quiet day, late trays, forgotten taps, a slow oven, the paper card
node tests/learn-test.cjs           # made-up kitchens whose cook typed the wrong class sizes
node tests/nantes-run.cjs check     # all 33,101 lunches, compared with the published result (about a minute)
node tests/nantes-run.cjs same      # the same lunches through the code of the kitchen page: every tray at the same minute
npm install playwright-core axe-core
node tests/screen-test.cjs          # the pages in Chrome: a whole lunch, offline, phones, accessibility
```

## How it decides

1. **Before lunch** it takes the last 8 lunches on the same weekday and the last 3 lunches on any day. If even the last tray has a chance of 40% or more, everything is heated and nobody has to tap. Otherwise it heats every tray that is at least 85% likely to be needed and keeps the rest cold. If more meals are ordered than on those days, it expects more people. A strike or a trip, when less than half the usual number came, does not count as a quiet day. It never holds back more than 40% of the food or more than the oven can still heat. With fewer than 5 past lunches it holds nothing back.
2. **During lunch** it corrects the odds after each class, using Bayes' rule. When three more trays have become 85% likely, they go in at once.
3. **A tray still in doubt** waits until the last minute that works: time for a tray a quarter slower than the cook said, two minutes for the cook to answer, and three spare minutes. Then it goes in, unless it is almost certain that nobody needs it. Trays due within six minutes of each other go in together. It would rather heat 20 meals for nothing than send one person away.
4. **The call stays** on the screen until somebody answers it, until it is too late for a tray to get hot, or until the line has shown that nobody needs it.
5. **After lunch it learns** how long a tray really took, how big each class is, and how many meals were never tapped. Until it has seen three counted lunches, it adds 3 in every 100.
6. **The paper card** is the same rule, worked out before lunch for every class. It prints in English or French. It decides a class and a half earlier, because nobody does a new sum between two classes. With a slow oven it also sends some cold trays in as the doors open.

| File | Job |
|---|---|
| `live.js` | The rule, and the paper card made from it. Everything else calls it. |
| `kitchen-core.js`, `kitchen.js` | The kitchen page: what the cook tapped, and the screen |
| `line.js`, `trial.js` | One made-up lunch line for a real total, and the count over many lunches |
| `stage.js`, `watch.js`, `proof.js` | Shared drawing, the front page and the proof page |
| `data/nantes.js` | 124,215 canteen days, packed |

## Data and credits

Lunch counts: Ville de Nantes, [Nombre de convives par jour et par cantine à Nantes depuis 2011](https://data.nantesmetropole.fr/explore/dataset/244400404_nombre-convives-jour-cantine-nantes-2011/), Licence Ouverte (Etalab).

Left out of the data file: closed or blank days, 22 typing errors above 1,200 meals, and 2,407 rows where a canteen reported a day twice. Left out of the test: 1,282 lunches on days when most of the city stayed home, such as strikes, because kitchens know about those in advance, and 21 dates on which the file repeats the number ordered as the number eaten.

The settings were chosen on one Finnish school and 50 other schools in Nantes (87 canteen names in the city's file). The 29 canteens in the test were kept apart. Two earlier versions, a morning planner and a rule that made every tray wait, are in this repository's history.

The app makes no AI calls.
