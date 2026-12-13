# Working agreement

You are building the game described in `BRIEF.md` on your own, over many sessions. Nobody will answer
questions; decide and keep going.

- Keep `STATUS.md` up to date: what works (tested), what is left, known bugs, next step. Read it and
  `git log --oneline | head -20` at the start of every session.
- The deliverable is `index.html` in this folder (self-contained). You may keep sources in `src/` with a
  build script, as long as `index.html` is always the current build.
- Test in a real headless browser, not just by reading code. Playwright is installed: run Node scripts
  with `NODE_PATH=$HOME/claude/projects/options-trading-guide/node_modules node <script>` and
  `const { chromium } = require('playwright')`. Load `file://<abs path>/index.html?manual=1`, drive it
  through `window.__game`, check `state()`, collect console errors, and take screenshots to look at
  (`page.screenshot`). Keep your test scripts in `tests/` and re-run them after changes.
- Commit with git whenever something new works (`git add -A && git commit -m ...`). Never rewrite history.
- Write code early; let tests and screenshots tell you what is wrong.
- When every feature in BRIEF.md works, is tested and looks good in screenshots, put `DONE` alone on the
  first line of STATUS.md.
