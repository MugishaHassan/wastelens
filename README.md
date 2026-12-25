# WasteLens

Tells a canteen cook which trays to heat now and which to keep cold, so spare food is only heated when the lunch line needs it.

**Try it:** https://mugishahassan.github.io/wastelens/

A canteen has to order spare meals, because running out is worse than waste. But once a chilled tray has been heated, it cannot go back in the fridge. WasteLens heats the trays that are almost sure to be needed, follows the line class by class, and keeps the others cold until the last minute that still leaves time to heat them.

| Page | What it does |
|---|---|
| `index.html` | Plays one real school lunch three ways at once: heat everything, heat more when it looks low, and WasteLens. Below it are that school's whole year and the paper card. "Run it yourself" lets you make the calls. |
| `kitchen.html` | The tool for a real kitchen. The cook taps a class when it has eaten. The panel says wait, or how many trays to heat now. Before lunch it gives one time to write on paper, in case the phone stops. After lunch it learns from the leftovers, and asks what happens to the trays that stayed cold. It has a practice lunch, prints the rule on a card for a kitchen without a phone, needs no account, and works without a connection after the first visit. |
| `proof.html` | The result on 39,091 real lunches, what makes it better or worse, and a button that runs all of them again in your browser. |

## The result

The city of Nantes in France publishes how many meals each school canteen ordered and how many people ate, every day since 2011. Each lunch was replayed minute by minute with the same rule the kitchen page uses.

| On 39,091 lunches | Hot meals left over | More people without a meal |
|---|---:|---:|
| Heat everything first | 388,232 | none |
| By eye: heat more when it looks low | 215,526 | 43,574 |
| A sum with a pencil after each class | 298,050 | 88 |
| WasteLens on paper | 291,126 | 54 |
| **WasteLens on a phone** | **281,616** | **104** |

So WasteLens left 27.5% fewer hot meals over (22.5% without the two Covid years), and 15 more people in every million found no meal. On 88% of the days every tray went in the oven in the end and nothing changed. The saving comes from the quiet days.

**The pencil rule:** after each class, divide the people so far by the share of the classes that has eaten. Heat for that number, and one tray more.

**What is real:** the schools, the days, the meals ordered and the meals eaten. **What is made up:** the order and minute each class arrives, the class sizes, and the kitchen (trays of 10, 15 minutes to heat, six at a time, a cook who needs 2 minutes to answer). Nobody records those. **What is assumed:** that these kitchens heated everything first, that they knew before lunch which classes were away, and that every class is counted. No real kitchen has used WasteLens yet. `proof.html` shows other kitchens, slow ovens, an oven that stops, a phone that dies, and the cases where the pencil is better.

## Run it

Open `index.html` in a browser. There is nothing to install or build.

```
node tests/rule-test.cjs            # the rule against brute force, 3,000 random lunches cooked five ways, no call depends on the size of a class still to come
node tests/kitchen-test.cjs         # a usual day, a quiet day, forgotten taps, a slow oven, the paper card
node tests/learn-test.cjs           # made-up kitchens whose cook typed the wrong class sizes
node tests/nantes-run.cjs check     # all 39,091 lunches, compared with the published result (about a minute)
node tests/nantes-run.cjs same      # the same lunches through the code of the kitchen page: every tray at the same minute
npm install playwright-core axe-core
node tests/screen-test.cjs          # the pages in Chrome: a whole lunch, offline, phones, accessibility
```

## How it decides

1. **Before lunch** it takes the last 8 lunches on the same weekday, heats every tray that is at least 85% likely to be needed and keeps the rest cold. If more meals are ordered than on those days, it expects more people. A strike or a trip, when less than half the usual number came, does not count as a quiet day. It never holds back more than 40% of the food or more than the oven can still heat. With fewer than 5 past lunches it holds nothing back.
2. **During lunch** it corrects the odds after each class, using Bayes' rule. When two more trays have become 85% likely, they go in at once.
3. **A tray still in doubt** waits until the last minute that works: time for a tray a quarter slower than the cook said, two minutes for the cook to answer, and three spare minutes. Then it goes in if somebody will probably need it. One person without food counts as much as ten meals left over.
4. **The call stays** on the screen until somebody answers it, until it is too late for a tray to get hot, or until the line has shown that nobody needs it.
5. **After lunch it learns** how long a tray really took, how big each class is, and how many meals were never tapped. Until it has seen three counted lunches, it adds 3 in every 100.
6. **The paper card** is the same rule, worked out before lunch for every class. It decides a class and a half earlier, because nobody does a new sum between two classes. With a slow oven it also sends some cold trays in as the doors open.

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

The settings were chosen on one Finnish school and 50 other Nantes canteens. The 29 canteens in the test were kept apart. Two earlier versions, a morning planner and a rule that made every tray wait, are in this repository's history.

The app makes no AI calls.
