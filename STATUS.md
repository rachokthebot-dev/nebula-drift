DONE

# Status

## Plan

Build **Nebula Drift** per BRIEF.md as a single self-contained `index.html` (inline CSS/JS, canvas 2D, no deps).

### Architecture

- Single `index.html`: canvas 960×640 logical, letterbox-scaled to window, retina (devicePixelRatio) aware.
- Game state object `G` + `update(dt)` / `render()`; fixed-step simulation (≤1000/60 ms chunks).
- `?manual=1`: no rAF loop, no auto-spawn; `__game.step(ms)` drives time and rendering (`step(0)` renders only).
- Entities: player (bullets), asteroids (large→2 medium→2 small, irregular polygons), drones (zigzag, aimed fire every 1.5 s), gems, power-ups (shield/triple/heal), enemy bullets, particles, score pop-ups, boss (3 attack patterns, HP bar).
- Levels: clear at `10 + 5×level` kills; every 3rd level is a boss (`HP 40 + 20×(level/3)`); "LEVEL N" banner.
- Lives (3, max 5), 2 s invulnerability blink, energy meter (gem +10%, full → power-up drop + reset), shield 10 s, triple 8 s (±15° spread).
- HUD: score/hi/level/hearts/power-up timers/energy meter/sound toggle (M). Screens: title, playing, paused (P/Esc), game over. High score in `localStorage['nebula.hi']`.
- Juice: explosion particles, screen shake on player hit, score pop-ups.
- WebAudio blips (shoot/explode/pickup/hit), default on, lazy AudioContext, fully guarded.
- Test hook `window.__game` with the exact API from the brief (`state`, `start`, `step`, `debug.spawn/setLevel/setLives/clear`); `state().boss` includes `x, y` per brief.

### Steps

1. [x] Write this plan.
2. [x] Build full game in `index.html` (all features + test hook).
3. [x] Playwright smoke tests in `tests/` (manual mode, spawn/fire/kill/split, boss level, lives, screens, console errors, screenshots).
4. [x] Iterate on failures, verify screenshots look right.
5. [x] Non-manual mode sanity check (rAF, auto-spawn, no errors).
6. [x] Update STATUS.md, commit.

## Current

**Complete.** All 35 smoke checks pass (`tests/smoke.js`), zero console/page errors.

What works (tested via `NODE_PATH=$HOME/claude/projects/options-trading-guide/node_modules node tests/smoke.js`):

- Title screen → `start()` → playing at (480, 560); fresh state score 0 / 3 lives / level 1.
- Manual mode spawns nothing on its own; movement 360 px/s; Space fires; bullets cleaned offscreen.
- Asteroid splits: large→2 medium (+20), small kill +100, kills counted, 15 kills clear level 1.
- Gems: +50 score / +10 energy; full meter resets and drops a power-up.
- Shield absorbs a hit without losing a life, then 2 s invulnerability; triple = 3 bullets per shot.
- Drones fire within 1.5 s; collision costs 1 life; 0 lives → game over; Enter/`start()` restarts fresh.
- P/Escape pause & resume (overlay verified in screenshot).
- Level 3 is a boss (HP 60), fires, and is defeatable by player bullets (test tracks the sine motion with lead).
- Non-manual mode: rAF loop, auto-spawns, no page errors.
- Screenshots (`tests/shot-*.png`): title, playing, boss, paused, game over — all look right.

Notes from iteration:

- Sound toggle is **M** (S is "move down" in WASD).
- Early test failures were test-harness bugs (entities spawned at x=480 while the player had moved; `debug.clear()` wiping bullets mid-flight and asteroids), not game bugs.
- Energy meter restyled (backing, ticks, glow) after the empty-outline frame looked like an artifact.

Next step: none — deliverable is `index.html` in this folder.
## Graphics overhaul (branch `hermes-graphics`, 2026-12-14)

What works (tested in headless Chromium, screenshots in `screenshots/` + `~/claude/scratch/hermes-nebula/`):
- `index.html` is still one self-contained file; gameplay numbers, controls and the `window.__game` API are unchanged.
- Particles rewritten: `spark/puff/chunk/ring/flash/sparkle`, `explode(x,y,color,n,{big,debris,smoke,ringR})`, additive/non-additive split, budget `MAX_PARTS = 700`.
- Player: hull gradient, cockpit, blinking nav lights, engine flame, halo, shield shimmer; visual-only `bank`/`thrust`.
- Asteroids: gradient fill, craters, rim light, hit sparks, size-scaled explosions with debris.
- Drones/boss: damage flash, thruster glow, charging eye, low-HP smoke, chasing rim lights, dome/spikes, multi-explosion death.
- Background: 3 parallax star layers, baked far nebula/galaxies + ringed planet (offscreen canvases), shooting stars.
- Gems pulse/rotate; power-ups have distinct icons + halos.
- HUD: glass panels, animated score counter and energy meter, level chip + kills bar, hearts, power-up chips, sound toggle, boss HP bar, sliding banner.
- Title: animated logo + attract mode (drifting ships/rocks).
- Game over: `updateBackground(0)` is run on the final death so the death explosion renders before the fade-in overlay; HUD stays visible while `G.overT > 0`.

Known issues: none observed. Live rAF frame timing: median 9.6 ms, p95 15 ms. `tests/smoke.js`: ALL TESTS PASSED.
Next step: review/merge `hermes-graphics` if the look is approved.
