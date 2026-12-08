// Тести карти міста GADJEROS. Запуск: node tests/city-map.test.mjs (Node 18+, без сторонніх пакетів).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ctx = vm.createContext({ console, Math, Date });
for (const f of ['js/city-config.js', 'js/city-map.js', 'js/city.js', 'js/city-world.js']) vm.runInContext(readFileSync(join(root, f), 'utf8'), ctx, { filename: f });
const G = ctx.GJ, map = G.cityMap, C = G.CITY, M = C.MAP, N = M.size, HR = M.townHall[0], HC = M.townHall[1], RR = M.riverRow, RC = M.roadCol;

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + (e && e.stack || e)); }
}
console.log('GADJEROS: тести карти міста');

const SEEDS = Array.from({ length: 200 }, (_, i) => i * 7919 + 1);
const logs = [];
const maps = SEEDS.map(s => map.generate(s, m => logs.push(m)));

test('фіксоване розташування R2 проходить усі перевірки', () => {
  const v = map.validate(map.fixed(null));
  assert.deepEqual([...v.errors], []);
  const f = map.fixed(null).cells;
  assert.equal(N, 24);
  assert.equal(f[RR][RC].t, 'bridge');
  assert.equal(f[0][RC].t, 'roadStraight');
  assert.equal(f[RR][0].t, 'river');
  assert.equal(f[RR][N - 1].t, 'river');
  assert.equal(f[HR][HC].hall, true);
  assert.deepEqual([RR, RC, HR, HC], [4, 12, 16, 12]);
});

test('200 seed: кожна карта проходить кожну перевірку', () => {
  maps.forEach((m, i) => {
    const v = map.validate(m);
    assert.ok(v.ok, `seed ${SEEDS[i]}: ${v.errors.join('; ')}`);
  });
});

test('200 seed: запасне розташування не знадобилось, журнал порожній', () => {
  assert.equal(maps.filter(m => m.fallback).length, 0);
  assert.equal(logs.length, 0);
});

test('200 seed: береговий кут (вимкнений) не з\'являється ніколи', () => {
  maps.forEach(m => m.cells.forEach(row => row.forEach(cell => {
    assert.notEqual(cell.t, 'shoreCorner');
    assert.ok(!C.TILES[cell.t].disabled);
  })));
});

test('200 seed: рамка — ліс, крім входу й виходу річки та виходу дороги; місто й дорога не змінюються', () => {
  maps.forEach(m => {
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const t = m.cells[r][c].t, q = M.square;
      if (r === RR) assert.ok(t === 'river' || t === 'bridge');
      else if (c === RC && r < HR) assert.equal(t, 'roadStraight');
      else if (r === 0 || c === 0 || r === N - 1 || c === N - 1) assert.ok(C.FOREST_TILES.includes(t));
      else if (r >= q.r0 && r <= q.r1 && c >= q.c0 && c <= q.c1) assert.equal(t, 'ground');
    }
  });
});

test('200 seed: болото лише поруч із річкою, гори біля річки, ліс далеко від ратуші', () => {
  maps.forEach(m => m.cells.forEach((row, r) => row.forEach((cell, c) => {
    if (cell.t === 'marsh') assert.ok(M.decor.marshRows.includes(r), `болото на ${r},${c}`);
    if (cell.t === 'mountain') assert.ok(M.decor.mountainRows.includes(r), `гора на ${r},${c}`);
    const inner = r > 0 && c > 0 && r < N - 1 && c < N - 1;
    if (inner && C.FOREST_TILES.includes(cell.t)) assert.ok(Math.max(Math.abs(r - HR), Math.abs(c - HC)) >= M.decor.forestMinDist, `ліс на ${r},${c}`);
  })));
});

test('однаковий seed дає однакову карту', () => {
  assert.equal(JSON.stringify(map.generate(42)), JSON.stringify(map.generate(42)));
});

test('перевірка ловить поломки: розрив річки, дірку в рамці, вимкнену клітинку, будівлю на лісі', () => {
  const a = map.fixed(null); a.cells[RR][4].t = 'ground';
  assert.ok(map.validate(a).errors.some(e => /річка/.test(e)));
  const b = map.fixed(null); b.cells[N - 1][3].t = 'ground';
  assert.ok(map.validate(b).errors.some(e => /рамці/.test(e)));
  const c = map.fixed(null); c.cells[5][2].t = 'shoreCorner';
  assert.equal(map.validate(c).ok, false);
  const d = map.fixed(null); d.cells[4][4].t = 'mountain';
  assert.equal(map.validate(d, [{ type: 'farm', r: 4, c: 4 }]).ok, false);
  const e = map.fixed(null); e.cells[RR + 2][RC].t = 'ground';
  assert.ok(map.validate(e).errors.some(x => /дорога/.test(x)));
  const f = map.fixed(null);  // ділянка, закрита лісом з усіх боків
  f.cells[8][2].t = 'forestA'; f.cells[9][1].t = 'forestA'; f.cells[9][3].t = 'forestA'; f.cells[10][2].t = 'forestA';
  assert.ok(map.validate(f).errors.some(x => /недосяжна/.test(x)));
});

test('після 50 провалів — фіксоване розташування з записом у журнал', () => {
  const real = map.validate, seen = [];
  map.validate = () => ({ ok: false, errors: ['тест'] });
  let m;
  try { m = map.generate(9, x => seen.push(x)); } finally { map.validate = real; }
  assert.equal(m.fallback, true);
  assert.equal(seen.length, 1);
  assert.equal(map.validate(m).ok, true);
});

test('місто на кожній карті: будівлі лише на дозволених клітинках', () => {
  [1, 2, 3, 99].forEach(seed => {
    const s = G.city.create(seed, 0);
    assert.ok(map.validate(s.map, s.buildings).ok);
  });
});

test('200 seed: є відкрита земля поруч із горою (місце для шахти)', () => {
  maps.forEach((m, i) => {
    const ok = m.cells.some((row, r) => row.some((cell, c) => C.TILES[cell.t].buildable &&
      [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dr, dc]) => m.cells[r + dr] && m.cells[r + dr][c + dc] && m.cells[r + dr][c + dc].t === 'mountain')));
    assert.ok(ok, `seed ${SEEDS[i]}`);
  });
});

test('200 seed: табори ніколи не стають на міській площі, рамці чи воді; до кожного є шлях', () => {
  SEEDS.forEach(seed => {
    const s = G.city.create(seed, 0);
    G.cityWorld.tickCamps(s, 200 * 3600000);
    assert.equal(s.camps.length, C.CAMPS.max, `seed ${seed}`);
    s.camps.forEach(k => {
      const q = M.square, t = C.TILES[s.map.cells[k.r][k.c].t];
      assert.ok(!(k.r >= q.r0 && k.r <= q.r1 && k.c >= q.c0 && k.c <= q.c1), 'площа');
      assert.ok(!(k.r === 0 || k.c === 0 || k.r === N - 1 || k.c === N - 1), 'рамка');
      assert.ok(!t.water && !t.river && t.buildable, s.map.cells[k.r][k.c].t);
      assert.ok(G.cityWorld.findPath(s, M.townHall, [k.r, k.c]), `шлях до ${k.r},${k.c}`);
    });
  });
});

console.log(`\n${passed} пройдено, ${failed} провалено`);
if (failed) process.exit(1);
