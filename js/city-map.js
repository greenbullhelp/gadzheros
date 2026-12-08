/* GADJEROS — карта міста: обгортка над генератором «Жива планета» (js/planet-map.js) і перевірки карти.
   generate(seed) → { cells, seed }; validate(map, buildings) → { ok, errors }; reach(map) — досяжність від входу. */
(function (G) {
  'use strict';
  var C = G.CITY, M = C.MAP, T = C.TILES, N = M.size;
  var m = G.cityMap = {};
  var DIRS = { N: [-1, 0], E: [0, 1], S: [1, 0], W: [0, -1] };
  var OPP = { N: 'S', E: 'W', S: 'N', W: 'E' };

  // Куди веде дорога з клітинки (сторони з дорогою) і куди тече річка. Перевірено на складених малюнках.
  var ROADS = { roadNS: 'NS', roadEW: 'EW', roadCorner: 'ES', crossroads: 'NESW', cobbleNS: 'NS', cobbleEW: 'EW', bridgeNS: 'NS', bridgeEW: 'EW' };
  var RIVERS = { riverNS: 'NS', riverEW: 'WE', riverNE: 'NE', riverWS: 'WS', bridgeEW: 'NS', bridgeNS: 'WE' };
  m.ROAD_SIDES = ROADS;
  m.RIVER_SIDES = RIVERS;

  m.generate = function (seed) {
    return { cells: G.generatePlanet(seed >>> 0), seed: seed >>> 0 };
  };
  m.reach = function (map) { return G.generatePlanet.reach(map.cells); };

  function inside(r, c) { return r >= 0 && c >= 0 && r < N && c < N; }

  m.validate = function (map, buildings) {
    var errors = [], cells = map.cells, r, c;
    function err(msg) { if (errors.length < 30) errors.push(msg); }
    if (!cells || cells.length !== N || cells.some(function (row) { return row.length !== N; })) return { ok: false, errors: ['розмір не ' + N + ' × ' + N] };
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) {
      var def = T[cells[r][c].t];
      if (!def) err('невідома клітинка ' + cells[r][c].t + ' на ' + r + ',' + c);
      else if (!def.art[cells[r][c].v]) err('немає варіанта ' + cells[r][c].v + ' для ' + cells[r][c].t);
    }
    if (errors.length) return { ok: false, errors: errors };
    function t(rr, cc) { return T[cells[rr][cc].t]; }

    // 1. кожна прохідна клітинка досяжна від входу; гори непрохідні
    var seen = m.reach(map);
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) {
      if (t(r, c).passable && !seen[r][c]) err('недосяжна клітинка ' + r + ',' + c);
      if (t(r, c).mountain && (t(r, c).passable || t(r, c).road)) err('гора прохідна ' + r + ',' + c);
    }

    // 2. дороги: кожна сторона з дорогою веде до сусідньої дороги з відповідною стороною, за край карти,
    //    до руїн, стежки чи ратуші; у воду дорога заходить лише мостом
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) {
      var sides = ROADS[cells[r][c].t];
      if (!sides) continue;
      Object.keys(DIRS).forEach(function (d) {
        var rr = r + DIRS[d][0], cc = c + DIRS[d][1];
        if (!inside(rr, cc)) return;
        var nt = t(rr, cc), ns = ROADS[cells[rr][cc].t] || '';
        if (nt.water && !t(r, c).bridge) err('дорога торкається води ' + r + ',' + c);
        if (sides.indexOf(d) < 0) { if (ns.indexOf(OPP[d]) >= 0) err('дорога впирається боком ' + rr + ',' + cc + ' → ' + r + ',' + c); return; }
        if (ns) { if (ns.indexOf(OPP[d]) < 0) err('дороги не стикуються ' + r + ',' + c + ' ' + d); return; }
        if (!nt.ruins && cells[rr][cc].t !== 'pathGrass' && !cells[rr][cc].hall) err('дорога обривається ' + r + ',' + c + ' ' + d);
      });
    }
    var bridges = 0;
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) if (t(r, c).bridge) bridges++;
    if (bridges < 5) err('мостів ' + bridges + ' < 5');

    // 3. річка: одна, від верхнього краю до нижнього, без розривів і відгалужень
    var start = -1;
    for (c = 0; c < N; c++) if (RIVERS[cells[0][c].t] && RIVERS[cells[0][c].t].indexOf('N') >= 0) start = c;
    if (start < 0) err('річка не починається з верхнього краю');
    else {
      var riverLen = 0, riverCells = 0, from = 'N';
      r = 0; c = start;
      for (var guard = 0; guard < N * N; guard++) {
        var rs = RIVERS[cells[r][c].t];
        if (!rs || rs.indexOf(from) < 0) { err('розрив річки біля ' + r + ',' + c); break; }
        riverLen++;
        var out = rs.replace(from, '');
        var nr = r + DIRS[out][0], nc = c + DIRS[out][1];
        if (!inside(nr, nc)) { if (out !== 'S' || r !== N - 1) err('річка виходить не на нижньому краї'); break; }
        from = OPP[out]; r = nr; c = nc;
      }
      for (r = 0; r < N; r++) for (c = 0; c < N; c++) if (RIVERS[cells[r][c].t]) riverCells++;
      if (riverLen !== riverCells) err('річка має відгалуження або зайві клітинки');
    }

    // 4. озеро не торкається річки (навіть навскіс)
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) {
      if (!t(r, c).lake) continue;
      for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) {
        if (inside(r + a, c + b) && (t(r + a, c + b).river || t(r + a, c + b).bridge)) err('озеро торкається річки ' + r + ',' + c);
      }
    }

    // 5. є місце для шахти: будівельна клітинка поруч із горою
    var mine = false;
    for (r = 0; r < N && !mine; r++) for (c = 0; c < N && !mine; c++) {
      if (!t(r, c).buildable) continue;
      mine = Object.keys(DIRS).some(function (d) { var rr = r + DIRS[d][0], cc = c + DIRS[d][1]; return inside(rr, cc) && t(rr, cc).mountain; });
    }
    if (!mine) err('немає місця для шахти біля гори');

    // 6. будівлі лише на дозволених клітинках (ратуша й стіни — на траві міської площі)
    (buildings || []).forEach(function (bd) {
      var def2 = t(bd.r, bd.c);
      if (!def2.buildable) err(bd.type + ' стоїть на «' + def2.name + '» ' + bd.r + ',' + bd.c);
    });
    return { ok: errors.length === 0, errors: errors };
  };
})(globalThis.GJ = globalThis.GJ || {});
