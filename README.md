# poe-ulti-pricer

Generates Path of Exile 1 stash-search regexes that highlight Inscribed Ultimatums worth more than a number you choose.

- **Rewards:** Ultimatums whose reward is a unique or divination card above your threshold.
- **Doubling:** "Doubles sacrificed ..." Ultimatums, valued as sacrifice price x count.

Prices come from poe.ninja and are refreshed hourly by a GitHub Action into `prices.json`. The stash search allows 250 characters, so long lists are split into pages.

Status: the regexes are not yet verified in game.

Local use: `python3 fetch-prices.py Covens && python3 -m http.server`, then open the printed address. Tests: `node test.mjs`.
