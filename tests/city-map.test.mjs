// Тести карти «Жива планета» GADJEROS. Запуск: node tests/city-map.test.mjs (Node 18+, без сторонніх пакетів).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ctx = vm.createContext({ console, Math, Date });
for (const f of ['js/city-config.js', 'js/planet-map.js', 'js/city-map.js', 'js/city.js', 'js/city-world.js']) vm.runInContext(readFileSync(join(root, f), 'utf8'), ctx, { filename: f });
const G = ctx.GJ, map = G.cityMap, C = G.CITY, M = C.MAP, T = C.TILES, N = M.size;
const D4 = [[-1, 0], [0, 1], [1, 0], [0, -1]];

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + (e && e.stack || e)); }
}
console.log('GADJEROS: тести карти «Жива планета»');

const SEEDS = Array.from({ length: 40 }, (_, i) => i * 7919 + 1);
const maps = SEEDS.map(s => map.generate(s));
const inside = (r, c) => r >= 0 && c >= 0 && r < N && c < N;
const each = (m, fn) => m.cells.forEach((row, r) => row.forEach((cell, c) => fn(cell, r, c, T[cell.t])));

test('генератор — одна функція, сітка 96 × 96, лише відомі клітинки й варіанти', () => {
  assert.equal(typeof G.generatePlanet, 'function');
  const g = G.generatePlanet(2026);
  assert.equal(N, 96);
  assert.equal(g.length, 96);
  g.forEach(row => assert.equal(row.length, 96));
  g.forEach(row => row.forEach(cell => { assert.ok(T[cell.t], cell.t); assert.ok(T[cell.t].art[cell.v], cell.t + ' v' + cell.v); }));
});

test('40 seed: кожна карта проходить кожну перевірку (досяжність, дороги, річка, озеро, мости, шахта)', () => {
  maps.forEach((m, i) => {
    const v = map.validate(m);
    assert.ok(v.ok, `seed ${SEEDS[i]}: ${v.errors.join('; ')}`);
  });
});

test('40 seed: кожна прохідна клітинка досяжна від входу — закритих кишень немає', () => {
  maps.forEach((m, i) => {
    const seen = map.reach(m);
    each(m, (cell, r, c, t) => { if (t.passable) assert.ok(seen[r][c], `seed ${SEEDS[i]}: ${r},${c} ${cell.t}`); });
  });
});

test('40 seed: дорога торкається води лише на мості', () => {
  maps.forEach((m, i) => each(m, (cell, r, c, t) => {
    if (!t.road || t.bridge) return;
    D4.forEach(([dr, dc]) => {
      if (inside(r + dr, c + dc)) assert.ok(!T[m.cells[r + dr][c + dc].t].water, `seed ${SEEDS[i]}: дорога ${r},${c} біля води`);
    });
  }));
});

test('40 seed: мостів щонайменше 5, кожен стоїть на річці (вода з двох боків, дорога з двох інших)', () => {
  maps.forEach((m, i) => {
    let n = 0;
    each(m, (cell, r, c, t) => {
      if (!t.bridge) return;
      n++;
      const along = cell.t === 'bridgeEW' ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]];
      const across = cell.t === 'bridgeEW' ? [[-1, 0], [1, 0]] : [[0, -1], [0, 1]];
      along.forEach(([dr, dc]) => assert.ok(T[m.cells[r + dr][c + dc].t].road, `seed ${SEEDS[i]}: міст ${r},${c} без дороги`));
      across.forEach(([dr, dc]) => { if (inside(r + dr, c + dc)) assert.ok(T[m.cells[r + dr][c + dc].t].river, `seed ${SEEDS[i]}: міст ${r},${c} не над річкою`); });
    });
    assert.ok(n >= 5, `seed ${SEEDS[i]}: мостів ${n}`);
  });
});

test('40 seed: гори непрохідні, на горах немає доріг; 2–3 скупчення, сніг на вершинах, пагорби довкола', () => {
  maps.forEach((m, i) => {
    each(m, (cell, r, c, t) => { if (t.mountain) { assert.ok(!t.passable && !t.road && !t.buildable); } });
    const seen = new Set(); let clusters = 0, peaks = 0;
    each(m, (cell, r, c, t) => {
      if (cell.t === 'peak') peaks++;
      if (!t.mountain || seen.has(r * N + c)) return;
      clusters++;
      const q = [[r, c]]; seen.add(r * N + c);
      while (q.length) {
        const [y, x] = q.pop();
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const yy = y + a, xx = x + b;
          if (inside(yy, xx) && T[m.cells[yy][xx].t].mountain && !seen.has(yy * N + xx)) { seen.add(yy * N + xx); q.push([yy, xx]); }
        }
      }
      // гора спускається через пагорби: біля скупчення є пагорб
    });
    assert.ok(clusters >= 2 && clusters <= 4, `seed ${SEEDS[i]}: скупчень ${clusters}`);
    assert.ok(peaks > 0, `seed ${SEEDS[i]}: немає сніжних вершин`);
    let hillsNearMountain = 0;
    each(m, (cell, r, c) => { if (cell.t === 'hill' && D4.some(([a, b]) => inside(r + a, c + b) && T[m.cells[r + a][c + b].t].mountain)) hillsNearMountain++; });
    assert.ok(hillsNearMountain > 0, `seed ${SEEDS[i]}: гори без пагорбів`);
  });
});

test('40 seed: озеро є, не торкається річки (навіть навскіс); довкола болото й берег', () => {
  maps.forEach((m, i) => {
    let lake = 0;
    each(m, (cell, r, c, t) => {
      if (!t.lake) return;
      lake++;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if (!inside(r + a, c + b)) continue;
        const n = T[m.cells[r + a][c + b].t];
        assert.ok(!n.river && !n.bridge, `seed ${SEEDS[i]}: озеро ${r},${c} біля річки`);
        assert.ok(n.lake || n.shore || m.cells[r + a][c + b].t === 'marsh', `seed ${SEEDS[i]}: біля озера ${m.cells[r + a][c + b].t}`);
      }
    });
    assert.ok(lake >= 6, `seed ${SEEDS[i]}: озеро ${lake}`);
  });
});

test('40 seed: річка одна — від верхнього краю до нижнього; руїни з вогнищем і з аркою біля дороги на відкритій землі', () => {
  maps.forEach((m, i) => {
    assert.ok(m.cells[0].some(c => T[c.t].river), `seed ${SEEDS[i]}: немає початку`);
    assert.ok(m.cells[N - 1].some(c => T[c.t].river), `seed ${SEEDS[i]}: немає кінця`);
    for (const kind of ['ruinsFire', 'ruinsArch']) {
      let found = 0;
      each(m, (cell, r, c) => {
        if (cell.t !== kind) return;
        found++;
        assert.ok(D4.some(([a, b]) => inside(r + a, c + b) && T[m.cells[r + a][c + b].t].road), `seed ${SEEDS[i]}: ${kind} не біля дороги`);
        D4.forEach(([a, b]) => { const n = T[m.cells[r + a][c + b].t]; assert.ok(!n.water && !n.mountain, `seed ${SEEDS[i]}: ${kind} біля води чи гори`); });
      });
      assert.equal(found, 1, `seed ${SEEDS[i]}: ${kind}`);
    }
  });
});

test('40 seed: лісове кільце вздовж краю — 4–6 клітинок, з нерівною глибиною', () => {
  maps.forEach((m, i) => {
    const thick = new Set();
    // уздовж верхнього краю: ліс від краю до глибини ≥ 4 (крім доріг, річки та її берега); глибина кільця різна
    for (let c = 8; c < N - 8; c++) {
      const col = [0, 1, 2, 3, 4, 5, 6].map(d => m.cells[d][c].t);
      if (col.some((t, d) => T[t].road || T[t].river || (!T[t].forest && [-1, 0, 1].some(k => T[m.cells[d][c + k].t].river || T[m.cells[d][c + k].t].bridge)))) continue;
      const d = col.findIndex(t => !T[t].forest);
      assert.ok(d === -1 || d >= 4, `seed ${SEEDS[i]}: кільце тонше за 4 на колонці ${c}`);
      if (d >= 0) { assert.ok(d <= 6, `seed ${SEEDS[i]}: кільце ${d} на колонці ${c}`); thick.add(d); }
    }
    assert.ok(thick.size >= 2, `seed ${SEEDS[i]}: кільце рівне (${[...thick]})`);
  });
});

test('40 seed: жоден варіант клітинки не повторюється тричі поспіль у рядку чи стовпці', () => {
  maps.forEach((m, i) => each(m, (cell, r, c, t) => {
    if (t.art.length < 2) return;
    const same = (y, x) => inside(y, x) && m.cells[y][x].t === cell.t && m.cells[y][x].v === cell.v;
    assert.ok(!(same(r, c + 1) && same(r, c + 2)), `seed ${SEEDS[i]}: рядок ${r},${c}`);
    assert.ok(!(same(r + 1, c) && same(r + 2, c)), `seed ${SEEDS[i]}: стовпець ${r},${c}`);
  }));
});

test('той самий seed — та сама карта; інший seed — інша', () => {
  assert.equal(JSON.stringify(map.generate(42)), JSON.stringify(map.generate(42)));
  assert.equal(JSON.stringify(G.generatePlanet(7)), JSON.stringify(G.generatePlanet(7)));
  assert.notEqual(JSON.stringify(map.generate(42)), JSON.stringify(map.generate(43)));
});

test('правила будівництва: можна на траві, лісі, ріллі, березі; не можна на воді, горах, мостах', () => {
  ['grass', 'forest', 'forestEdge', 'farm', 'shoreE', 'shoreS'].forEach(k => assert.ok(T[k].buildable, k));
  Object.keys(T).forEach(k => {
    if (T[k].water || T[k].mountain || T[k].bridge) assert.ok(!T[k].buildable, k);
  });
});

test('будівля на лісі замінює дерево на траву', () => {
  const s = G.city.create(3, 0);
  for (const k of Object.keys(s.stock)) s.stock[k] = 100000;
  G.cityWorld.reveal(s, 48, 48, 48);
  let spot = null;
  each(s.map, (cell, r, c, t) => { if (!spot && t.forest && G.city.canBuild(s, 'house', r, c).ok) spot = [r, c]; });
  assert.ok(spot, 'є лісова ділянка');
  assert.equal(G.city.build(s, 'house', spot[0], spot[1], 0).ok, true);
  assert.equal(s.map.cells[spot[0]][spot[1]].t, 'grass');
});

test('перевірка ловить поломки: розрив річки, дорогу у воді, закриту кишеню, будівлю на горі', () => {
  const fresh = () => JSON.parse(JSON.stringify(map.generate(5)));
  const findT = (m, pred) => { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (pred(m.cells[r][c], r, c)) return [r, c]; };
  const a = fresh(); const [ar, ac] = findT(a, x => x.t === 'riverNS'); a.cells[ar][ac].t = 'grass';
  assert.ok(map.validate(a).errors.some(e => /річк/.test(e)));
  const b = fresh(); const [br, bc] = findT(b, x => x.t === 'bridgeEW'); b.cells[br][bc].t = 'roadEW';
  assert.ok(map.validate(b).errors.some(e => /води/.test(e)));
  const d = fresh(); const [dr, dc] = findT(d, (x, r, c) => x.t === 'grass' && r > 20 && r < 70 && c > 20 && c < 70);
  D4.forEach(([y, x]) => { d.cells[dr + y][dc + x].t = 'mountain'; });
  assert.ok(map.validate(d).errors.some(e => /недосяжна/.test(e)));
  const e = fresh(); const [er, ec] = findT(e, x => x.t === 'mountain');
  assert.equal(map.validate(e, [{ type: 'farm', r: er, c: ec }]).ok, false);
});

test('місто на кожній карті: ратуша й стіни на траві, вхід — ворота з дорогою', () => {
  [1, 2, 3, 99].forEach(seed => {
    const s = G.city.create(seed, 0);
    assert.ok(map.validate(s.map, s.buildings).ok);
    assert.equal(s.map.cells[M.entrance[0]][M.entrance[1]].t, 'roadNS');
    assert.ok(s.map.cells[M.townHall[0]][M.townHall[1]].hall);
  });
});

test('табори: не на площі, рамці чи воді; до кожного є шлях', () => {
  SEEDS.slice(0, 12).forEach(seed => {
    const s = G.city.create(seed, 0);
    G.cityWorld.tickCamps(s, 200 * 3600000);
    assert.equal(s.camps.length, C.CAMPS.max, `seed ${seed}`);
    s.camps.forEach(k => {
      const q = M.square, t = T[s.map.cells[k.r][k.c].t];
      assert.ok(!(k.r >= q.r0 && k.r <= q.r1 && k.c >= q.c0 && k.c <= q.c1), 'площа');
      assert.ok(!(k.r === 0 || k.c === 0 || k.r === N - 1 || k.c === N - 1), 'рамка');
      assert.ok(!t.water && t.buildable, s.map.cells[k.r][k.c].t);
      assert.ok(G.cityWorld.findPath(s, M.townHall, [k.r, k.c]), `шлях до ${k.r},${k.c}`);
    });
  });
});

console.log(`\n${passed} пройдено, ${failed} провалено`);
if (failed) process.exit(1);
