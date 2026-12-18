[![make.fun](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/c/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/ruofanliu2027-cyber/makefun-card-game/rank.svg)](https://make.fun/c/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/ruofanliu2027-cyber/makefun-card-game/reward.svg)](https://make.fun/c/best-card-game-20261218-0000)

# Ember & Tide

An open-hand card duel against the Warden, built for make.fun's "Make the best
card game" bounty. Both hands lie face-up on the table — every threat and
answer is visible, so the game is about reading the Warden's hand and
sequencing your own cards better than it sequences its.

## How to play

Serve the game and open it in a desktop browser (no network, no build step):

```sh
node serve.ts        # then open http://localhost:8080
```

- Reduce the Warden to 0 life before it does the same to you. Three
  difficulties: Apprentice, Warden, Stormlord.
- Four suits, told apart by shape and colour: **▲ Ember** deals damage,
  **● Tide** heals and shields, **■ Stone** shields (big Stones also strike),
  **◆ Gale** strikes and draws. Card values run 2–10; the orb is the energy cost.
- **Combos:** play two different suits back-to-back for a named bonus —
  Gale→Ember is Wildfire (+4 damage), Ember→Tide is Steam Veil (+5 shield),
  and there are ten more. **Resonance:** repeat a suit in one turn for +3 power.
- **The moon** turns each round: that suit costs 1 less and hits 2 harder, so
  holding a card for its moon is a real decision.
- Energy refills each turn and grows every two rounds; shield absorbs damage
  then halves; you draw back up to five cards; an empty deck means fatigue.
- Mouse: click a card to play it, hover for a forecast. Keys: 1–7 play,
  Space ends the turn, H help, M sound, R new duel.

## Layout

- `game/` — the playable game as static files (`game/index.html` + `game/src/`)
  - `src/cards.js` — suits, deck, combos · `src/engine.js` — rules and the
    Warden's brain · `src/render.js` — the table · `src/audio.js` — synth
    sounds · `src/main.js` — input and turn flow · `src/style.css` — card art
- `screenshots/` — real renders of the game (table, title, victory, defeat)
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the output
  directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `serve.ts` — tiny local static server for play-testing

MIT licensed; see `LICENSE`.
