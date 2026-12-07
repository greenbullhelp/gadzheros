// Тести двигуна GADJEROS. Запуск: node tests/engine.test.mjs (Node 18+, без сторонніх пакетів).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function load() {
  const ctx = vm.createContext({ console, Math, Date });
  for (const f of ['js/data.js', 'js/engine.js', 'js/bot.js']) {
    vm.runInContext(readFileSync(join(root, f), 'utf8'), ctx, { filename: f });
  }
  return ctx.GJ;
}

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(load()); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + (e && e.stack || e)); }
}

// Вимкнути вежі, щоб вони не заважали виміряти урон юнітів.
function quietTowers(s) { s.towers.forEach(t => { t.timer = 1e9; }); }

function idx(s, side, key) {
  const i = s.sides[side].hand.indexOf(key);
  if (i >= 0) return i;
  // Підкласти потрібну картку в руку (для тестів).
  const q = s.sides[side].queue;
  s.sides[side].queue = q.filter(k => k !== key).concat([s.sides[side].hand[0]]);
  s.sides[side].hand[0] = key;
  return 0;
}

console.log('GADJEROS: тести двигуна');

test('колоди по 8 карток, у Цезаря 4 мани й 1400 здоров\'я', G => {
  assert.equal(G.DECKS.player.length, 8);
  assert.equal(G.DECKS.bot.length, 8);
  assert.equal(new Set(G.DECKS.player).size, 8);
  assert.equal(G.DECKS.player.filter(k => G.CARDS[k].commander).length, 1);
  assert.equal(G.CARDS.caesar.cost, 4);
  assert.equal(G.CARDS.caesar.hp, 1400);
  assert.equal(G.CARDS.caesar.shield, 30);
});

test('вождь на 5 % слабший за Цезаря', G => {
  assert.equal(G.CARDS.chief.hp, Math.round(G.CARDS.caesar.hp * 0.95));
  assert.equal(G.CARDS.chief.atk, Math.round(G.CARDS.caesar.atk * 0.95));
});

test('старт: мана 5, рука 4, по дві вежі по 2000', G => {
  const s = G.createGame({ seed: 1, bot: false });
  assert.equal(s.sides[0].mana, 5);
  assert.equal(s.sides[0].hand.length, 4);
  assert.equal(s.sides[0].queue.length, 4);
  assert.equal(s.towers.length, 4);
  assert.ok(s.towers.every(t => t.hp === 2000));
});

test('мана +1 кожні 2 с і не більше 10', G => {
  const s = G.createGame({ seed: 1, bot: false });
  G.step(s, 4);
  assert.ok(Math.abs(s.sides[0].mana - 7) < 1e-6, s.sides[0].mana);
  G.step(s, 30);
  assert.equal(s.sides[0].mana, 10);
});

test('в останню хвилину мана йде вдвічі швидше', G => {
  const s = G.createGame({ seed: 1, bot: false });
  G.step(s, 120);
  s.sides[0].mana = 0;
  G.step(s, 2);
  assert.ok(Math.abs(s.sides[0].mana - 2) < 1e-6, s.sides[0].mana);
});

test('картка списує ману, йде в кінець колоди, рука знову 4', G => {
  const s = G.createGame({ seed: 3, bot: false });
  const i = idx(s, 0, 'legion');
  assert.ok(G.play(s, 0, i, 0, 4));
  assert.equal(s.sides[0].mana, 2);
  assert.equal(s.sides[0].hand.length, 4);
  assert.equal(s.sides[0].queue[s.sides[0].queue.length - 1], 'legion');
  assert.equal(s.units.length, 1);
});

test('без мани або на чужій половині зіграти не можна', G => {
  const s = G.createGame({ seed: 3, bot: false });
  assert.equal(G.play(s, 0, idx(s, 0, 'ballista'), 0, 4), true);
  assert.equal(G.play(s, 0, idx(s, 0, 'ram'), 0, 4), false);
  s.sides[0].mana = 10;
  assert.equal(G.play(s, 0, idx(s, 0, 'scout'), 0, 14), false);
});

test('юніт іде вперед зі своєю швидкістю', G => {
  const s = G.createGame({ seed: 3, bot: false });
  G.play(s, 0, idx(s, 0, 'cavalry'), 1, 3);
  G.step(s, 2);
  assert.ok(Math.abs(s.units[0].x - (3 + 1.6 * 2)) < 0.05, s.units[0].x);
});

test('Цезар не отримує урону перші 30 с, потім отримує', G => {
  const s = G.createGame({ seed: 5, bot: false });
  G.play(s, 0, idx(s, 0, 'caesar'), 0, 5);
  const c = s.units[0];
  G.damageTo(s, c, 500);
  assert.equal(c.hp, 1400);
  s.time = 30.01;
  G.damageTo(s, c, 500);
  assert.equal(c.hp, 900);
});

test('Цезар, що стоїть під вежею, цілий до 30 с', G => {
  const s = G.createGame({ seed: 5, bot: false });
  G.play(s, 0, idx(s, 0, 'caesar'), 0, 7.5);
  G.step(s, 25);
  const c = s.units.find(u => u.key === 'caesar');
  assert.ok(c, 'Цезар має бути живий');
  assert.equal(c.hp, 1400);
  assert.ok(G.tower(s, 1, 0).hp < 2000, 'Цезар має бити вежу');
});

test('Цезар посилює союзників поруч на 15 %', G => {
  const s = G.createGame({ seed: 5, bot: false });
  quietTowers(s);
  s.sides[0].mana = 10;
  G.play(s, 0, idx(s, 0, 'caesar'), 0, 6);
  G.play(s, 0, idx(s, 0, 'legion'), 0, 7);
  const dummy = { id: 99, key: 'legion', side: 1, lane: 0, x: 7.9, hp: 10000, maxHp: 10000, timer: 99, offset: 0 };
  s.units.push(dummy);
  s.units[0].timer = 99;       // Цезар не б'є
  s.units[1].timer = 0;
  G.step(s, 0.05);
  assert.ok(Math.abs(dummy.hp - (10000 - 60 * 1.15)) < 1e-6, dummy.hp);
});

test('списоносець б\'є вершника вдвічі сильніше', G => {
  const s = G.createGame({ seed: 5, bot: false });
  quietTowers(s);
  G.play(s, 0, idx(s, 0, 'spear'), 1, 7);
  s.units.push({ id: 98, key: 'cavalry', side: 1, lane: 1, x: 7.5, hp: 5000, maxHp: 5000, timer: 99, offset: 0 });
  s.units[0].timer = 0;
  G.step(s, 0.05);
  assert.equal(s.units[1].hp, 5000 - 90);
});

test('таран не б\'ється з юнітами, лише з вежею', G => {
  const s = G.createGame({ seed: 5, bot: false });
  quietTowers(s);
  G.play(s, 0, idx(s, 0, 'ram'), 0, 7);
  s.units.push({ id: 97, key: 'legion', side: 1, lane: 0, x: 7.5, hp: 600, maxHp: 600, timer: 99, offset: 0 });
  G.step(s, 3);
  assert.equal(s.units.find(u => u.id === 97).hp, 600);
});

test('зруйнована ворожа вежа — перемога', G => {
  const s = G.createGame({ seed: 7, bot: false });
  G.tower(s, 1, 1).hp = 50;
  G.play(s, 0, idx(s, 0, 'archer'), 1, 7.5);
  G.step(s, 20);
  assert.equal(s.over, true);
  assert.equal(s.winner, 0);
  assert.match(s.reason, /нижню вежу/);
});

test('загибель Цезаря — поразка', G => {
  const s = G.createGame({ seed: 7, bot: false });
  G.play(s, 0, idx(s, 0, 'caesar'), 0, 5);
  s.time = 31;
  s.units[0].hp = 1;
  G.damageTo(s, s.units[0], 10);
  G.step(s, 0.05);
  assert.equal(s.over, true);
  assert.equal(s.winner, 1);
  assert.equal(s.reason, 'Цезар загинув');
});

test('загибель вождя — перемога', G => {
  const s = G.createGame({ seed: 7, bot: false });
  s.sides[1].hand[0] = 'chief';
  assert.ok(G.play(s, 1, 0, 1, 14));
  s.time = 31;
  G.damageTo(s, s.units[0], 5000);
  G.step(s, 0.05);
  assert.equal(s.winner, 0);
});

test('час вийшов: перемагає той, у кого цілі вежі; рівно — нічия', G => {
  const a = G.createGame({ seed: 9, bot: false });
  G.tower(a, 1, 0).hp = 1500;
  G.step(a, 181);
  assert.equal(a.over, true); assert.equal(a.winner, 0);
  const b = G.createGame({ seed: 9, bot: false });
  G.step(b, 181);
  assert.equal(b.winner, -1);
});

test('бот за 30 с розіграв щонайменше 3 картки', G => {
  const s = G.createGame({ seed: 11 });
  G.step(s, 30);
  assert.ok(s.sides[1].played >= 3, 'зіграно ' + s.sides[1].played);
});

test('бот відповідає на загрозу на своїй половині', G => {
  const s = G.createGame({ seed: 12 });
  s.units.push({ id: 90, key: 'legion', side: 0, lane: 1, x: 11, hp: 600, maxHp: 600, timer: 0, offset: 0 });
  s.sides[1].mana = 5;
  G.botThink(s, 1);
  assert.equal(s.sides[1].played, 1);
  assert.equal(s.units[s.units.length - 1].lane, 1);
});

test('навчальний бій: бот набирає ману повільніше', G => {
  const s = G.createGame({ seed: 1, bot: false, tutorial: true });
  G.step(s, 4);
  assert.ok(s.sides[1].mana < s.sides[0].mana);
});

test('бот проти бота: 40 повних боїв без помилок, кожен закінчується', G => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = G.createGame({ seed });
    let t = 0;
    while (!s.over && t < 200) {
      G.botThink(s, 0);
      G.step(s, 1);
      t++;
    }
    assert.equal(s.over, true, 'бій ' + seed + ' не закінчився');
    assert.ok(s.reason.length > 0);
    assert.ok(s.time <= 180.1);
  }
});

// ── Мости й вода ──
const BRIDGE_Y = [0.14, 0.78];
function waterViolation(G, s) {
  const F = G.FIELD;
  for (const u of s.units) {
    const p = G.unitPoint(u);
    if (p.fx >= F.water[0] && p.fx <= F.water[1] && Math.abs(p.fy - BRIDGE_Y[u.lane]) > F.bridgeHalf) {
      return `${u.key} (доріжка ${u.lane}) у воді: fx=${p.fx.toFixed(3)} fy=${p.fy.toFixed(3)}`;
    }
  }
  return null;
}
function bridgeGapViolation(G, s) {
  const F = G.FIELD;
  const on = s.units.map(u => ({ u, fx: G.lanePoint(u.lane, u.x).fx }))
    .filter(o => o.fx >= F.bridge[0] && o.fx <= F.bridge[1]);
  for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) {
    if (on[i].u.lane === on[j].u.lane && Math.abs(on[i].fx - on[j].fx) < F.bridgeGap - 1e-9) {
      return `${on[i].u.key} і ${on[j].u.key} ближче за ${F.bridgeGap}: ${Math.abs(on[i].fx - on[j].fx).toFixed(4)}`;
    }
  }
  return null;
}
function crossLane(G, lane, side) {
  const s = G.createGame({ seed: 21, bot: false });
  quietTowers(s);
  s.sides[side].mana = 10;
  const key = 'cavalry';
  if (side === 0) s.sides[0].hand[0] = key; else s.sides[1].hand[0] = key;
  assert.ok(G.play(s, side, 0, lane, side === 0 ? 7 : 11));
  const u = s.units[0];
  const F = G.FIELD;
  let sawLeft = false, sawRight = false, inWaterBand = 0;
  for (let t = 0; t < 400; t++) {
    const p = G.unitPoint(u);
    if (p.fx < F.water[0]) sawLeft = true;
    if (p.fx > F.water[1]) sawRight = true;
    if (p.fx >= F.water[0] && p.fx <= F.water[1]) {
      inWaterBand++;
      assert.ok(Math.abs(p.fy - BRIDGE_Y[lane]) <= F.bridgeHalf, `над водою поза мостом: fy=${p.fy}`);
    }
    G.step(s, 0.05);
  }
  assert.ok(sawLeft && sawRight, 'юніт мав перейти річку');
  assert.ok(inWaterBand > 0, 'юніт мав пройти смугою річки');
}

test('маршрути: вежі й мости в заданих точках', G => {
  const near = (p, x, y) => Math.abs(p.fx - x) < 1e-9 && Math.abs(p.fy - y) < 1e-9;
  assert.ok(near(G.lanePoint(0, 1.5), 0.09, 0.12));
  assert.ok(near(G.lanePoint(0, 9), 0.50, 0.14));
  assert.ok(near(G.lanePoint(0, 16.5), 0.92, 0.10));
  assert.ok(near(G.lanePoint(1, 1.5), 0.05, 0.68));
  assert.ok(near(G.lanePoint(1, 9), 0.50, 0.78));
  assert.ok(near(G.lanePoint(1, 16.5), 0.94, 0.68));
  assert.ok(Math.abs(G.laneX(1, G.lanePoint(1, 5.3).fx) - 5.3) < 1e-9);
});

test('верхня доріжка: річку перетинає тільки верхній міст (в обидва боки)', G => {
  crossLane(G, 0, 0);
  crossLane(G, 0, 1);
});

test('нижня доріжка: річку перетинає тільки нижній міст (в обидва боки)', G => {
  crossLane(G, 1, 0);
  crossLane(G, 1, 1);
});

test('на мості два юніти не стоять в одній точці (відстань ≥ 0,04)', G => {
  const s = G.createGame({ seed: 22, bot: false });
  quietTowers(s);
  // Перший повільний таран, за ним три швидкі вершники з тієї самої точки.
  s.units.push({ id: 101, key: 'ram', side: 0, lane: 0, x: 7.6, hp: 1000, maxHp: 1000, timer: 0, offset: 0 });
  for (let k = 0; k < 3; k++) {
    s.units.push({ id: 102 + k, key: 'cavalry', side: 0, lane: 0, x: 7.0, hp: 500, maxHp: 500, timer: 0, offset: 0 });
  }
  let maxOnBridge = 0;
  for (let t = 0; t < 300; t++) {
    G.step(s, 0.05);
    const bad = bridgeGapViolation(G, s);
    assert.equal(bad, null, bad);
    maxOnBridge = Math.max(maxOnBridge, s.units.filter(u => G.onBridge(u.lane, u.x)).length);
    const ram = s.units.find(u => u.id === 101);
    if (G.onBridge(ram.lane, ram.x)) {
      assert.ok(s.units.every(u => u === ram || u.x < ram.x), 'вершники не обганяють таран на мості');
    }
  }
  assert.ok(maxOnBridge >= 2, 'на мості мали одночасно бути кілька юнітів, було ' + maxOnBridge);
});

test('юніт чекає на вході, якщо міст зайнятий', G => {
  const s = G.createGame({ seed: 23, bot: false });
  quietTowers(s);
  s.units.push({ id: 201, key: 'ram', side: 0, lane: 1, x: 8.6, hp: 1000, maxHp: 1000, timer: 0, offset: 0 });
  s.units.push({ id: 202, key: 'cavalry', side: 0, lane: 1, x: 7.0, hp: 500, maxHp: 500, timer: 0, offset: 0 });
  G.step(s, 1.5);
  const ram = s.units[0], cav = s.units[1];
  const gap = G.lanePoint(1, ram.x).fx - G.lanePoint(1, cav.x).fx;
  assert.ok(gap >= G.FIELD.bridgeGap - 1e-9 && gap < G.FIELD.bridgeGap + 0.01, 'вершник стоїть за тараном: ' + gap);
});

test('40 боїв бот проти бота: ніхто не йде крізь воду і не злипається на мості', G => {
  for (let seed = 100; seed < 140; seed++) {
    const s = G.createGame({ seed });
    let t = 0;
    while (!s.over && t < 4000) {
      if (t % 20 === 0) G.botThink(s, 0);
      G.step(s, 0.05);
      const w = waterViolation(G, s);
      assert.equal(w, null, 'бій ' + seed + ': ' + w);
      const g = bridgeGapViolation(G, s);
      assert.equal(g, null, 'бій ' + seed + ': ' + g);
      t++;
    }
    assert.equal(s.over, true, 'бій ' + seed + ' не закінчився');
  }
});

console.log(`\n${passed} пройдено, ${failed} провалено`);
if (failed) process.exit(1);
