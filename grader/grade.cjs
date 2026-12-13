// Hidden grader for Nebula Drift. Neither build sees this file.
//   npm i playwright && node grader/grade.cjs <dir-with-index.html> <out-dir>
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const dir = path.resolve(process.argv[2]);
const out = path.resolve(process.argv[3] || path.join(dir, 'grade-out'));
fs.mkdirSync(out, { recursive: true });
const url = 'file://' + path.join(dir, 'index.html');
const results = [];
const errors = [];

async function check(name, fn) {
  let ok = false, note = '';
  try { const r = await fn(); ok = r === true; if (!ok) note = JSON.stringify(r).slice(0, 300); }
  catch (e) { note = String(e).slice(0, 300); }
  results.push({ name, ok, note });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  — ' + note}`);
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const S = () => page.evaluate(() => __game.state());
  const step = ms => page.evaluate(ms => __game.step(ms), ms);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const stepFrames = async (n) => { for (let i = 0; i < n; i++) await step(1000 / 60); };
  const fresh = async () => {
    await page.goto(url + '?manual=1'); await page.evaluate(() => localStorage.clear());
    await page.goto(url + '?manual=1'); await page.waitForFunction(() => window.__game, null, { timeout: 5000 });
  };
  const play = async () => { await fresh(); await ev(() => __game.start()); };
  const spawnAtPlayer = (type, opts) => ev(([t, o]) => { const p = __game.state().player; __game.debug.spawn(t, p.x, p.y, o); }, [type, opts || {}]);

  await check('loads, hook present, title screen', async () => { await fresh(); const s = await S(); return s.screen === 'title' || s; });
  await check('start → fresh game', async () => {
    await ev(() => __game.start()); const s = await S();
    return (s.screen === 'playing' && s.score === 0 && s.lives === 3 && s.level === 1 && Math.abs(s.player.x - 480) < 2 && Math.abs(s.player.y - 560) < 2) || s;
  });
  await check('arrow left moves 360 px/s', async () => {
    await play(); await page.keyboard.down('ArrowLeft'); await step(500); await page.keyboard.up('ArrowLeft');
    const s = await S(); return Math.abs(s.player.x - 300) <= 15 || s.player;
  });
  await check('WASD moves (D right, W up)', async () => {
    await play(); await page.keyboard.down('d'); await page.keyboard.down('w'); await step(250);
    await page.keyboard.up('d'); await page.keyboard.up('w');
    const s = await S(); return (s.player.x > 540 && s.player.y < 520) || s.player;
  });
  await check('player clamped to canvas', async () => {
    await play(); await page.keyboard.down('ArrowLeft'); await step(5000); await page.keyboard.up('ArrowLeft');
    const s = await S(); return (s.player.x >= 0 && s.player.x <= 60) || s.player;
  });
  await check('space fires ~5–6 bullets per second', async () => {
    await play(); await page.keyboard.down('Space'); await step(1000); await page.keyboard.up('Space');
    const s = await S(); return (s.counts.bullets >= 4 && s.counts.bullets <= 7) || s.counts;
  });
  await check('large asteroid: +20 and splits into 2 medium', async () => {
    await play(); await ev(() => __game.debug.spawn('asteroid', 480, 300, { size: 'large', vx: 0, vy: 0 }));
    await page.keyboard.down('Space');
    for (let i = 0; i < 120; i++) { await step(1000 / 60); const s = await S(); if (s.score > 0) { await page.keyboard.up('Space'); return (s.score === 20 && s.counts.asteroids === 2) || s; } }
    await page.keyboard.up('Space'); return 'never hit';
  });
  await check('collision costs a life, 2 s invulnerability', async () => {
    await play(); await spawnAtPlayer('asteroid', { size: 'large', vx: 0, vy: 0 }); await stepFrames(6);
    const a = await S(); await ev(() => __game.debug.clear()); await step(2200); const b = await S();
    return (a.lives === 2 && a.invulnerable === true && b.invulnerable === false) || { a: [a.lives, a.invulnerable], b: b.invulnerable };
  });
  await check('shield absorbs one hit', async () => {
    await play(); await spawnAtPlayer('powerup', { kind: 'shield' }); await stepFrames(6); const a = await S();
    await spawnAtPlayer('asteroid', { size: 'large', vx: 0, vy: 0 }); await stepFrames(6); const b = await S();
    return (a.shield === true && b.lives === 3 && b.shield === false) || { a: a.shield, b: [b.lives, b.shield] };
  });
  await check('triple shot fires 3 bullets', async () => {
    await play(); await spawnAtPlayer('powerup', { kind: 'triple' }); await stepFrames(6); const a = await S();
    await page.keyboard.down('Space'); await stepFrames(2); await page.keyboard.up('Space'); const b = await S();
    return (a.weapon === 'triple' && b.counts.bullets >= 3) || { w: a.weapon, bullets: b.counts.bullets };
  });
  await check('heal +1 life', async () => {
    await play(); await spawnAtPlayer('powerup', { kind: 'heal' }); await stepFrames(6); const s = await S(); return s.lives === 4 || s.lives;
  });
  await check('gem +50 score, +10% energy', async () => {
    await play(); await spawnAtPlayer('gem'); await stepFrames(6); const s = await S();
    return (s.score === 50 && Math.abs(s.energy - (s.energy > 1 ? 10 : 0.1)) < 1e-6) || [s.score, s.energy];
  });
  await check('15 kills clear level 1', async () => {
    await play();
    await ev(() => { for (let i = 0; i < 16; i++) __game.debug.spawn('asteroid', 480, 80 + i * 22, { size: 'small', vx: 0, vy: 0 }); });
    await ev(() => __game.debug.setLives(5));
    await page.keyboard.down('Space');
    for (let i = 0; i < 40; i++) { await step(250); if ((await S()).level >= 2) break; }
    await page.keyboard.up('Space'); const s = await S(); return (s.level === 2) || [s.level, s.kills];
  });
  await check('drone fires at the player', async () => {
    await play(); await ev(() => __game.debug.spawn('drone', 480, 120)); await step(2000); const s = await S();
    return s.counts.enemyBullets >= 1 || s.counts;
  });
  await check('level 3 is a boss level (HP 60)', async () => {
    await play(); await ev(() => __game.debug.setLevel(3)); await stepFrames(10); const s = await S();
    return (s.boss && s.boss.maxHp === 60 && s.boss.hp > 0) || s.boss;
  });
  await check('boss defeated: +1000, level 4', async () => {
    await play(); await ev(() => __game.debug.setLevel(3)); await ev(() => __game.debug.setLives(50));
    await page.keyboard.down('Space');
    let s = await S(); const score0 = s.score;
    for (let i = 0; i < 1200 && s.boss; i++) {
      const dx = s.boss.x - s.player.x;
      if (dx < -8) { await page.keyboard.up('ArrowRight'); await page.keyboard.down('ArrowLeft'); }
      else if (dx > 8) { await page.keyboard.up('ArrowLeft'); await page.keyboard.down('ArrowRight'); }
      else { await page.keyboard.up('ArrowLeft'); await page.keyboard.up('ArrowRight'); }
      await step(100); s = await S();
      if (s.lives < 5) await ev(() => __game.debug.setLives(50));
    }
    for (const k of ['Space', 'ArrowLeft', 'ArrowRight']) await page.keyboard.up(k);
    await step(500); s = await S();
    return (!s.boss && s.score - score0 >= 1000 && s.level === 4) || { boss: s.boss, score: s.score - score0, level: s.level };
  });
  await check('game over at 0 lives, high score saved', async () => {
    await play(); await spawnAtPlayer('gem'); await stepFrames(4); await ev(() => __game.debug.setLives(1));
    await spawnAtPlayer('asteroid', { size: 'large', vx: 0, vy: 0 }); await step(1500); const s = await S();
    const hi = await ev(() => localStorage.getItem('nebula.hi'));
    return (s.screen === 'over' && s.hi >= 50 && Number(hi) >= 50) || { screen: s.screen, hi: s.hi, stored: hi };
  });
  await check('Enter restarts after game over', async () => {
    await page.keyboard.press('Enter'); await stepFrames(2); const s = await S();
    return (s.screen === 'playing' && s.score === 0 && s.lives === 3) || s;
  });
  await check('P pauses and resumes', async () => {
    await play(); await page.keyboard.press('p'); await stepFrames(1); const a = await S();
    await page.keyboard.down('ArrowLeft'); await step(500); await page.keyboard.up('ArrowLeft'); const b = await S();
    await page.keyboard.press('p'); await stepFrames(1); const c = await S();
    return (a.screen === 'paused' && b.player.x === a.player.x && c.screen === 'playing') || [a.screen, a.player.x, b.player.x, c.screen];
  });

  // Normal (real-time) mode: things spawn by themselves, screen is rich. Screenshots for a human look.
  await page.goto(url); await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(out, '1-title.png') });
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  await page.keyboard.down('Space'); await page.waitForTimeout(7000);
  await check('real-time play spawns asteroids by itself', async () => { const s = await S(); return (s.screen === 'playing' && s.counts.asteroids > 0) || s; });
  await page.screenshot({ path: path.join(out, '2-play.png') });
  await check('canvas is visually rich (many colours)', async () => ev(() => {
    const c = document.querySelector('canvas'); const g = c.getContext('2d');
    const d = g.getImageData(0, 0, c.width, c.height).data; const seen = new Set();
    for (let i = 0; i < d.length; i += 4 * 97) seen.add((d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | (d[i + 2] >> 3));
    return seen.size >= 60 || seen.size;
  }));
  await page.keyboard.up('Space');
  await page.evaluate(() => __game.debug.setLevel(3)); await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(out, '3-boss.png') });
  await check('no console or page errors', async () => errors.length === 0 || errors.slice(0, 5));

  const passed = results.filter(r => r.ok).length;
  fs.writeFileSync(path.join(out, 'grade.json'), JSON.stringify({ passed, total: results.length, results, errors }, null, 1));
  console.log(`\n${passed}/${results.length} passed`);
  await browser.close();
})();
