# Nebula Drift — game brief

An original vertical space shooter for the browser. One self-contained `index.html` (inline CSS and JS,
canvas 2D, no libraries, no network, works from `file://`). Looks polished: dark purple nebula sky,
parallax starfield, a ringed planet drifting slowly in the background, neon cyan player, pink enemies.

## Play

- **Canvas** 960×640 logical pixels, scaled to fit the window with letterboxing; crisp on retina.
- **Player ship** near the bottom. Move with Arrow keys or WASD (speed 360 px/s), clamped to the canvas.
  Hold Space to fire: one cyan bullet every 0.18 s, speed 720 px/s upward.
- **Asteroids** spawn above the top edge and drift down (60–140 px/s) with slow rotation and irregular
  polygon shapes. Sizes: large (radius 40), medium (24), small (14). A bullet hit destroys an asteroid;
  large splits into 2 medium, medium into 2 small, small disappears. Score: large 20, medium 50, small 100.
- **Gems**: a destroyed asteroid drops a pink gem with 25% chance. Gems drift down; touching one gives +50
  score and +10% energy (energy meter 0–100%, shown on the right).
- **Power-ups** (5% drop chance from any destroyed asteroid or drone, or 100% from a full energy meter, which
  then resets to 0): `shield` (absorbs the next hit, lasts 10 s), `triple` (three bullets in a 15° spread,
  8 s), `heal` (+1 life, max 5).
- **Drones** from level 2: pink ships that zigzag down and fire pink bullets at the player every 1.5 s.
  Destroying one: +150.
- **Lives**: 3 hearts. Any collision with an asteroid, drone, enemy bullet or the boss costs 1 life (or
  the shield), then 2 s of invulnerability (ship blinks). 0 lives → game over.
- **Levels**: a level is cleared after `10 + 5 × level` kills (asteroids of any size and drones count).
  Every 3rd level (3, 6, 9 …) is a **boss** level instead: a pink saucer with an HP bar at the top,
  HP `40 + 20 × (level / 3)`, moving side to side and cycling 3 attack patterns (aimed shots, a radial
  burst, a sweeping spray). Each bullet hit is 1 damage. Defeating it: +1000 and the next level starts.
  Show a short "LEVEL N" banner at each level start.
- **HUD**: score, high score, level, hearts, active power-up with its remaining time, energy meter, a sound
  toggle (WebAudio blips for shoot, explosion, pickup, hit; default on).
- **Screens**: title ("press Enter or click to start"), playing, paused (P or Escape toggles), game over
  (final score, high score, "press Enter to play again"). High score persists in `localStorage` key
  `nebula.hi`.
- **Juice**: explosion particles, small screen shake on player hit, score pop-ups.

## Test hook (required, exactly this API)

`window.__game` must exist after load:

```js
__game.state()   // → { screen: 'title'|'playing'|'paused'|'over', score, hi, lives, level, kills, energy,
                  //     shield: bool, weapon: 'single'|'triple', invulnerable: bool,
                  //     player: {x, y}, boss: null | {hp, maxHp, x, y},
                  //     counts: {asteroids, drones, gems, powerups, bullets, enemyBullets} }
__game.start()   // title/over → playing (fresh game: score 0, 3 lives, level 1)
__game.step(ms)  // advance the simulation by ms (in steps of at most 1000/60 ms), reading the current keys
__game.debug.spawn(type, x, y, opts)   // type: 'asteroid' (opts.size 'large'|'medium'|'small', opts.vx, opts.vy),
                                        // 'drone', 'gem', 'powerup' (opts.kind), 'boss'
__game.debug.setLevel(n)   // start level n now (boss level if n % 3 === 0)
__game.debug.setLives(n)
__game.debug.clear()       // remove all asteroids, drones, gems, power-ups, bullets
```

With `?manual=1` in the URL the game runs no animation loop and spawns nothing on its own: time only moves
through `__game.step(ms)`, and only `debug.spawn` creates objects. Rendering still happens on each step.
Without `?manual=1` it plays normally with `requestAnimationFrame`. Positions are canvas pixels, y grows
downward; the player starts at x = 480, y = 560.
