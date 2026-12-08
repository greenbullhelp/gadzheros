// Тести світу міста GADJEROS (етап 2): туман, загони, шляхи, табори, бій із міста, міграція.
// Запуск: node tests/city-world.test.mjs (Node 18+, без сторонніх пакетів).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['js/data.js', 'js/engine.js', 'js/bot.js', 'js/city-config.js', 'js/planet-map.js', 'js/city-map.js', 'js/city.js', 'js/city-world.js', 'js/city-battle.js'];
function load() {
  const ctx = vm.createContext({ console, Math, Date });
  for (const f of FILES) vm.runInContext(readFileSync(join(root, f), 'utf8'), ctx, { filename: f });
  return ctx.GJ;
}
const plain = x => JSON.parse(JSON.stringify(x));
const H = 3600000, MIN = 60000;

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + (e && e.stack || e)); }
}
const HALL = [85, 18], HR = 85, HC = 18;   // ратуша нової карти (C.MAP.townHall)
console.log('GADJEROS: тести світу міста');

// Місто з казармою, запасом і населенням (казарма вручну — без перевірок будівництва).
function setup(seed = 7) {
  const G = load(), W = G.cityWorld;
  const s = G.city.create(seed, 0);
  s.buildings.push({ id: 900, type: 'barracks', r: 84, c: 17, level: 1 });
  s.buildings.push({ id: 901, type: 'house', r: 84, c: 19, level: 5 });
  G.city.townHall(s).level = 5;
  s.buildings.find(b => b.type === 'house').level = 5;
  for (const k of Object.keys(s.stock)) s.stock[k] = 10000;
  return { G, W, s };
}
// Знайти відкриту прохідну клітинку на відстані d від ратуші (поза містом), до якої є шлях.
function target(G, W, s, minD = 6) {
  for (let r = HR - minD - 4; r < HR; r++) for (let c = HC - 6; c < HC + 12; c++) {
    if (Math.max(Math.abs(r - HR), Math.abs(c - HC)) < minD) continue;
    if (W.walkable(s, r, c) && !W.campAt(s, r, c) && W.findPath(s, HALL, [r, c])) return [r, c];
  }
}

// ── Шляхи (M1, M4) ──
test('A*: шлях не перетинає гори, воду, рамку, будівлі й стіни (ліс прохідний)', () => {
  const { G, W, s } = setup();
  for (let seed = 1; seed <= 20; seed++) {
    const S = G.city.create(seed, 0);
    for (let k = 0; k < 6; k++) {
      const to = [1 + (seed * 7 + k * 5) % 94, 1 + (seed * 3 + k * 11) % 94];
      const p = W.findPath(S, HALL, to);
      if (!p) continue;
      p.slice(1).forEach(([r, c]) => {
        const t = S.map.cells[r][c].t, def = G.CITY.TILES[t];
        assert.ok(!G.city.isFrame(r, c), 'рамка');
        assert.ok(def.passable || def.buildable, t + ' на ' + r + ',' + c);
        const b = G.city.at(S, r, c);
        assert.ok(!b || b.type === 'town_hall', 'будівля на шляху');
      });
      for (let i = 1; i < p.length; i++) assert.equal(Math.abs(p[i][0] - p[i - 1][0]) + Math.abs(p[i][1] - p[i - 1][1]), 1);
    }
  }
  // з міста — лише через прохід у стіні
  const out = W.findPath(s, HALL, [HR - 6, HC]);
  assert.ok(out.some(([r, c]) => r === HR - 3 && c === HC));
});

test('A*: болото коштує вдвічі, загін його обходить, якщо обхід не довший', () => {
  const { G, W, s } = setup();
  for (let r = 1; r < 23; r++) for (let c = 1; c < 23; c++) if (!G.city.isFrame(r, c)) s.map.cells[r][c].t = 'grass';
  s.buildings = s.buildings.filter(b => b.type !== 'wall_segment');
  s.map.cells[10][5].t = 'marsh';
  // одна клітинка болота: прямо 4 кроки = вартість 5, обхід = 6 → іде прямо
  assert.equal(W.findPath(s, [10, 3], [10, 7]).length, 5);
  // три клітинки болота: прямо вартість 7, обхід 6 → обходить
  s.map.cells[10][4].t = s.map.cells[10][6].t = 'marsh';
  const p = W.findPath(s, [10, 3], [10, 7]);
  assert.equal(p.length, 7);
  assert.ok(!p.some(([r, c]) => r === 10 && c >= 4 && c <= 6));
  s.map.cells[10][4].t = s.map.cells[10][6].t = 'grass';
  // коли обходу немає (гори) — іде болотом і час удвічі довший на цьому кроці
  for (let r = 1; r < 60; r++) if (r !== 10) s.map.cells[r][5].t = 'mountain';
  const u = W.train(s, 'scout', 0).unit; W.deploy(s, u.id, 0);
  u.r = 10; u.c = 3;
  W.order(s, u.id, [10, 7], 0);
  assert.deepEqual(plain(u.times), [0, 20000, 60000, 80000, 100000]);
});

test('A*: на клітинку будівлі чи стіни наказ не йде', () => {
  const { W, s } = setup();
  const u = W.train(s, 'squad', 0).unit;
  assert.equal(W.order(s, u.id, [HR - 3, HC - 1], 0).reason, 'Туди не пройти');   // стіна
  assert.equal(W.order(s, u.id, [HR - 1, HC - 1], 0).reason, 'Туди не пройти');   // казарма
});

// ── Загони ──
test('навчання: потрібна казарма, розвідник займає 1 мешканця, загін — 2', () => {
  const G = load(), W = G.cityWorld, s = G.city.create(7, 0);
  assert.equal(W.canTrain(s, 'scout').reason, 'Потрібна казарма');
  const x = setup();
  const before = x.G.city.population(x.s).used;
  x.W.train(x.s, 'scout', 0); x.W.train(x.s, 'squad', 0);
  assert.equal(x.G.city.population(x.s).used, before + 3);
  assert.equal(x.s.units[0].status, 'home');
});

test('рух: позиція в момент t; прибуття, повернення додому, крок 20 с у розвідника й 30 с у загону', () => {
  const { G, W, s } = setup();
  const sc = W.train(s, 'scout', 0).unit, sq = W.train(s, 'squad', 0).unit;
  const to = target(G, W, s);
  W.order(s, sc.id, to, 0); W.order(s, sq.id, to, 0);
  const n = sc.path.length - 1;
  assert.equal(sc.times[n], n * 20000 * 1 + sc.path.slice(1).filter(([r, c]) => s.map.cells[r][c].t === 'marsh').length * 20000);
  assert.equal(sq.times[1], 30000 * W.stepCost(s, sq.path[1][0], sq.path[1][1]));
  W.advance(s, 20000 * 2);
  assert.equal(sc.idx, 2); assert.deepEqual([sc.r, sc.c], plain(sc.path[2]));
  assert.equal(sc.status, 'moving');
  const mid = W.position(sc, 20000 * 2 + 10000);
  assert.ok(Math.abs(mid.r - (sc.path[2][0] + sc.path[3][0]) / 2) < 1e-9);
  W.advance(s, sc.times[n]);
  assert.equal(sc.status, 'returning');
  assert.ok(s.log.some(e => e.kind === 'arrived' && e.unit === sc.id));
  W.advance(s, 10 * H);
  assert.equal(sc.status, 'home');
  assert.ok(s.log.some(e => e.kind === 'returned' && e.unit === sc.id));
});

test('рух через 8 годин: розвідник дійшов, відкрив туман і повернувся, поки гра була закрита (через збереження)', () => {
  const { G, W, s } = setup();
  const sc = W.train(s, 'scout', 0).unit;
  const to = target(G, W, s, 9);
  const fog0 = W.revealedCount(s);
  W.order(s, sc.id, to, 0);
  const raw = G.city.serialize(s);
  const back = G.city.restore(raw, 7, 8 * H);
  assert.equal(back.fresh, false);
  W.advance(back.state, 8 * H);
  const u = W.unit(back.state, sc.id);
  assert.equal(u.status, 'home');
  assert.ok(W.revealedCount(back.state) > fog0);
  assert.ok(W.isRevealed(back.state, to[0], to[1]));
});

test('розвідник відкриває радіус 2 на кожному кроці; відкрите лишається відкритим після перезавантаження', () => {
  const { G, W, s } = setup();
  const sc = W.train(s, 'scout', 0).unit;
  const to = target(G, W, s, 9);
  W.order(s, sc.id, to, 0);
  const path = plain(sc.path);
  W.advance(s, sc.times[path.length - 1]);
  for (const [r, c] of path) for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
    if (G.city.inBounds(r + dr, c + dc)) assert.ok(W.isRevealed(s, r + dr, c + dc), `${r + dr},${c + dc}`);
  }
  // радіус рівно 2: клітинка на відстані 3 від кінця шляху, якої не торкався шлях, лишилась у тумані
  const far = [to[0] - 3, to[1]];
  const touched = path.some(([r, c]) => Math.max(Math.abs(r - far[0]), Math.abs(c - far[1])) <= 2) ||
    Math.max(Math.abs(far[0] - HR), Math.abs(far[1] - HC)) <= 5;
  if (!touched) assert.ok(!W.isRevealed(s, far[0], far[1]));
  const again = G.city.restore(G.city.serialize(s), 1, sc.times[path.length - 1]).state;
  assert.equal(again.fog, s.fog);
  // загін (не розвідник) туман не відкриває
  const n0 = W.revealedCount(s), sq = W.train(s, 'squad', 0).unit;
  W.order(s, sq.id, to, 0); W.advance(s, 3 * H);
  assert.equal(W.revealedCount(s), n0);
});

test('туман: нове місто бачить околиці (радіус 13) і найближчу дорогу на схід до мосту', () => {
  const G = load(), W = G.cityWorld, C = G.CITY;
  for (const seed of [7, 11, 123, 2026, 99999]) {
    const s = G.city.create(seed, 0), cells = s.map.cells, R = C.FOG.startView;
    assert.ok(W.isRevealed(s, HR - R, HC - R) && W.isRevealed(s, HR - R, HC + R), 'околиці відкрито ' + seed);
    assert.ok(!W.isRevealed(s, HR - R - 1, HC - R), 'далі околиць туман ' + seed);
    assert.ok(!W.isRevealed(s, 30, 8), 'північ під туманом ' + seed);
    // на старті видно ліс по краю і хоча б один міст через річку
    let forest = false, bridge = false;
    for (let r = 0; r < 96; r++) for (let c = 0; c < 96; c++) if (W.isRevealed(s, r, c)) {
      if (C.TILES[cells[r][c].t].forest) forest = true;
      if (C.TILES[cells[r][c].t].bridge) bridge = true;
    }
    assert.ok(forest && bridge, 'видно ліс і міст ' + seed);
    // повторний виклик нічого не відкриває
    assert.equal(W.revealStart(s), 0);
  }
  const s = G.city.create(7, 0);
  assert.equal(G.city.canBuild(s, 'house', 30, 8).reason, 'Ділянку ще не розвідано');
  // старе збереження v3 з маленьким туманом після відкриття бачить околиці
  const small = G.city.create(7, 0);
  small.fog = new Array(96 * 96 + 1).join('0');
  W.reveal(small, HR, HC, 5);
  const back = G.city.restore(G.city.serialize(small), 1, 0).state;
  assert.ok(W.isRevealed(back, HR - 13, HC + 13) && W.revealedCount(back) === W.revealedCount(s));
});

test('накази: розвідник не атакує; новий наказ замінює старий; «Стоп» тримає позицію; «Додому»', () => {
  const { G, W, s } = setup();
  const sc = W.train(s, 'scout', 0).unit;
  const camp = s.camps[0];
  W.reveal(s, camp.r, camp.c, 0);
  assert.equal(W.order(s, sc.id, [camp.r, camp.c], 0).reason, 'Розвідник не атакує');
  assert.equal(sc.status, 'home');
  const a = target(G, W, s, 6), b = target(G, W, s, 9);
  W.order(s, sc.id, a, 0);
  W.order(s, sc.id, b, 40000);
  assert.deepEqual(plain(sc.order), { kind: 'move', r: b[0], c: b[1] });
  assert.deepEqual(plain(sc.path[sc.path.length - 1]), b);
  W.advance(s, 40000 + 20000);
  const at = [sc.r, sc.c];
  W.stop(s, sc.id, 40000 + 20000);
  W.advance(s, 5 * H);
  assert.deepEqual([sc.r, sc.c], at);
  assert.equal(sc.status, 'idle');
  assert.ok(s.log.some(e => e.kind === 'stopped'));
  W.home(s, sc.id, 5 * H);
  assert.equal(sc.status, 'returning');
  W.advance(s, 9 * H);
  assert.equal(sc.status, 'home');
});

test('перешкода: будівля на шляху після наказу — загін зупиняється й пише в журнал', () => {
  const { G, W, s } = setup();
  const sq = W.train(s, 'squad', 0).unit;
  const to = target(G, W, s, 9);
  W.order(s, sq.id, to, 0);
  const k = 4, block = plain(sq.path[k]), before = plain(sq.path[k - 1]);
  s.buildings.push({ id: 999, type: 'farm', r: block[0], c: block[1], level: 1 });
  W.advance(s, 2 * H);
  assert.equal(sq.status, 'idle');
  assert.deepEqual([sq.r, sq.c], before);
  const e = s.log.find(x => x.kind === 'blocked');
  assert.ok(e && e.unit === sq.id);
});

// ── Табори (D8) ──
test('табори: 2 на старті, ще один кожні 6 год, не більше 6', () => {
  const G = load(), W = G.cityWorld, s = G.city.create(7, 0);
  assert.equal(s.camps.length, 2);
  assert.equal(W.tickCamps(s, 6 * H - 1).length, 0);
  assert.equal(W.tickCamps(s, 6 * H).length, 1);
  assert.equal(s.camps.length, 3);
  W.tickCamps(s, 100 * H);
  assert.equal(s.camps.length, 6);
  assert.equal(s.nextCampAt, 102 * H);
});

test('табори: однакові за seed, рівень 1–3 за відстанню, мітка часу', () => {
  const G = load(), a = G.city.create(11, 0), b = G.city.create(11, 0);
  G.cityWorld.tickCamps(a, 30 * H); G.cityWorld.tickCamps(b, 30 * H);
  assert.equal(JSON.stringify(a.camps), JSON.stringify(b.camps));
  a.camps.forEach(k => {
    assert.ok(k.level >= 1 && k.level <= 3);
    assert.equal(k.level, G.cityWorld.campLevel(k.r, k.c));
    assert.equal(k.at % (6 * H), 0);
  });
});

test('табори: перемога прибирає табір і дає здобич, поразка лишає; новий з\'являється за таймером', () => {
  const { G, W, s } = setup();
  W.tickCamps(s, 100 * H);
  assert.equal(s.camps.length, 6);
  const camp = s.camps[0], gold = s.stock.gold;
  W.resolveBattle(s, null, camp.id, false, 100 * H);
  assert.equal(s.camps.length, 6);
  const res = W.resolveBattle(s, null, camp.id, true, 100 * H);
  assert.deepEqual(plain(res.loot), plain(G.CITY.CAMPS.levels[camp.level].loot));
  assert.equal(s.stock.gold, gold + res.loot.gold);
  assert.equal(s.camps.length, 5);
  assert.equal(W.tickCamps(s, 101 * H).length, 0);
  assert.equal(W.tickCamps(s, 102 * H).length, 1);   // наступна межа таймера
  assert.equal(s.camps.length, 6);
});

test('набіги вимкнено (D9): scheduleRaid нічого не планує', () => {
  const G = load(), s = G.city.create(7, 0);
  assert.equal(G.CITY.RAID.raidsEnabled, false);
  assert.equal(G.city.scheduleRaid(s, 0, [0, HC]).ok, false);
  assert.equal(s.raids.length, 0);
  assert.equal(G.city.processRaids(s, 10 * H).length, 0);
});

// ── Атака й бій (S3, D11) ──
function attackSetup() {
  const x = setup();
  const { G, W, s } = x;
  const camp = s.camps.find(k => W.findPath(s, HALL, [k.r, k.c]));
  W.reveal(s, camp.r, camp.c, 1);
  const sq = W.train(s, 'squad', 0).unit;
  assert.ok(W.order(s, sq.id, [camp.r, camp.c], 0).ok);
  const ev = W.advance(s, 10 * H).filter(e => e.type === 'battle');
  return { ...x, camp, sq, ev };
}

test('атака: прибуття до табору дає подію бою з колодою табору', () => {
  const { G, s, camp, sq, ev } = attackSetup();
  assert.deepEqual(plain(ev), [{ type: 'battle', unit: sq.id, camp: camp.id }]);
  assert.equal(sq.status, 'attacking');
  assert.ok(s.log.some(e => e.kind === 'attack'));
  const opt = G.cityBattle.begin(s, sq.id, camp.id, 10 * H);
  assert.deepEqual(plain(opt.botDeck), plain(G.CITY.CAMPS.levels[camp.level].deck));
  assert.equal(s.battle.phase, 'battle');
  const b = G.cityBattle.start(opt);
  assert.equal(b.sides[1].hand.length + b.sides[1].queue.length, opt.botDeck.length);
});

test('атака: перемога — табір знищено, загін іде додому; стан повертає в місто', () => {
  const { G, W, s, camp, sq } = attackSetup();
  G.cityBattle.begin(s, sq.id, camp.id, 10 * H);
  const res = G.cityBattle.finish(s, 0, 10 * H);
  assert.equal(res.won, true);
  assert.ok(!s.camps.some(k => k.id === camp.id));
  assert.equal(s.battle.phase, 'result');
  assert.equal(G.cityBattle.leave(s, 10 * H), 'scr-city');
  assert.equal(s.battle, null);
  assert.equal(sq.status, 'returning');
  W.advance(s, 20 * H);
  assert.equal(sq.status, 'home');
  assert.ok(s.log.some(e => e.kind === 'won'));
});

test('атака: поразка лишає табір; вихід із бою до кінця — теж поразка', () => {
  const { G, s, camp, sq } = attackSetup();
  G.cityBattle.begin(s, sq.id, camp.id, 10 * H);
  G.cityBattle.finish(s, 1, 10 * H);
  assert.ok(s.camps.some(k => k.id === camp.id));
  G.cityBattle.leave(s, 10 * H);
  // ще раз — і гравець виходить посеред бою
  G.cityBattle.begin(s, sq.id, camp.id, 11 * H);
  assert.equal(G.cityBattle.leave(s, 11 * H), 'scr-city');
  assert.ok(s.camps.some(k => k.id === camp.id));
  assert.equal(s.log.filter(e => e.kind === 'lost').length, 2);
  assert.equal(sq.status, 'returning');
});

test('атака: якщо загін дійшов, поки гра закрита, бій чекає на відкриття гри', () => {
  const { G, W, s, sq } = attackSetup();
  const raw = G.city.serialize(s);
  const back = G.city.restore(raw, 7, 12 * H).state;
  const ev = W.advance(back, 12 * H);
  assert.deepEqual(plain(ev.map(e => e.unit)), [sq.id]);
});

// ── Збереження й міграція (St1, D12) ──
test('міграція етапу 1: резервна копія v1, запас і рівні карток збережено, будівлі повернули вартість', () => {
  const G = load();
  const v1 = { version: 1, seed: 5, stock: { food: 300, crafts: 50, gold: 900, coal: 10 }, cardLevels: { legion: 3 },
    buildings: [{ id: 1, type: 'town_hall', r: 8, c: 6, level: 2 }, { id: 2, type: 'farm', r: 3, c: 3, level: 2, store: 5, lastAt: 0 },
      { id: 3, type: 'wall_segment', r: 6, c: 4, level: 2, hp: 100 }], raids: [], raidLog: [] };
  const raw = JSON.stringify(v1);
  const res = G.city.restore(raw, 1, 1000);
  assert.equal(res.backup.key, 'gadzheros_city_backup_v1');
  assert.equal(res.backup.value, raw);
  const st = res.state;
  assert.equal(st.version, 3);
  assert.equal(st.map.cells.length, 96);
  assert.equal(G.city.townHall(st).level, 2);
  assert.equal(st.cardLevels.legion, 3);
  // ферма рівнів 1 і 2: (30 + 48) золота, (5 + 8) ремесел
  assert.equal(st.stock.gold, 900 + 78);
  assert.equal(st.stock.crafts, 100 + 13);
  assert.ok(G.city.walls(st).every(w => w.level === 2 && w.hp === 450));
  assert.ok(st.log.some(e => e.kind === 'migrated'));
  assert.ok(Array.isArray(st.units) && st.fog.length === 96 * 96);
});

test('міграція етапу 2 (24 × 24) → «Жива планета»: резервна копія v2, нова карта 96 × 96, вартість будівель повернуто', () => {
  const G = load();
  const v2 = { version: 2, seed: 9, stock: { food: 10, crafts: 10, gold: 500, coal: 0 }, cardLevels: { archer: 2 },
    buildings: [{ id: 1, type: 'town_hall', r: 16, c: 12, level: 3 }, { id: 2, type: 'house', r: 15, c: 13, level: 1, store: 0, lastAt: 0 }],
    fog: '0'.repeat(576), units: [], camps: [], log: [], raids: [], raidLog: [] };
  const raw = JSON.stringify(v2);
  const res = G.city.restore(raw, 1, 0);
  assert.equal(res.backup.key, 'gadzheros_city_backup_v2');
  assert.equal(res.backup.value, raw);
  const st = res.state;
  assert.equal(st.version, 3);
  assert.equal(st.map.cells.length, 96);
  assert.deepEqual([G.city.townHall(st).r, G.city.townHall(st).c, G.city.townHall(st).level], [85, 18, 3]);
  assert.equal(st.cardLevels.archer, 2);
  assert.equal(st.stock.gold, 500 + 20);   // будинок рівня 1: 20 золота, 10 ремесел
  assert.equal(st.fog.length, 96 * 96);
  assert.ok(G.cityMap.validate(st.map, st.buildings).ok);
});

test('збереження: загони, туман, табори й журнал переживають перезавантаження', () => {
  const { G, W, s } = setup();
  const sc = W.train(s, 'scout', 0).unit;
  W.order(s, sc.id, target(G, W, s), 0);
  const again = G.city.restore(G.city.serialize(s), 1, 0);
  assert.equal(again.fresh, false);
  assert.equal(JSON.stringify(again.state.units), JSON.stringify(s.units));
  assert.equal(again.state.fog, s.fog);
  assert.equal(JSON.stringify(again.state.camps), JSON.stringify(s.camps));
  assert.equal(again.state.log.length, s.log.length);
});

console.log(`\n${passed} пройдено, ${failed} провалено`);
if (failed) process.exit(1);
