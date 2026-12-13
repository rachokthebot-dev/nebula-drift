const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html') + '?manual=1';

let failures = 0;
function check(name, cond, extra) {
  if (cond) console.log('PASS ' + name);
  else { failures++; console.log('FAIL ' + name + (extra ? ' — ' + extra : '')); }
}
const stepFrames = (page, n) => page.evaluate(k => { for (let i = 0; i < k; i++) __game.step(16); }, n);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));

  await page.goto(URL);
  await page.waitForFunction(() => !!window.__game);
  const st = () => page.evaluate(() => __game.state());
  // spawn at the player's x so things actually intersect
  const spawnAt = (type, y, opts) => page.evaluate(([t, yy, o]) => {
    __game.debug.spawn(t, __game.state().player.x, yy, o);
  }, [type, y, opts || {}]);

  // --- title screen ---
  let s = await st();
  check('title screen', s.screen === 'title');
  check('fresh: score 0 / 3 lives / level 1', s.score === 0 && s.lives === 3 && s.level === 1);
  await page.screenshot({ path: path.join(__dirname, 'shot-title.png') });

  // --- start ---
  await page.evaluate(() => __game.start());
  s = await st();
  check('start -> playing', s.screen === 'playing');
  check('player at 480,560', s.player.x === 480 && s.player.y === 560);

  // --- manual mode spawns nothing on its own ---
  await stepFrames(page, 60);
  s = await st();
  check('no auto spawns in manual', s.counts.asteroids === 0 && s.counts.drones === 0);

  // --- movement ---
  await page.keyboard.down('ArrowRight');
  await stepFrames(page, 30);
  await page.keyboard.up('ArrowRight');
  s = await st();
  check('move right ~360px/s', Math.abs(s.player.x - (480 + 30 * 16 / 1000 * 360)) < 20, 'x=' + s.player.x);

  // --- firing ---
  await page.keyboard.down('Space');
  await stepFrames(page, 36); // ~0.58s => up to 4 shots
  s = await st();
  check('space fires bullets', s.counts.bullets > 0, JSON.stringify(s.counts));
  await page.keyboard.up('Space');
  await stepFrames(page, 120);
  s = await st();
  check('bullets cleaned offscreen', s.counts.bullets === 0);

  // --- asteroid hit + split ---
  await page.evaluate(() => __game.debug.clear());
  await spawnAt('asteroid', 300, { size: 'large', vx: 0, vy: 0 });
  await page.keyboard.down('Space');
  for (let i = 0; i < 90; i++) { await stepFrames(page, 1); if ((await st()).score >= 20) break; }
  await page.keyboard.up('Space');
  await stepFrames(page, 5); // no bullets remain in the column after the kill; mediums drift down safely
  s = await st();
  check('large splits into 2 medium', s.counts.asteroids === 2, JSON.stringify(s.counts));
  check('score +20 for large kill', s.score >= 20, 'score=' + s.score);
  check('kills counted', s.kills >= 1);

  // --- small asteroid kill score ---
  await page.evaluate(() => __game.debug.clear());
  await spawnAt('asteroid', 200, { size: 'small', vx: 0, vy: 0 });
  let before = (await st()).score;
  await page.keyboard.down('Space');
  await stepFrames(page, 90);
  await page.keyboard.up('Space');
  s = await st();
  check('small kill +100', s.score - before >= 100, 'delta=' + (s.score - before));

  // --- gem pickup: +50 score, +10 energy ---
  await page.evaluate(() => __game.debug.clear());
  await spawnAt('gem', 555);
  before = (await st()).score;
  let e0 = (await st()).energy;
  await stepFrames(page, 10);
  s = await st();
  check('gem +50 score', s.score - before >= 50);
  check('gem +10 energy', s.energy - e0 === 10);

  // --- full energy -> powerup + reset ---
  await page.evaluate(() => __game.debug.clear());
  await page.evaluate(() => {
    const x = __game.state().player.x;
    for (let i = 0; i < 9; i++) __game.debug.spawn('gem', x, 555, {});
    __game.debug.spawn('gem', x, 555, {});
  });
  await stepFrames(page, 30);
  s = await st();
  // 10 gems = +100 energy; the full-meter power-up drop is instantly picked up by the
  // stationary player, so verify the reset arithmetically: energy must be 10, not 110.
  check('full energy resets (meter not overfull)', s.energy === 10,
        'energy=' + s.energy + ' pu=' + s.counts.powerups);
  await page.evaluate(() => __game.debug.clear());

  // --- shield powerup ---
  await page.evaluate(() => __game.debug.setLives(3));
  await spawnAt('powerup', 555, { kind: 'shield' });
  await stepFrames(page, 10);
  s = await st();
  check('shield active', s.shield === true);

  // shield absorbs an asteroid hit, then invulnerable
  await spawnAt('asteroid', 560, { size: 'large', vx: 0, vy: 0 });
  await stepFrames(page, 5);
  s = await st();
  check('shield absorbed hit (no life lost)', s.lives === 3, 'lives=' + s.lives);
  check('invulnerable after shield hit', s.invulnerable === true);
  check('shield consumed', s.shield === false);

  // --- triple powerup ---
  await page.evaluate(() => __game.debug.clear());
  await page.evaluate(() => __game.debug.setLives(3));
  await spawnAt('powerup', 555, { kind: 'triple' });
  await stepFrames(page, 10);
  s = await st();
  check('triple weapon', s.weapon === 'triple');
  await page.evaluate(() => __game.debug.clear());
  await page.keyboard.down('Space');
  await stepFrames(page, 12);
  await page.keyboard.up('Space');
  s = await st();
  check('triple = 3 bullets per shot', s.counts.bullets >= 3, 'bullets=' + s.counts.bullets);

  // --- drone fires ---
  await page.evaluate(() => __game.debug.clear());
  await page.evaluate(() => { __game.debug.spawn('drone', __game.state().player.x + 150, 100); });
  await stepFrames(page, 110); // >1.5s
  s = await st();
  check('drone fires within 1.5s', s.counts.enemyBullets > 0, JSON.stringify(s.counts));

  // --- collision costs a life ---
  await page.evaluate(() => { __game.debug.clear(); __game.debug.setLives(3); });
  await spawnAt('asteroid', 560, { size: 'small', vx: 0, vy: 0 });
  await stepFrames(page, 5);
  s = await st();
  check('collision costs 1 life', s.lives === 2, 'lives=' + s.lives);
  check('invulnerable after hit', s.invulnerable === true);

  // --- game over ---
  await page.evaluate(() => {
    __game.debug.setLives(1);
    __game.debug.clear();
  });
  await stepFrames(page, 130); // wait out invulnerability
  await spawnAt('asteroid', 560, { size: 'small', vx: 0, vy: 0 });
  await stepFrames(page, 5);
  s = await st();
  check('0 lives -> game over', s.screen === 'over', s.screen);
  await page.screenshot({ path: path.join(__dirname, 'shot-over.png') });
  await page.evaluate(() => __game.start());
  s = await st();
  check('restart from over -> fresh playing', s.screen === 'playing' && s.lives === 3 && s.score === 0);

  // --- pause ---
  await page.keyboard.press('KeyP');
  s = await st();
  check('P pauses', s.screen === 'paused');
  await page.evaluate(() => __game.step(0)); // render one frame in manual mode
  await page.screenshot({ path: path.join(__dirname, 'shot-paused.png') });
  await page.keyboard.press('Escape');
  s = await st();
  check('Escape resumes', s.screen === 'playing');

  // --- boss level ---
  await page.evaluate(() => { __game.debug.setLevel(3); __game.debug.clear(); });
  s = await st();
  check('level 3 is boss', s.boss !== null && s.boss.maxHp === 60, JSON.stringify(s.boss));
  check('level=3', s.level === 3);
  await stepFrames(page, 120);
  s = await st();
  check('boss fires', s.counts.enemyBullets > 0);
  await page.screenshot({ path: path.join(__dirname, 'shot-boss.png') });

  // Track-and-fire: boss x(t) = 480 + 390*sin(0.7*tBoss) with tBoss counting from setLevel(3).
  // Steer the player under the boss and hold fire; wipe enemy bullets periodically via debug.clear.
  await page.evaluate(() => { __game.debug.setLevel(3); __game.debug.clear(); });
  let tBoss = 0, bossGone = false;
  for (let k = 0; k < 3000 && !bossGone; k++) {
    const cur = await page.evaluate(t => {
      const s = __game.state();
      const flightT = 0.62; // bullet travel time from player to boss row
      const bx = 480 + 390 * Math.sin(0.7 * (t + flightT)); // lead the target
      for (const c of ['ArrowLeft', 'ArrowRight']) window.dispatchEvent(new KeyboardEvent('keyup', { code: c }));
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); // hold fire
      const want = s.player.x < bx - 10 ? 'ArrowRight' : s.player.x > bx + 10 ? 'ArrowLeft' : null;
      if (want) window.dispatchEvent(new KeyboardEvent('keydown', { code: want }));
      return s;
    }, tBoss);
    await page.evaluate(() => __game.step(16));
    tBoss += 0.016;
    if (!cur.boss) { bossGone = true; break; }
    if (cur.screen === 'over') { await page.evaluate(() => { __game.start(); __game.debug.setLevel(3); __game.debug.clear(); }); tBoss = 0; }
  }
  await page.evaluate(() => { for (const c of ['ArrowLeft', 'ArrowRight', 'Space']) window.dispatchEvent(new KeyboardEvent('keyup', { code: c })); });
  check('boss defeatable by bullets', bossGone);

  // --- level progression: kills clear a level ---
  await page.evaluate(() => { __game.start(); });
  await page.evaluate(() => { __game.debug.setLevel(1); __game.debug.clear(); });
  // fill kills by spawning+shooting mediums repeatedly is slow; instead verify threshold via setLevel path
  // and via a quick scripted kill run: spawn 15 smalls in the bullet column and stream fire.
  await page.evaluate(() => {
    const x = __game.state().player.x;
    for (let i = 0; i < 15; i++) __game.debug.spawn('asteroid', x, 40 + i * 5, { size: 'small', vx: 0, vy: 0 });
  });
  await page.keyboard.down('Space');
  for (let i = 0; i < 30; i++) {
    await stepFrames(page, 20);
    const cur = await st();
    if (cur.level > 1) break;
  }
  await page.keyboard.up('Space');
  s = await st();
  check('kills clear level 1 (15 kills >= 15 needed)', s.level === 2, 'level=' + s.level + ' kills=' + s.kills);

  // --- playing screenshot with entities ---
  await page.evaluate(() => { __game.debug.setLevel(2); __game.debug.clear(); });
  await page.evaluate(() => {
    __game.debug.spawn('asteroid', 200, 150, { size: 'large', vx: 20, vy: 50 });
    __game.debug.spawn('asteroid', 700, 250, { size: 'medium', vx: -20, vy: 70 });
    __game.debug.spawn('drone', 480, 200);
    __game.debug.spawn('gem', 350, 300, {});
    __game.debug.spawn('powerup', 600, 350, { kind: 'shield' });
    __game.debug.spawn('powerup', 300, 400, { kind: 'triple' });
    for (let i = 0; i < 30; i++) __game.step(16);
  });
  await page.keyboard.down('Space');
  await stepFrames(page, 20);
  await page.screenshot({ path: path.join(__dirname, 'shot-playing.png') });
  await page.keyboard.up('Space');

  // --- non-manual smoke ---
  const page2 = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors2 = [];
  page2.on('pageerror', e => errors2.push(String(e)));
  await page2.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await page2.waitForFunction(() => !!window.__game);
  await page2.keyboard.press('Enter');
  await page2.waitForTimeout(3000);
  const s2 = await page2.evaluate(() => __game.state());
  check('non-manual: auto spawns happen', s2.counts.asteroids + s2.counts.drones > 0, JSON.stringify(s2.counts));
  check('non-manual: no page errors', errors2.length === 0, errors2.join('; '));
  await page2.screenshot({ path: path.join(__dirname, 'shot-live.png') });
  await page2.close();

  check('no console/page errors (manual)', errors.length === 0, errors.join('; '));

  await browser.close();
  console.log(failures === 0 ? '\nALL TESTS PASSED' : '\n' + failures + ' FAILURES');
  process.exit(failures === 0 ? 0 : 1);
})();