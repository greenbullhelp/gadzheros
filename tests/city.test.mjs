// Тести шару міста GADJEROS. Запуск: node tests/city.test.mjs (Node 18+, без сторонніх пакетів).
// Перший тест — «золотий»: бій з фіксованим seed має закінчуватися точно так, як до появи міста.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function load(files) {
  const ctx = vm.createContext({ console, Math, Date });
  for (const f of files) vm.runInContext(readFileSync(join(root, f), 'utf8'), ctx, { filename: f });
  return ctx.GJ;
}
const BATTLE = ['js/data.js', 'js/engine.js', 'js/bot.js'];

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + (e && e.stack || e)); }
}

console.log('GADJEROS: тести міста');

// ── Золотий тест ──
function battleSnapshot(G, opt, playerBot) {
  const s = G.createGame(opt);
  let t = 0;
  while (!s.over && t < 4000) {
    if (playerBot && t % 20 === 0) G.botThink(s, 0);
    G.step(s, 0.05);
    t++;
  }
  return JSON.parse(JSON.stringify({
    time: +s.time.toFixed(2), winner: s.winner, reason: s.reason,
    towers: s.towers.map(x => Math.round(x.hp)),
    units: s.units.map(u => `${u.side}:${u.key}:${u.lane}:${u.x.toFixed(3)}:${Math.round(u.hp)}`),
    played: s.sides.map(x => x.played), mana: s.sides.map(x => +x.mana.toFixed(3)), hands: s.sides.map(x => x.hand.join(','))
  }));
}

const GOLDEN_A = {
    "time": 180,
    "winner": 1,
    "reason": "Час вийшов: ворожі вежі міцніші",
    "towers": [
      1555,
      2000,
      2000,
      1680
    ],
    "units": [
      "1:archer:1:9.200:135",
      "1:scout:1:9.930:70",
      "1:cavalry:1:6.370:300",
      "1:archer:0:10.000:250",
      "1:legion:0:5.950:300",
      "1:scout:0:5.960:90",
      "1:spear:0:6.770:300",
      "0:archer:1:4.200:200",
      "0:legion:0:5.000:455"
    ],
    "played": [
      47,
      47
    ],
    "mana": [
      2,
      5
    ],
    "hands": [
      "ram,spear,caesar,ballista",
      "chief,ram,ballista,cavalry"
    ]
  };
const GOLDEN_B = {
    "time": 65,
    "winner": 1,
    "reason": "Вашу верхню вежу зруйновано",
    "towers": [
      0,
      1850,
      2000,
      2000
    ],
    "units": [
      "1:archer:0:7.300:150",
      "1:cavalry:0:8.060:500"
    ],
    "played": [
      0,
      9
    ],
    "mana": [
      10,
      4.75
    ],
    "hands": [
      "ram,cavalry,archer,ballista",
      "ram,legion,ballista,chief"
    ]
  };

test('золотий тест А: бот проти бота, seed 5, кінцевий стан незмінний', () => {
  assert.deepEqual(battleSnapshot(load(BATTLE), { seed: 5 }, true), GOLDEN_A);
});

test('золотий тест Б: навчальний бій, seed 20261208, гравець не діє', () => {
  assert.deepEqual(battleSnapshot(load(BATTLE), { seed: 20261208, tutorial: true }, false), GOLDEN_B);
});


// ── Логіка міста ──
const CITY = ['js/city-config.js', 'js/planet-map.js', 'js/city-map.js', 'js/city.js', 'js/city-world.js'];
const H = 3600000;
function freshCity(seed = 7, now = 0) {
  const G = load(CITY);
  return { G, s: G.city.create(seed, now) };
}
// Перша вільна ділянка для типу будівлі (або null).
function spot(G, s, type) {
  const N = G.CITY.MAP.size;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const chk = G.city.canBuild(s, type, r, c);
    if (chk.ok) return [r, c];
  }
  return null;
}
function rich(s) { for (const k of Object.keys(s.stock)) s.stock[k] = 100000; }

test('нове місто: ратуша на (85,18) у нижньому лівому куті, 23 стіни на кільці 7×7, (82,18) — ворота', () => {
  const { G, s } = freshCity();
  const hall = G.city.townHall(s);
  assert.deepEqual([hall.r, hall.c], [85, 18]);
  const walls = G.city.walls(s);
  assert.equal(walls.length, 23);
  assert.ok(!walls.some(w => w.r === 82 && w.c === 18));
  assert.ok(walls.every(w => G.city.isWallRing(w.r, w.c)));
});

test('виробництво: 12,5 за годину на рівні 1, швидкість = місткість / 8 год на кожному рівні', () => {
  const { G, s } = freshCity();
  const [r, c] = spot(G, s, 'farm');
  const farm = G.city.build(s, 'farm', r, c, 0).building;
  assert.equal(G.city.stored(farm, 2 * H), 25);
  [100, 130, 170, 210, 280].forEach((cap, i) => {
    assert.equal(G.city.capacity(i + 1), cap);
    assert.equal(G.city.ratePerHour(i + 1), cap / 8);
  });
});

test('межа місткості: сховище не росте понад місткість', () => {
  const { G, s } = freshCity();
  const [r, c] = spot(G, s, 'farm');
  const farm = G.city.build(s, 'farm', r, c, 0).building;
  assert.equal(G.city.stored(farm, 8 * H), 100);
  assert.equal(G.city.stored(farm, 100 * H), 100);
});

test('розрив 8 годин: виробництво триває, поки гри немає (через збереження)', () => {
  const { G, s } = freshCity();
  const [r, c] = spot(G, s, 'farm');
  G.city.build(s, 'farm', r, c, 0);
  const food0 = s.stock.food;
  const raw = G.city.serialize(s);
  const back = G.city.restore(raw, 7, 8 * H);
  assert.equal(back.fresh, false);
  const got = G.city.collect(back.state, 8 * H);
  assert.equal(got.food, 100);
  assert.equal(back.state.stock.food, food0 + 100);
});

test('збір: цілі одиниці йдуть у запас, дробова частина лишається', () => {
  const { G, s } = freshCity();
  const [r, c] = spot(G, s, 'farm');
  const farm = G.city.build(s, 'farm', r, c, 0).building;
  const food0 = s.stock.food;
  const got = G.city.collect(s, 0.5 * H, farm.id);   // 6,25
  assert.equal(got.food, 6);
  assert.equal(s.stock.food, food0 + 6);
  assert.ok(Math.abs(G.city.stored(farm, 0.5 * H) - 0.25) < 1e-9);
  assert.ok(Math.abs(G.city.stored(farm, 1 * H) - 6.5) < 1e-9);
});

test('рівень будівлі не вищий за рівень ратуші', () => {
  const { G, s } = freshCity();
  rich(s);
  const [r, c] = spot(G, s, 'farm');
  const farm = G.city.build(s, 'farm', r, c, 0).building;
  const no = G.city.canUpgrade(s, farm.id);
  assert.equal(no.ok, false);
  assert.match(no.reason, /ратушу/);
  assert.equal(G.city.upgrade(s, G.city.townHall(s).id, 0).ok, true);
  assert.equal(G.city.upgrade(s, farm.id, 0).ok, true);
  assert.equal(farm.level, 2);
  assert.equal(G.city.canUpgrade(s, farm.id).ok, false);
});

test('кузня: без вугілля не працює, рівень картки ≤ рівню кузні', () => {
  const { G, s } = freshCity();
  rich(s);
  assert.equal(G.city.canForge(s, 'legion').ok, false);
  const [r, c] = spot(G, s, 'forge');
  const forge = G.city.build(s, 'forge', r, c, 0).building;
  assert.match(G.city.canForge(s, 'legion').reason, /рівня 2/);
  G.city.upgrade(s, G.city.townHall(s).id, 0);
  G.city.upgrade(s, forge.id, 0);
  s.stock.coal = 0;
  assert.equal(G.city.canForge(s, 'legion').reason, 'Без вугілля кузня не працює');
  s.stock.coal = 15;
  assert.equal(G.city.forgeCard(s, 'legion').ok, true);
  assert.equal(G.city.cardLevel(s, 'legion'), 2);
  assert.equal(s.stock.coal, 0);
});

test('межі сітки: поза картою й на лісовій рамці будувати не можна', () => {
  const { G, s } = freshCity();
  rich(s);
  for (const [r, c] of [[-1, 5], [5, -1], [96, 5], [5, 96], [1.5, 3], [NaN, 2]]) {
    assert.equal(G.city.canBuild(s, 'house', r, c).ok, false, `${r},${c}`);
  }
  assert.match(G.city.canBuild(s, 'house', 0, 3).reason, /рамка/);
  assert.equal(G.city.canBuild(s, 'house', 83, 15).ok, false);   // кільце стіни
  assert.match(G.city.canBuild(s, 'house', 85, 18).reason, /ратуш/);
});

test('шахта стоїть лише поруч із горою', () => {
  const { G, s } = freshCity();
  rich(s);
  G.cityWorld.reveal(s, 48, 48, 48);   // гори далеко від міста: спершу розвідати
  const p = spot(G, s, 'coal_mine');
  assert.ok(p, 'на карті seed 7 є місце біля гори');
  assert.ok(G.city.nextToMountain(s, p[0], p[1]));
  assert.match(G.city.canBuild(s, 'coal_mine', 85, 16).reason, /гор/);
});

test('пошкодження стіни: HP не нижче 0, ремонт коштує ремесла, зламану стіну не покращити', () => {
  const { G, s } = freshCity();
  const w = G.city.walls(s)[0];
  assert.equal(w.hp, 300);
  G.city.damageWall(w, 120);
  assert.equal(w.hp, 180);
  assert.deepEqual({ ...G.city.repairCost(w) }, { crafts: 12 });
  G.city.damageWall(w, 1000);
  assert.equal(w.hp, 0);
  rich(s);
  G.city.upgrade(s, G.city.townHall(s).id, 0);
  assert.equal(G.city.canUpgrade(s, w.id).reason, 'Спершу полагодьте стіну');
  assert.equal(G.city.repairWall(s, w.id).ok, true);
  assert.equal(w.hp, 300);
});

test('набіг б\'є найближчу до входу цілу стіну, зламана — пропускається (код етапу 1, прапорець увімкнено лише тут)', () => {
  const { G, s } = freshCity();
  G.CITY.RAID.raidsEnabled = true;
  assert.equal(G.city.scheduleRaid(s, 1, [5, 5], 50).ok, false);      // не з краю
  G.city.scheduleRaid(s, H, [95, 0], 400);
  G.city.scheduleRaid(s, 2 * H, [95, 0], 50);
  G.city.scheduleRaid(s, 3 * H, [0, 18], 10);
  assert.equal(G.city.processRaids(s, 0).length, 0);
  const log = G.city.processRaids(s, 3 * H);
  assert.deepEqual(JSON.parse(JSON.stringify(log.map(x => [x.target, x.destroyed]))), [
    [[88, 15], true],     // найближча до (95,0)
    [[87, 15], false],    // (88,15) зламано → наступна
    [[82, 17], false]     // з півночі: (82,17) і (82,19) однаково далеко → менша колонка
  ]);
  assert.equal(s.raids.length, 0);
  assert.equal(s.raidLog.length, 3);
});

test('сховище: інша версія → резервна копія, нічого не видаляється', () => {
  const { G } = freshCity();
  const old = JSON.stringify({ version: 0, stock: { gold: 9 } });
  const res = G.city.restore(old, 7, 0);
  assert.equal(res.backup.key, 'gadzheros_city_backup_v0');
  assert.equal(res.backup.value, old);
  assert.equal(res.fresh, true);
  assert.equal(G.city.restore('{зіпсовано', 7, 0).backup.key, 'gadzheros_city_backup_vunknown');
  assert.equal(G.city.restore(null, 7, 0).backup, null);
});

test('арт: кожен спрайт із конфігу має .webp і .png та розмір у manifest', () => {
  const G = load(CITY), C = G.CITY;
  const man = JSON.parse(readFileSync(join(root, 'assets/city/manifest.json'), 'utf8'));
  const paths = [];
  Object.values(C.BUILDINGS).forEach(b => paths.push(b.sprite.replace(C.SPRITE_DIR, '')));
  Object.values(C.TILES).forEach(t => t.art.forEach(a => paths.push(a.s + C.SPRITE_EXT)));
  for (const p of paths) {
    assert.ok(p.endsWith('.webp'), p);
    const png = p.replace(/\.webp$/, '.png');
    assert.ok(man.sprites[png] && man.sprites[png].w > 0 && man.sprites[png].h > 0, 'manifest: ' + png);
    readFileSync(join(root, C.SPRITE_DIR, p));
    readFileSync(join(root, C.SPRITE_DIR, png));
  }
});

// ── Перехідник «місто → бій» (D10) ──
const CITY_BATTLE = [...BATTLE, 'js/city-config.js', 'js/planet-map.js', 'js/city-map.js', 'js/city.js', 'js/city-battle.js'];
function bonusCity(G) {
  const st = G.city.create(7, 0);
  st.buildings.push({ id: 900, type: 'barracks', r: 9, c: 5, level: 3 });
  st.buildings.push({ id: 901, type: 'forge', r: 9, c: 7, level: 3 });
  st.cardLevels = { legion: 3, archer: 2, caesar: 2 };
  return st;
}

test('перехідник: без казарми — 5 карток і мана 5, без множників; казарма рів. 1 — теж 5 (рука 4 + «Далі»)', () => {
  const G = load(CITY_BATTLE);
  const st = G.city.create(7, 0);
  const p = G.cityBattle.playerSetup(st);
  assert.deepEqual([...p.deck], ['legion', 'archer', 'spear', 'caesar', 'scout']);
  st.buildings.push({ id: 900, type: 'barracks', r: 9, c: 5, level: 1 });
  assert.equal(G.cityBattle.playerSetup(st).deck.length, 5);
  assert.equal(p.startMana, 5);
  assert.deepEqual(JSON.parse(JSON.stringify(p.mods)), {});
});

test('перехідник: казарма рів. 3 і кузня — 6 карток, мана 6, +8 % за рівень картки', () => {
  const G = load(CITY_BATTLE);
  const p = G.cityBattle.playerSetup(bonusCity(G));
  assert.deepEqual([...p.deck], ['legion', 'archer', 'spear', 'caesar', 'scout', 'cavalry']);
  assert.equal(p.startMana, 6);
  assert.deepEqual(JSON.parse(JSON.stringify(p.mods)), { legion: { hp: 1.16, atk: 1.16 }, archer: { hp: 1.08, atk: 1.08 }, caesar: { hp: 1.08, atk: 1.08 } });
});

test('перехідник: табори рівнів 1–3 дають свою колоду й силу; стартова мана виставляється', () => {
  const G = load(CITY_BATTLE);
  assert.deepEqual([...G.cityBattle.enemySetup(1).deck], ['scout', 'spear', 'legion', 'archer']);
  assert.equal(G.cityBattle.enemySetup(1).mods.legion.atk, 0.85);
  assert.deepEqual(JSON.parse(JSON.stringify(G.cityBattle.enemySetup(2).mods)), {});
  assert.ok(G.cityBattle.enemySetup(3).deck.includes('chief'));
  const s = G.cityBattle.start(G.cityBattle.options(bonusCity(G), 2, 1));
  assert.equal(s.sides[0].mana, 6);
  assert.equal(s.sides[0].hand.length + s.sides[0].queue.length, 6);
});

// ЗОЛОТИЙ ТЕСТ В (новий, етап 2): бій із бонусами міста — казарма рів. 3, кузня (легіонер 3, лучник 2, Цезар 2),
// табір рівня 2, seed 20261208, обидві сторони грає бот. Записаний результат НОВИЙ; золоті тести А і Б не змінено.
const GOLDEN_C = {
  "time": 180,
  "winner": 0,
  "reason": "Час вийшов: ваші вежі міцніші",
  "towers": [
    2000,
    2000,
    1730,
    1390
  ],
  "units": [
    "0:archer:1:8.450:150",
    "0:spear:1:7.780:300",
    "0:scout:1:7.720:150",
    "0:archer:0:8.050:270",
    "0:spear:0:12.080:65",
    "0:archer:0:7.800:270",
    "0:spear:0:12.080:170",
    "1:legion:1:9.450:600",
    "1:spear:0:13.040:166",
    "0:scout:1:7.700:150",
    "0:archer:1:3.500:270"
  ],
  "played": [
    61,
    61
  ],
  "mana": [
    3,
    3
  ],
  "hands": [
    "spear,caesar,legion,cavalry",
    "ballista,legion,archer,cavalry"
  ]
};

test('золотий тест В: бій із бонусами міста проти табору рівня 2, seed 20261208', () => {
  const G = load(CITY_BATTLE);
  const s = G.cityBattle.start(G.cityBattle.options(bonusCity(G), 2, 20261208));
  let t = 0;
  while (!s.over && t < 4000) { if (t % 20 === 0) G.botThink(s, 0); G.step(s, 0.05); t++; }
  assert.deepEqual(JSON.parse(JSON.stringify({
    time: +s.time.toFixed(2), winner: s.winner, reason: s.reason,
    towers: s.towers.map(x => Math.round(x.hp)),
    units: s.units.map(u => `${u.side}:${u.key}:${u.lane}:${u.x.toFixed(3)}:${Math.round(u.hp)}`),
    played: s.sides.map(x => x.played), mana: s.sides.map(x => +x.mana.toFixed(3)), hands: s.sides.map(x => x.hand.join(','))
  })), GOLDEN_C);
});

test('рушій: множники mods змінюють лише свою сторону', () => {
  const G = load(BATTLE);
  const s = G.createGame({ seed: 3, bot: false, mods: [{ legion: { hp: 1.5, atk: 2 } }, {}] });
  s.sides[0].hand[0] = 'legion'; s.sides[1].hand[0] = 'legion';
  s.sides[0].mana = s.sides[1].mana = 10;
  assert.ok(G.play(s, 0, 0, 0)); assert.ok(G.play(s, 1, 0, 0));
  const [a, b] = s.units;
  assert.equal(a.maxHp, 900); assert.equal(a.atkMul, 2);
  assert.equal(b.maxHp, 600); assert.equal(b.atkMul, 1);
});

test('бій не залежить від міста: золотий тест А з завантаженим містом', () => {
  const G = load([...CITY, ...BATTLE]);
  G.city.create(7, 0);
  assert.deepEqual(battleSnapshot(G, { seed: 5 }, true), GOLDEN_A);
});

console.log(`\n${passed} пройдено, ${failed} провалено`);
if (failed) process.exit(1);
