// Тести карти міста GADJEROS. Запуск: node tests/city-map.test.mjs (Node 18+, без сторонніх пакетів).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ctx = vm.createContext({ console, Math, Date });
for (const f of ['js/city-config.js', 'js/city-map.js', 'js/city.js']) vm.runInContext(readFileSync(join(root, f), 'utf8'), ctx, { filename: f });
const G = ctx.GJ, map = G.cityMap, C = G.CITY;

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
  assert.equal(f[2][6].t, 'bridge');
  assert.equal(f[0][6].t, 'roadStraight');
  assert.equal(f[2][0].t, 'river');
  assert.equal(f[2][11].t, 'river');
  assert.equal(f[8][6].hall, true);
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

test('200 seed: рамка — ліс, крім (2,0), (2,11), (0,6); місто й дорога не змінюються', () => {
  maps.forEach(m => {
    for (let r = 0; r < 12; r++) for (let c = 0; c < 12; c++) {
      const t = m.cells[r][c].t;
      if (r === 2) assert.ok(t === 'river' || t === 'bridge');
      else if (c === 6 && r < 8) assert.equal(t, 'roadStraight');
      else if (r === 0 || c === 0 || r === 11 || c === 11) assert.ok(C.FOREST_TILES.includes(t));
      else if (r >= 6 && r <= 10 && c >= 4 && c <= 8) assert.equal(t, 'ground');
    }
  });
});

test('200 seed: болото лише поруч із річкою, гори біля річки, ліс далеко від ратуші', () => {
  maps.forEach(m => m.cells.forEach((row, r) => row.forEach((cell, c) => {
    if (cell.t === 'marsh') assert.ok(r === 1 || r === 3, `болото на ${r},${c}`);
    if (cell.t === 'mountain') assert.ok(r === 3 || r === 4, `гора на ${r},${c}`);
    const inner = r > 0 && c > 0 && r < 11 && c < 11;
    if (inner && C.FOREST_TILES.includes(cell.t)) assert.ok(Math.max(Math.abs(r - 8), Math.abs(c - 6)) >= 4, `ліс на ${r},${c}`);
  })));
});

test('однаковий seed дає однакову карту', () => {
  assert.equal(JSON.stringify(map.generate(42)), JSON.stringify(map.generate(42)));
});

test('перевірка ловить поломки: розрив річки, дірку в рамці, вимкнену клітинку, будівлю на лісі', () => {
  const a = map.fixed(null); a.cells[2][4].t = 'ground';
  assert.ok(map.validate(a).errors.some(e => /річка/.test(e)));
  const b = map.fixed(null); b.cells[11][3].t = 'ground';
  assert.ok(map.validate(b).errors.some(e => /рамці/.test(e)));
  const c = map.fixed(null); c.cells[5][2].t = 'shoreCorner';
  assert.equal(map.validate(c).ok, false);
  const d = map.fixed(null); d.cells[4][4].t = 'mountain';
  assert.equal(map.validate(d, [{ type: 'farm', r: 4, c: 4 }]).ok, false);
  const e = map.fixed(null); e.cells[4][6].t = 'ground';
  assert.ok(map.validate(e).errors.some(x => /дорога/.test(x)));
  const f = map.fixed(null);  // ділянка, закрита лісом з усіх боків
  f.cells[4][2].t = 'forestA'; f.cells[5][1].t = 'forestA'; f.cells[5][3].t = 'forestA'; f.cells[6][2].t = 'forestA';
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

console.log(`\n${passed} пройдено, ${failed} провалено`);
if (failed) process.exit(1);
