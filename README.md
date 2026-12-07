[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/nuecoco/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/nuecoco/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

# Derby at Dusk

A 2D top-down 5-a-side soccer game for the [make.fun](https://make.fun) bounty `best-soccer-game-20261207-1600`. Blue vs Red under the floodlights, three-minute matches, played entirely offline in desktop Chrome — no network needed. All art is drawn with canvas 2D; there are no binary assets.

You are Blue, attacking the right-hand goal. Your captain wears the gold ring. A live scoreboard and match clock sit above the pitch; when the three minutes are up, the full-time whistle blows and the result is shown, with a Play again button to start a fresh derby.

## Controls

- **Move** — WASD or arrow keys
- **Sprint** — Shift (watch your stamina)
- **Click** — pass toward a teammate; click near the goal to shoot
- **Tab** — switch player
- **P** — pause · **R** — restart

## Run it locally

Serve the `game/` folder with any static server, then open it in desktop Chrome:

    cd game
    python3 -m http.server

Then open `http://localhost:8000` in your browser. The game runs from static files only — no build step, no network.

## Determinism

`main.ts` (Node 22) is the deterministic dossier program: it replays the match logic with a fixed seed and prints the same result on every run, so the match can be verified headlessly without a browser.
