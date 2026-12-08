/* GADJEROS — генератор карти «Жива планета» 96 × 96 лише з наявних клітинок (assets/city).
   Один вихід: GJ.generatePlanet(seed) → сітка 96 × 96, кожна клітинка { t: тип з C.TILES, v: варіант малюнка }.
   Детерміновано: той самий seed — та сама карта. Порядок: місто й дороги → річка й мости → озеро → руїни →
   гори з пагорбами → лісове кільце й лісові плями → рілля → трава. Пізніші кроки не чіпають «закріплених» клітинок. */
(function (G) {
  'use strict';
  var C = G.CITY, M = C.MAP, P = M.planet, T = C.TILES, N = M.size;
  var HALL = M.townHall, ROAD = M.roadCol, SQ = M.square;
  var D4 = [[-1, 0], [0, 1], [1, 0], [0, -1]];

  function rng(seed) {
    var s = ((seed >>> 0) * 2654435761 + 0x9e3779b9) >>> 0 || 1;
    var f = function () { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    for (var i = 0; i < 8; i++) f();
    return f;
  }
  function between(rand, a) { return a[0] + Math.floor(rand() * (a[1] - a[0] + 1)); }
  function cheb(a, b, c, d) { return Math.max(Math.abs(a - c), Math.abs(b - d)); }
  function inside(r, c) { return r >= 0 && c >= 0 && r < N && c < N; }

  // Плавний шум: випадкові значення у вузлах ґратки з кроком cell, згладжена білінійна інтерполяція; кілька октав.
  function octave(rand, cell) {
    var g = Math.ceil(N / cell) + 2, v = [];
    for (var i = 0; i < g * g; i++) v.push(rand());
    var sm = function (t) { return t * t * (3 - 2 * t); };
    return function (r, c) {
      var x = c / cell, y = r / cell, ix = Math.floor(x), iy = Math.floor(y), fx = sm(x - ix), fy = sm(y - iy);
      var a = v[iy * g + ix], b = v[iy * g + ix + 1], d = v[(iy + 1) * g + ix], e = v[(iy + 1) * g + ix + 1];
      return (a + (b - a) * fx) + ((d + (e - d) * fx) - (a + (b - a) * fx)) * fy;
    };
  }
  function field(rand, cells) {
    var os = cells.map(function (cl) { return octave(rand, cl); });
    var grid = [];
    for (var r = 0; r < N; r++) {
      var row = [];
      for (var c = 0; c < N; c++) {
        var s = 0, w = 0;
        for (var k = 0; k < os.length; k++) { var wt = 1 / (k + 1); s += os[k](r, c) * wt; w += wt; }
        row.push(s / w);
      }
      grid.push(row);
    }
    // розтягнути до 0…1, щоб пороги не залежали від seed
    var lo = 1, hi = 0;
    grid.forEach(function (row) { row.forEach(function (x) { lo = Math.min(lo, x); hi = Math.max(hi, x); }); });
    return grid.map(function (row) { return row.map(function (x) { return (x - lo) / ((hi - lo) || 1); }); });
  }

  G.generatePlanet = function (seed) {
    var rand = rng(seed);
    var H = field(rand, [22, 9]), W = field(rand, [16, 7]), RING = field(rand, [7]);
    var t = [], lock = [], r, c, k;
    for (r = 0; r < N; r++) { t.push(new Array(N).fill('grass')); lock.push(new Array(N).fill(false)); }
    function set(rr, cc, type) { t[rr][cc] = type; lock[rr][cc] = true; }
    function free(rr, cc) { return inside(rr, cc) && !lock[rr][cc]; }

    // ── 1. Місто: площа з кільцем стіни й смугою трави довкола ──
    for (r = SQ.r0 - 2; r <= SQ.r1 + 2; r++) for (c = SQ.c0 - 2; c <= SQ.c1 + 2; c++) set(r, c, 'grass');

    // ── 2. Головна дорога: від ратуші через ворота на північ; на першому рядку — поворот на схід ──
    var rows = P.roadRows.map(function (a) { return between(rand, a); });
    for (r = rows[0]; r < HALL[0]; r++) set(r, ROAD, 'roadNS');
    set(rows[0], ROAD, 'roadCorner');
    for (k = 1; k < rows.length; k++) set(rows[k], ROAD, 'crossroads');

    // ── 3. Річка: від верхнього краю (r = 0) до нижнього (r = N−1), сходинками за течією ──
    // У кожному рядку r річка займає колонки from[r]…to[r]; наступний рядок починається з to[r].
    // Біля кожної дороги (рядок дороги ± 1) річка йде прямо, тож міст стоїть на прямій ділянці.
    var cs = between(rand, P.riverStart), ce = between(rand, P.riverEnd), budget = ce - cs;
    var fixed = {};
    rows.forEach(function (rr) { fixed[rr - 1] = fixed[rr] = fixed[rr + 1] = true; });
    var open = [];
    for (r = 0; r < N; r++) if (!fixed[r]) open.push(r);
    var jogs = Math.min(open.length, between(rand, P.riverJogs)), picked = [];
    while (picked.length < jogs) {
      var pr = open[Math.floor(rand() * open.length)];
      if (picked.indexOf(pr) < 0) picked.push(pr);
    }
    picked.sort(function (x, y) { return x - y; });
    var parts = picked.map(function () { return 1; }), left = budget - picked.length;
    while (left > 0) { parts[Math.floor(rand() * parts.length)]++; left--; }
    var from = [], to = [], col = cs;
    for (r = 0; r < N; r++) {
      from.push(col);
      var j = picked.indexOf(r);
      if (j >= 0) col += parts[j];
      to.push(col);
    }
    var river = [];
    for (r = 0; r < N; r++) {
      if (from[r] === to[r]) { set(r, from[r], 'riverNS'); river.push([r, from[r]]); continue; }
      for (c = from[r]; c <= to[r]; c++) {
        set(r, c, c === from[r] ? 'riverNE' : c === to[r] ? 'riverWS' : 'riverEW');
        river.push([r, c]);
      }
    }
    // ── Гілки доріг: кожна йде на схід через річку (міст) ──
    // Рядок 0 і 2 виходять за край карти; інші за річкою переходять у стежку (трава зі стежкою).
    // На захід: рядок 1 — бруківка до руїн з вогнищем, рядок 3 — до руїн з аркою, рядок 2 — за край, рядок 4 — стежка.
    var ruinsAt = [];
    rows.forEach(function (rr, i) {
      var endC = i === 0 || i === 2 ? N - 1 : Math.min(N - 8, from[rr] + between(rand, P.eastTail));
      for (c = ROAD + 1; c <= endC; c++) set(rr, c, c === from[rr] ? 'bridgeEW' : 'roadEW');
      if (endC < N - 1) set(rr, endC + 1, 'pathGrass');
      if (i === 0) return;
      if (i === 2) { for (c = 0; c < ROAD; c++) set(rr, c, 'roadEW'); return; }
      var L = between(rand, P.westArm);
      for (c = ROAD - 1; c >= ROAD - L; c--) set(rr, c, 'roadEW');
      if (i === 1 || i === 3) {
        set(rr, ROAD - L - 1, 'cobbleEW'); set(rr, ROAD - L - 2, 'cobbleEW');
        set(rr, ROAD - L - 3, i === 1 ? 'ruinsFire' : 'ruinsArch');
        ruinsAt.push([rr, ROAD - L - 3]);
      } else set(rr, ROAD - L - 1, 'pathGrass');
    });
    function riverDist(rr, cc) {
      var best = 99;
      for (var i = 0; i < river.length; i++) best = Math.min(best, cheb(rr, cc, river[i][0], river[i][1]));
      return best;
    }

    // ── 4. Озеро: у низині біля річки, не торкається її; мілина, береги, болото ──
    var lh = between(rand, P.lake.rows), lw = between(rand, P.lake.cols), lake = null, bestScore = 9;
    for (r = 8; r + lh + 8 < N; r++) for (c = 8; c + lw + 8 < N; c++) {
      var ok = true;
      for (var a = r - 3; a <= r + lh + 2 && ok; a++) for (var b = c - 3; b <= c + lw + 2 && ok; b++) if (!free(a, b)) ok = false;
      if (!ok) continue;
      var d = riverDist(r + (lh >> 1), c + (lw >> 1)) - Math.max(lh, lw) / 2;
      if (d < 4 || d > 9) continue;
      var score = H[r + (lh >> 1)][c + (lw >> 1)] + rand() * 0.15;
      if (score < bestScore) { bestScore = score; lake = [r, c]; }
    }
    if (lake) {
      var r0 = lake[0], c0 = lake[1], r1 = r0 + lh - 1, c1 = c0 + lw - 1;
      for (r = r0 - 2; r <= r1 + 2; r++) for (c = c0 - 2; c <= c1 + 2; c++) {
        var ring2 = r < r0 - 1 || r > r1 + 1 || c < c0 - 1 || c > c1 + 1;
        if (!ring2 || rand() < 0.65) set(r, c, 'marsh');
      }
      for (r = r0; r <= r1; r++) for (c = c0; c <= c1; c++) set(r, c, 'lake');
      set(r0, c0, 'lakeCorner');
      for (c = c0 + 1; c <= c1; c++) set(r0 - 1, c, 'shoreS');
      for (r = r0 + 1; r <= r1; r++) set(r, c0 - 1, 'shoreE');
    }

    // ── 5. Руїни стоять на відкритій землі: довкола — трава ──
    ruinsAt.forEach(function (p0) {
      for (var a2 = -1; a2 <= 1; a2++) for (var b2 = -1; b2 <= 1; b2++) if (free(p0[0] + a2, p0[1] + b2)) set(p0[0] + a2, p0[1] + b2, 'grass');
    });

    // Відстань до найближчої закріпленої клітинки (Чебишев) — для гір.
    var clear = [], q = [];
    for (r = 0; r < N; r++) { clear.push(new Array(N).fill(99)); for (c = 0; c < N; c++) if (lock[r][c]) { clear[r][c] = 0; q.push([r, c]); } }
    for (var qi = 0; qi < q.length; qi++) {
      var p = q[qi];
      for (var a3 = -1; a3 <= 1; a3++) for (var b3 = -1; b3 <= 1; b3++) {
        var y = p[0] + a3, x = p[1] + b3;
        if (inside(y, x) && clear[y][x] > clear[p[0]][p[1]] + 1) { clear[y][x] = clear[p[0]][p[1]] + 1; q.push([y, x]); }
      }
    }
    function edgeDepth(rr, cc) { return Math.min(rr, cc, N - 1 - rr, N - 1 - cc); }

    // ── 6. Гори: 2–3 скупчення (одне неподалік міста — для шахт), сніг на вершинах, пагорби довкола ──
    var nm = between(rand, P.mountains), centres = [];
    for (k = 0; k < nm; k++) {
      var rad = between(rand, P.mountainRadius), cand = [], need = rad + 1;
      for (; need >= 2 && !cand.length; need--) {
        for (r = 9; r < N - 9; r++) for (c = 9; c < N - 9; c++) {
          if (clear[r][c] < need) continue;
          var dh = cheb(r, c, HALL[0], HALL[1]);
          if (k === 0 ? (dh < 13 || dh > 26) : dh < 20) continue;
          if (centres.some(function (m) { return cheb(r, c, m[0], m[1]) < 20; })) continue;
          cand.push([r, c]);
        }
      }
      if (cand.length) { var ce2 = cand[Math.floor(rand() * cand.length)]; centres.push([ce2[0], ce2[1], rad]); }
    }
    var mval = [];
    for (r = 0; r < N; r++) {
      mval.push(new Array(N).fill(-99));
      for (c = 0; c < N; c++) centres.forEach(function (m) {
        var dist = Math.sqrt((r - m[0]) * (r - m[0]) + (c - m[1]) * (c - m[1]));
        mval[r][c] = Math.max(mval[r][c], m[2] - dist + (H[r][c] - 0.5) * 3);
      });
    }
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) {
      if (!free(r, c) || edgeDepth(r, c) <= P.forestRing[1]) continue;   // лісове кільце лишається цілим
      var mv = mval[r][c];
      if (mv > 0 && clear[r][c] >= 2) set(r, c, mv > centresR(r, c) * 0.55 && (r + c) % 2 === 0 ? 'peak' : 'mountain');   // сніг на вершині, упереміж зі скелями
      else if (mv > -2) set(r, c, 'hill');
    }
    function centresR(rr, cc) {
      var best = null;
      centres.forEach(function (m) { if (!best || cheb(rr, cc, m[0], m[1]) < cheb(rr, cc, best[0], best[1])) best = m; });
      return best ? best[2] : 1;
    }

    // ── 7. Ліс: кільце 4–6 клітинок уздовж краю з нерівною глибиною; плями там, де волого ──
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) {
      if (!free(r, c)) continue;
      var thick = P.forestRing[0] + Math.min(P.forestRing[1] - P.forestRing[0], Math.floor(RING[r][c] * (P.forestRing[1] - P.forestRing[0] + 1)));
      if (edgeDepth(r, c) < thick) t[r][c] = 'forest';
      else if (W[r][c] > P.forestWet) t[r][c] = 'forest';
      else if (W[r][c] < P.farmDry && H[r][c] < P.farmLow) t[r][c] = 'farm';
      else {
        var x2 = rand();
        t[r][c] = x2 < P.meadow ? 'meadow' : x2 < P.meadow + P.pathGrass ? 'pathGrass' : 'grass';
      }
    }
    // Біля річки — трав'янистий берег (сама клітинка річки має кам'янистий берег), без лісу й ріллі.
    river.forEach(function (p2) {
      for (var a4 = -1; a4 <= 1; a4++) for (var b4 = -1; b4 <= 1; b4++) {
        var y2 = p2[0] + a4, x3 = p2[1] + b4;
        if (free(y2, x3) && (T[t[y2][x3]].forest || t[y2][x3] === 'farm')) t[y2][x3] = 'grass';
      }
    });
    // Узлісся: лісова клітинка поруч із відкритою землею — інколи «ліс з краєм», щоб перехід був м'якшим.
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) {
      if (t[r][c] !== 'forest' || lock[r][c]) continue;
      var edge = D4.some(function (d2) { var y3 = r + d2[0], x4 = c + d2[1]; return inside(y3, x4) && !T[t[y3][x4]].forest && !T[t[y3][x4]].road; });
      if (edge && rand() < 0.5) t[r][c] = 'forestEdge';
    }

    // ── 8. Без закритих кишень: прохідна клітинка, до якої не дійти від входу, стає горою ──
    var seen = reach(t);
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) if (T[t[r][c]].passable && !seen[r][c]) t[r][c] = 'mountain';

    // ── 9. Варіанти малюнків: жоден варіант не повторюється тричі поспіль ні в рядку, ні в стовпці ──
    // Парність варіанта = (ar[r] + bc[c]) mod 2, де ar і bc — випадкові послідовності без трьох однакових поспіль:
    // так у кожному рядку парність повторює bc, у кожному стовпці — ar, і трійок не буває за побудовою.
    function seq() {
      var q2 = [];
      for (var i = 0; i < N; i++) q2.push(i >= 2 && q2[i - 1] === q2[i - 2] ? 1 - q2[i - 1] : rand() < 0.5 ? 0 : 1);
      return q2;
    }
    var ar = seq(), bc = seq(), out = [];
    for (r = 0; r < N; r++) {
      var row = [];
      for (c = 0; c < N; c++) {
        var n = T[t[r][c]].art.length, par = (ar[r] + bc[c]) % 2, v = 0;
        if (n > 1) { var extra = Math.floor((n - 1 - par) / 2); v = par + 2 * Math.floor(rand() * (extra + 1)); }
        row.push({ t: t[r][c], v: v });
      }
      out.push(row);
    }
    out[HALL[0]][HALL[1]].hall = true;
    return out;
  };

  // Досяжність від входу (ворота міста) по прохідних клітинках, 4 сусіди. Приймає сітку типів або клітинок.
  function reach(grid) {
    var seen = [], q = [M.entrance], i, r, c;
    for (r = 0; r < N; r++) seen.push(new Array(N).fill(false));
    var typ = function (y, x) { var v = grid[y][x]; return typeof v === 'string' ? v : v.t; };
    seen[M.entrance[0]][M.entrance[1]] = true;
    for (i = 0; i < q.length; i++) {
      for (var d = 0; d < 4; d++) {
        r = q[i][0] + D4[d][0]; c = q[i][1] + D4[d][1];
        if (inside(r, c) && !seen[r][c] && T[typ(r, c)].passable) { seen[r][c] = true; q.push([r, c]); }
      }
    }
    return seen;
  }
  G.generatePlanet.reach = reach;
})(globalThis.GJ = globalThis.GJ || {});
