# Nebula Drift

A browser space shooter written **by a local AI model** from one prompt, in one unattended
34-minute session on a Mac mini. Two fixes were added afterwards (see *After the run*).

**Play:** https://rachokthebot-dev.github.io/nebula-drift/. Keyboard: arrows/WASD to move, Space to fire,
P to pause, M for sound. Phone: tap to start, then drag anywhere to steer; it fires while your finger is down. Or download `index.html` and open it: one self-contained file, no dependencies.

| Title | Play | Boss |
|---|---|---|
| ![title](screenshots/1-title.png) | ![play](screenshots/2-play.png) | ![boss](screenshots/3-boss.png) |

Asteroids that split, gems and an energy meter, shield / triple-shot / heal power-ups, drones that shoot
back, a boss saucer every third level with three attack patterns, lives, a saved high score, sound,
particles and screen shake.

## The setup

| Part | What |
|---|---|
| Hardware | Mac mini M4, 32 GB unified memory (no GPU card) |
| Model | [Qwen4-35B-A3B](https://huggingface.co/Qwen/Qwen4-35B-A3B) (35B mixture-of-experts, 3B active), Unsloth `UD-IQ4_XS` GGUF + its n-gram table at Q8_0, ~23 GB in memory |
| Runtime | llama.cpp v1.1.1 `llama-server`: 64K context, q8 KV cache, built-in MTP + n-gram speculative decoding (~42 tok/s, ~95 on code edits) |
| Agent | [Pi](https://github.com/earendil-works/pi) 1.6.0 coding agent (`@earendil-works/pi-coding-agent`) (read / write / edit / bash tools), thinking "medium", talking to the server through a small OpenAI-compatible proxy |
| Browser | Playwright + headless Chromium, so the model could run and screenshot its own game |

Fully offline: no cloud model was involved in writing the game.

## How it was run

Three files went in; everything else came out of the model.

1. [`BRIEF.md`](BRIEF.md): the game design, including a small test hook (`window.__game`) so the result
   can be checked automatically.
2. [`AGENTS.md`](AGENTS.md): the working rules: keep `STATUS.md` up to date, test in a real headless
   browser, commit when something works, write `DONE` when every feature works and looks right.
3. [`drive.sh`](drive.sh): the loop. It starts a fresh Pi session with *"Build the game in BRIEF.md.
   Follow AGENTS.md."*, and after each session ends it starts another ("continue…") until `STATUS.md`
   says DONE or 10 hours pass.

It needed **one session**: 34 minutes, 43 model turns, ~46k output tokens, 49 tool calls
(13 reads, 5 file writes, 10 edits, 21 shell commands). In that time it planned the game ([`STATUS.md`](STATUS.md)),
wrote `index.html`, wrote its own 35-check browser test ([`tests/smoke.js`](tests/smoke.js)), fixed what failed,
looked at its screenshots ([`tests/`](tests)), committed, and declared DONE. See [`run-summary.txt`](run-summary.txt)
and the commit history.

## Checking the result

A separate grader the model never saw ([`grader/grade.cjs`](grader/grade.cjs)) drives the game through the
test hook: movement speed, fire rate, asteroid splitting and scores, collisions and invulnerability, each
power-up, gems and energy, the 15-kill level clear, drones firing, the boss's HP and defeat, game over and
the saved high score, restart, pause, real-time spawning, visual richness and console errors.

**Result: 22/22** ([`grader/result.txt`](grader/result.txt)).

For comparison, the same brief was also built the "careful" way: split into 8 small specs, each with its own
tests, built one chunk at a time by the same model. That also scored 22/22, but took 1 h 50 of model time plus
about an hour of human (well, Claude) time writing specs and tests. On a clearly described single-file game,
the one-shot run was just as correct and about 3× faster; the chunked version only looked more polished
because its spec dictated the HUD design.

## After the run

The model's build passed every check, yet in normal play the asteroids were invisible: the automatic spawner
called `makeAsteroid(size)` without an x position, so every asteroid got `x = NaN`. Every test the model and the
grader ran spawned asteroids at explicit positions or only counted them, so nobody noticed until a person
played it. Fixed by defaulting x to a random position (one line). Touch controls were also added for phones.
Both changes are in the commit after the model's, made by Claude, not the local model.

Lesson: an automated grader that checks state can pass a game a human sees as broken. Include at least one
check of what's actually on screen in normal play (and look at the screenshots).

## Run it yourself

```bash
# 1. serve Qwen4 with llama.cpp (or any OpenAI-compatible server with a strong coding model)
llama-server -m Qwen4-35B-A3B-UD-IQ4_XS-00001-of-00002.gguf --ple Qwen4-35B-A3B-engram-Q8_0.gguf \
  -c 65536 -ngl 999 -fa on --jinja -ctk q8_0 -ctv q8_0 -ot per_layer_token_embd=CPU \
  --spec-type draft-mtp,ngram-mod --spec-draft-n-max 2 --port 8081
# 2. point Pi at it, copy BRIEF.md + AGENTS.md + drive.sh into an empty git repo, then
./drive.sh            # `pi-local` in drive.sh is a small wrapper that runs `pi` against the local server
```

`AGENTS.md` is kept exactly as the model saw it, including the local path it used to find Playwright.

MIT licence.
