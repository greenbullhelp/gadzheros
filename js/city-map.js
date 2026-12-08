/* GADJEROS — карта міста: фіксоване розташування з R2, сіяне оздоблення й перевірки. Без DOM. */
(function (G) {
  'use strict';
  var C = G.CITY, M = C.MAP, T = C.TILES, N = M.size;
  var m = G.cityMap = {};
  var DIRS = { N: [-1, 0], E: [0, 1], S: [1, 0], W: [0, -1] };
  var OPP = { N: 'S', E: 'W', S: 'N', W: 'E' };

  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  function between(rand, a) { return a[0] + Math.floor(rand() * (a[1] - a[0] + 1)); }
  function isFrame(r, c) { return r === 0 || c === 0 || r === N - 1 || c === N - 1; }
  function isException(r, c) { return M.frameExceptions.some(function (e) { return e[0] === r && e[1] === c; }); }
  function inSquare(r, c) { var s = M.square; return r >= s.r0 && r <= s.r1 && c >= s.c0 && c <= s.c1; }

  // Краї клітинки з урахуванням ратуші: її північна сторона — дорога (R3).
  m.edges = function (map, r, c) {
    var cell = map.cells[r][c], e = T[cell.t].edges;
    if (cell.hall) return { N: 'road', E: e.E, S: e.S, W: e.W };
    return e;
  };

  // ── Фіксоване розташування (R2) ──
  m.fixed = function (rand) {
    var cells = [];
    for (var r = 0; r < N; r++) {
      var row = [];
      for (var c = 0; c < N; c++) {
        var t = 'ground';
        if (isFrame(r, c)) t = rand && rand() < 0.5 ? 'forestB' : 'forestA';
        row.push({ t: t, alt: false });
      }
      cells.push(row);
    }
    for (c = 0; c < N; c++) cells[M.riverRow][c].t = 'river';
    for (r = 0; r < M.townHall[0]; r++) cells[r][M.roadCol].t = r === M.riverRow ? 'bridge' : 'roadStraight';
    cells[M.townHall[0]][M.townHall[1]].hall = true;
    return { cells: cells, noMountains: true };   // без оздоблення гір немає — перевірку шахти пропускаємо
  };

  // Клітинки, які оздоблення не чіпає: рамка, річка, дорога, міська площа з кільцем стіни.
  function reserved(r, c) {
    return isFrame(r, c) || r === M.riverRow || c === M.roadCol || inSquare(r, c);
  }
  function hallDist(r, c) { return Math.max(Math.abs(r - M.townHall[0]), Math.abs(c - M.townHall[1])); }

  function decorate(map, rand) {
    var D = M.decor, cells = map.cells;
    map.noMountains = false;
    function free(r, c) { return r > 0 && c > 0 && r < N - 1 && c < N - 1 && !reserved(r, c) && cells[r][c].t === 'ground'; }
    function pick(filter) {
      var list = [];
      for (var r = 1; r < N - 1; r++) for (var c = 1; c < N - 1; c++) if (free(r, c) && filter(r, c)) list.push([r, c]);
      return list.length ? list[Math.floor(rand() * list.length)] : null;
    }
    function grow(start, size, type, filter) {
      var placed = [start]; cells[start[0]][start[1]].t = type;
      for (var guard = 0; placed.length < size && guard < 40; guard++) {
        var from = placed[Math.floor(rand() * placed.length)], d = DIRS['NESW'[Math.floor(rand() * 4)]];
        var r = from[0] + d[0], c = from[1] + d[1];
        if (free(r, c) && filter(r, c)) { cells[r][c].t = type; placed.push([r, c]); }
      }
    }
    var i, n, p;
    // ліс подалі від центру
    n = between(rand, D.forestClumps);
    for (i = 0; i < n; i++) {
      var ok = function (r, c) { return hallDist(r, c) >= D.forestMinDist; };
      p = pick(ok);
      if (p) grow(p, between(rand, D.forestSize), rand() < 0.5 ? 'forestA' : 'forestB', ok);
    }
    // гори біля річки
    n = between(rand, D.mountainClusters);
    for (i = 0; i < n; i++) {
      var nearRiver = function (r) { return D.mountainRows.indexOf(r) >= 0; };
      p = pick(function (r) { return r === M.riverRow + 1; });
      if (p) grow(p, between(rand, D.mountainSize), 'mountain', nearRiver);
    }
    // болото лише поруч із річкою
    n = between(rand, D.marsh);
    for (i = 0; i < n; i++) {
      p = pick(function (r) { return D.marshRows.indexOf(r) >= 0; });
      if (p) cells[p[0]][p[1]].t = 'marsh';
    }
    // рідкісні руїни
    n = between(rand, D.ruins);
    for (i = 0; i < n; i++) {
      p = pick(function (r, c) { return hallDist(r, c) >= D.ruinsMinDist; });
      if (p) cells[p[0]][p[1]].t = 'ruins';
    }
    // Невеликі відрізані «кишені» землі заростають лісом; великі лишаються — тоді перевірка відкине seed.
    var seen = reach(map), pocket = [];
    for (var pr = 1; pr < N - 1; pr++) for (var pc = 1; pc < N - 1; pc++) {
      var pt = T[cells[pr][pc].t];
      if (!seen[pr][pc] && (pt.buildable || pt.passable) && !pt.road) pocket.push([pr, pc]);
    }
    if (pocket.length <= D.maxPocket) pocket.forEach(function (q) { cells[q[0]][q[1]].t = 'forestA'; });
    // запасні варіанти малюнків
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) cells[r][c].alt = !!T[cells[r][c].t].alt && rand() < D.altChance;
  }

  // ── Генерація ──
  // Пробує seed, seed+1, … ; після maxTries невдач — фіксоване розташування без оздоблення.
  m.generate = function (seed, log) {
    for (var k = 0; k < M.maxTries; k++) {
      var s = (seed + k) >>> 0, rand = rng(s * 2654435761 + 1);
      var map = m.fixed(rand);
      decorate(map, rand);
      var v = m.validate(map);
      if (v.ok) { map.seed = s; map.tries = k + 1; map.fallback = false; return map; }
    }
    var fb = m.fixed(null);
    fb.seed = seed; fb.tries = M.maxTries; fb.fallback = true;
    (log || (typeof console !== 'undefined' ? console.warn.bind(console) : function () {}))('GADJEROS: карта з seed ' + seed + ' не пройшла перевірку ' + M.maxTries + ' разів, взято фіксоване розташування');
    return fb;
  };

  // ── Перевірки ──
  m.validate = function (map, buildings) {
    var errors = [], cells = map.cells, r, c;
    function err(msg) { if (errors.length < 20) errors.push(msg); }

    // 0. заборонені клітинки
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) {
      var def = T[cells[r][c].t];
      if (!def) err('невідома клітинка ' + cells[r][c].t + ' на ' + r + ',' + c);
      else if (def.disabled) err('вимкнена клітинка ' + cells[r][c].t + ' на ' + r + ',' + c);
    }
    if (errors.length) return { ok: false, errors: errors };

    // 1. сусідні краї збігаються
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) {
      var e = m.edges(map, r, c);
      if (c + 1 < N && e.E !== m.edges(map, r, c + 1).W) err('край ' + r + ',' + c + ' E≠W');
      if (r + 1 < N && e.S !== m.edges(map, r + 1, c).N) err('край ' + r + ',' + c + ' S≠N');
    }

    // 2. рамка: ліс скрізь, крім трьох винятків R1
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) {
      if (!isFrame(r, c)) continue;
      var t = cells[r][c].t;
      if (isException(r, c)) { if (C.FOREST_TILES.indexOf(t) >= 0) err('прохід ' + r + ',' + c + ' закрито лісом'); }
      else if (C.FOREST_TILES.indexOf(t) < 0) err('дірка в рамці ' + r + ',' + c);
    }

    // 3. річка — один неперервний шлях від західного до східного краю
    var river = followPath(map, [M.riverRow, 0], 'W', 'river', [M.riverRow, N - 1]);
    if (!river.ok) err('річка: ' + river.why);
    var riverCells = 0;
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) if (T[cells[r][c].t].river) riverCells++;
    if (river.ok && river.len !== riverCells) err('річка має відгалуження');

    // 4. дорога — один неперервний шлях від ратуші до (0,6)
    var hall = M.townHall;
    var road = followPath(map, [hall[0] - 1, hall[1]], 'S', 'road', [0, M.roadCol]);
    if (!road.ok) err('дорога: ' + road.why);
    var roadCells = 0;
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) if (T[cells[r][c].t].road) roadCells++;
    if (road.ok && road.len !== roadCells) err('дорога має відгалуження');

    // 5. кожна будівельна ділянка досяжна від ратуші
    var seen = reach(map);
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) {
      if (T[cells[r][c].t].buildable && !seen[r][c]) err('недосяжна ділянка ' + r + ',' + c);
    }

    // 6. є хоч одна будівельна ділянка поруч із горою (для шахт)
    var mineSite = false;
    for (r = 0; r < N && !mineSite; r++) for (c = 0; c < N && !mineSite; c++) {
      if (!T[cells[r][c].t].buildable || !seen[r][c]) continue;
      mineSite = Object.keys(DIRS).some(function (k) {
        var rr = r + DIRS[k][0], cc = c + DIRS[k][1];
        return rr >= 0 && cc >= 0 && rr < N && cc < N && cells[rr][cc].t === 'mountain';
      });
    }
    if (!mineSite && !map.noMountains) err('немає місця для шахти біля гори');

    // 7. будівлі лише на дозволених клітинках
    (buildings || []).forEach(function (b) {
      var def = T[cells[b.r][b.c].t];
      if (!def.buildable) err(b.type + ' стоїть на «' + def.name + '» ' + b.r + ',' + b.c);
    });

    return { ok: errors.length === 0, errors: errors };
  };

  // Іти від клітинки start, увійшовши з боку `from`, по краях типу kind, доки не дійдемо до end.
  function followPath(map, start, from, kind, end) {
    var r = start[0], c = start[1], len = 0, guard = 0;
    while (guard++ < N * N) {
      if (r < 0 || c < 0 || r >= N || c >= N) return { ok: false, why: 'вийшла за карту' };
      var e = m.edges(map, r, c);
      if (e[from] !== kind) return { ok: false, why: 'розрив біля ' + r + ',' + c };
      len++;
      var outs = Object.keys(DIRS).filter(function (d) { return d !== from && e[d] === kind; });
      if (r === end[0] && c === end[1]) return { ok: true, len: len };
      if (outs.length !== 1) return { ok: false, why: (outs.length ? 'розгалуження' : 'глухий кут') + ' на ' + r + ',' + c };
      var d = DIRS[outs[0]];
      from = OPP[outs[0]]; r += d[0]; c += d[1];
    }
    return { ok: false, why: 'зациклення' };
  }

  // Заливка від ратуші по прохідних клітинках (ліс, гори й вода — непрохідні; міст і дорога — прохідні).
  function reach(map) {
    var seen = [], r, c;
    for (r = 0; r < N; r++) { seen.push([]); for (c = 0; c < N; c++) seen[r].push(false); }
    var q = [M.townHall.slice()];
    seen[M.townHall[0]][M.townHall[1]] = true;
    while (q.length) {
      var p = q.shift();
      Object.keys(DIRS).forEach(function (k) {
        var rr = p[0] + DIRS[k][0], cc = p[1] + DIRS[k][1];
        if (rr < 0 || cc < 0 || rr >= N || cc >= N || seen[rr][cc]) return;
        var def = T[map.cells[rr][cc].t];
        if (!def.passable && !def.buildable) return;
        seen[rr][cc] = true; q.push([rr, cc]);
      });
    }
    return seen;
  }
  m.reach = reach;
})(globalThis.GJ = globalThis.GJ || {});
