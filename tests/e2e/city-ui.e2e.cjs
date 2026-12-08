// Перевірка екрана міста в браузері (не входить у `node --test`; потрібен Playwright з Chromium, встановлений окремо).
// Запуск: node tests/e2e/city-ui.e2e.cjs [ширина висота] [папка для знімків]
// Перевіряє: карта на весь екран, перетягування з інерцією, щипок у межах, подвійний дотик, аркуші, вибір загону,
// наказ дотиком, розвідник не атакує, атака табору → бій → повернення в місто, збереження після перезавантаження.
const { chromium } = require('playwright');
const path = require('path');
const root = path.join(__dirname, '..', '..');
const vw = +(process.argv[2] || 844), vh = +(process.argv[3] || 390);
const out = process.argv[4] || null;
let fails = 0;
const log = (...a) => console.log(...a);
const check = (ok, what) => { console.log((ok ? '  ok  ' : '  FAIL ') + what); if (!ok) fails++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await p.addInitScript(() => { let s = 20261208; Math.random = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; });
  await p.goto('file://' + path.join(root, 'index.html')); await p.waitForTimeout(300);
  await p.tap('#btnCity'); await p.waitForTimeout(800);
  const S = () => p.evaluate(() => GJ.cityUi.sel());
  const cb = await p.evaluate(() => { const r = document.getElementById('cityCanvas').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
  check(cb[0] === 0 && cb[1] === 0 && cb[2] === vw && cb[3] === vh, 'полотно карти на весь екран ' + vw + '×' + vh);
  check(await p.evaluate(() => [...document.querySelectorAll('#scr-city > *')].filter(e => e.offsetParent && e.id !== 'cityCanvas' && getComputedStyle(e).opacity !== '0').map(e => e.className).join(',')) === 'city-hud', 'видно лише кнопку меню й смужку ресурсів');
  const scr = (r, c) => p.evaluate(([r, c]) => GJ.cityUi.screenOf(r, c), [r, c]);
  // touch helpers via CDP
  const cdp = await ctx.newCDPSession(p);
  const touch = async (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q[0], y: q[1], id: i })) });
  const tap = async (x, y) => { await touch('touchStart', [[x, y]]); await touch('touchEnd', []); };
  // 1. tap a plot -> plot sheet
  let [x, y] = await scr(15, 10);
  await tap(x, y); await p.waitForTimeout(400);
  check((await S()).sheet === 'plot', 'дотик по ділянці відкриває аркуш ділянки');
  // 2. drag pans and does not select/order
  await p.tap('#citySheetClose'); await p.waitForTimeout(100);
  const v0 = await p.evaluate(() => ({ ...GJ.cityUi.view }));
  await touch('touchStart', [[400, 200]]);
  for (let i = 1; i <= 8; i++) { await touch('touchMove', [[400 - i * 12, 200 - i * 5]]); await p.waitForTimeout(16); }
  await touch('touchEnd', []); await p.waitForTimeout(700);
  const v1 = await p.evaluate(() => ({ ...GJ.cityUi.view }));
  check(Math.abs(v1.x - v0.x) > 60 && (await S()).sheet === null && (await S()).plot === null, 'перетягування рухає карту й нічого не вибирає');
  // 3. pinch zoom
  const k0 = v1.k;
  await touch('touchStart', [[380, 200], [460, 200]]);
  for (let i = 1; i <= 6; i++) { await touch('touchMove', [[380 - i * 15, 200], [460 + i * 15, 200]]); await p.waitForTimeout(16); }
  await touch('touchEnd', []); await p.waitForTimeout(300);
  const k1 = await p.evaluate(() => GJ.cityUi.view.k);
  check(k1 > k0 && k1 <= await p.evaluate(() => GJ.cityUi.maxK()) + 1e-9, 'щипок наближає, не далі максимуму');
  // pinch way out: clamped at min
  await touch('touchStart', [[200, 200], [640, 200]]);
  for (let i = 1; i <= 6; i++) { await touch('touchMove', [[200 + i * 35, 200], [640 - i * 35, 200]]); await p.waitForTimeout(16); }
  await touch('touchEnd', []); await p.waitForTimeout(300);
  check(await p.evaluate(() => GJ.cityUi.view.k >= GJ.cityUi.minK()), 'щипок віддаляє, не далі мінімуму');
  // 4. double tap centres on hall
  await p.evaluate(() => GJ.cityUi.centreOn(5, 5, null, false));
  await tap(300, 150); await p.waitForTimeout(80); await tap(302, 151); await p.waitForTimeout(600);
  const hc = await scr(16, 12);
  check(Math.abs(hc[0] - vw / 2) < 3 && Math.abs(hc[1] - vh / 2) < 3, 'подвійний дотик ставить ратушу в центр');
  if (out) await p.screenshot({ path: path.join(out, `zoom-${vw}.png`) });
  // 5. set up barracks + units via state (as if built), reveal a camp
  const camp = await p.evaluate(() => {
    const s = GJ.cityUi.state();
    for (const k of Object.keys(s.stock)) s.stock[k] = 5000;
    GJ.city.townHall(s).level = 3;
    s.buildings.push({ id: 900, type: 'barracks', r: 15, c: 11, level: 1 });
    s.buildings.push({ id: 901, type: 'house', r: 15, c: 13, level: 3 });
    s.buildings.push({ id: 902, type: 'house', r: 17, c: 13, level: 3 });
    GJ.cityWorld.train(s, 'scout', Date.now()); GJ.cityWorld.train(s, 'squad', Date.now());
    const c = s.camps.filter(k => GJ.cityWorld.findPath(s, [16, 12], [k.r, k.c])).sort((a, b) => (Math.abs(a.c - a.r) + Math.abs(a.c + a.r - 23)) - (Math.abs(b.c - b.r) + Math.abs(b.c + b.r - 23)))[0];
    GJ.cityUi.save();
    return c;
  });
  // open Загони via menu, deploy scout
  await p.tap('#cityMenuBtn'); await p.tap('[data-go="units"]'); await p.waitForTimeout(200);
  if (out) await p.screenshot({ path: path.join(out, `units-${vw}.png`) });
  await p.tap('[data-unit="1"]'); await p.waitForTimeout(400);
  await p.tap('[data-act="deploy"]'); await p.waitForTimeout(400);
  check((await S()).unit === 1 && (await S()).sheet === 'unit', 'загін виведено й вибрано, відкрито аркуш загону');
  // tap on a fogged plot north -> scout moves
  await p.evaluate(() => GJ.cityUi.centreOn(12, 12, 2, false)); await p.waitForTimeout(100);
  [x, y] = await scr(10, 12);
  await tap(x, y); await p.waitForTimeout(500);
  const u1 = await p.evaluate(() => { const u = GJ.cityUi.state().units[0]; return { status: u.status, order: u.order, len: u.path && u.path.length }; });
  check(u1.status === 'moving' && u1.order.r === 10 && u1.order.c === 12, 'дотик із вибраним розвідником — наказ руху');
  // scout tries camp -> refused
  await p.evaluate(([r, c]) => { const s = GJ.cityUi.state(); GJ.cityWorld.reveal(s, r, c, 1); GJ.cityUi.centreOn(r, c, 2, false); }, [camp.r, camp.c]);
  await p.waitForTimeout(200);
  [x, y] = await scr(camp.r, camp.c);
  await tap(x, y); await p.waitForTimeout(500);
  check((await p.textContent('#cityToast')) === 'Розвідник не атакує', 'розвідник не атакує табір');
  if (out) await p.screenshot({ path: path.join(out, `scout-${vw}.png`) });
  // fast-forward: move clock 3 h -> scout reveals and returns
  await p.evaluate(() => { const real = Date.now.bind(Date); window.__off = 3 * 3600000; Date.now = () => real() + window.__off; });
  await p.evaluate(() => GJ.cityUi.tick()); await p.waitForTimeout(200);
  check(await p.evaluate(() => GJ.cityUi.state().units[0].status === 'home' && GJ.cityWorld.revealedCount(GJ.cityUi.state()) > 121), 'через 3 год розвідник відкрив туман і повернувся');
  // squad: open camp sheet by tapping camp (deselect first), then Атакувати
  await p.tap('#citySheetClose').catch(() => {}); await p.waitForTimeout(100);
  [x, y] = await scr(camp.r, camp.c);
  await tap(x, y); await p.waitForTimeout(500);
  check((await S()).sheet === 'camp', 'дотик по табору відкриває аркуш табору');
  if (out) await p.screenshot({ path: path.join(out, `camp-${vw}.png`) });
  await p.tap('[data-act="attack"]'); await p.waitForTimeout(300);
  check((await p.evaluate(() => GJ.cityUi.state().units[1].order.kind)) === 'attack', '«Атакувати» — загін іде на табір');
  if (out) await p.screenshot({ path: path.join(out, `attack-${vw}.png`) });
  // fast-forward to arrival -> battle starts automatically
  await p.evaluate(() => { window.__off += 3 * 3600000; GJ.cityUi.tick(); });
  await p.waitForTimeout(2200);
  check(await p.isVisible('#scr-battle'), 'прибуття до табору запускає бій');
  if (out) await p.screenshot({ path: path.join(out, `battle-${vw}.png`) });
  // force a win quickly: destroy enemy tower
  await p.evaluate(() => { const o = GJ.step; GJ.step = (s, dt) => { s.towers.filter(t => t.side === 1)[0].hp = 0; o(s, dt); }; });
  await p.waitForTimeout(1200);
  check(await p.isVisible('#result') && await p.evaluate(() => document.getElementById('resAgain').hidden), 'результат бою з міста без «Ще раз»');
  await p.tap('#resHome'); await p.waitForTimeout(800);
  check(await p.isVisible('#scr-city'), 'після бою — назад у місто');
  const after = await p.evaluate(() => { const s = GJ.cityUi.state(); return { camps: s.camps.length, battle: s.battle, squad: s.units[1].status, log: s.log.slice(-3).map(e => e.kind) }; });
  check(after.battle === null && after.squad === 'returning' && after.log.includes('won'), 'перемога записана, загін іде додому');
  if (out) await p.screenshot({ path: path.join(out, `after-${vw}.png`) });
  // reload: state persists
  await p.reload(); await p.waitForTimeout(300);
  await p.tap('#btnCity'); await p.waitForTimeout(600);
  check(await p.evaluate(() => GJ.cityUi.state().units.length === 2 && GJ.cityWorld.revealedCount(GJ.cityUi.state()) > 121), 'після перезавантаження загони й туман збережено');
  // normal menu battle still goes to main menu
  await p.tap('#cityMenuBtn'); await p.tap('[data-act="home"]'); await p.waitForTimeout(200);
  await p.tap('#btnBattle'); await p.waitForTimeout(400);
  check(!(await p.evaluate(() => document.getElementById('resAgain').hidden)), 'звичайний бій з меню — як раніше');
  for (let i = 0; i < 3; i++) await p.tap('#tutNext');
  await p.tap('#battleExit'); await p.waitForTimeout(300);
  check(await p.isVisible('#scr-main'), 'вихід зі звичайного бою — на головний екран');
  check(errs.length === 0, 'консоль без помилок' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(`\n${vw}×${vh}: ${fails ? fails + ' провалено' : 'усе пройдено'}`);
  process.exit(fails ? 1 : 0);
})();
