/* GADJEROS — світ навколо міста: туман війни, загони (розвідник, загін), шляхи A*, табори ворогів, журнал.
   Без DOM. Час (`now`, мс) передається всюди: позиція загону рахується з мітки старту, тож рух іде й при закритій грі. */
(function (G) {
  'use strict';
  var C = G.CITY, M = C.MAP, T = C.TILES, U = C.UNITS, K = C.CAMPS, N = M.size;
  var HOUR = 3600000;
  var DIRS = [[-1, 0], [0, 1], [1, 0], [0, -1]];
  var w = G.cityWorld = {};

  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  function cheb(a, b, c, d) { return Math.max(Math.abs(a - c), Math.abs(b - d)); }
  function hall() { return M.townHall; }

  // ── Журнал ──
  w.log = function (state, at, kind, text, extra) {
    var e = { at: at, kind: kind, text: text };
    if (extra) Object.keys(extra).forEach(function (k) { e[k] = extra[k]; });
    state.log.push(e);
    if (state.log.length > C.LOG_MAX) state.log.splice(0, state.log.length - C.LOG_MAX);
    return e;
  };

  // ── Туман ──
  w.isRevealed = function (state, r, c) { return G.city.inBounds(r, c) && state.fog.charAt(r * N + c) === '1'; };
  // Відкрити квадрат радіуса rad навколо (r,c). Повертає, скільки клітинок відкрилось уперше.
  w.reveal = function (state, r, c, rad) {
    var f = state.fog.split(''), n = 0;
    for (var rr = r - rad; rr <= r + rad; rr++) for (var cc = c - rad; cc <= c + rad; cc++) {
      if (!G.city.inBounds(rr, cc)) continue;
      var i = rr * N + cc;
      if (f[i] !== '1') { f[i] = '1'; n++; }
    }
    if (n) state.fog = f.join('');
    return n;
  };
  w.revealedCount = function (state) { return state.fog.split('1').length - 1; };

  // Що видно на старті: околиці ратуші й найближча дорога на схід до мосту (щоб одразу було видно річку).
  // Повертає, скільки клітинок відкрилось уперше; повторний виклик нічого не змінює.
  w.revealStart = function (state) {
    var h = hall(), F = C.FOG, n = w.reveal(state, h[0], h[1], M.squareHalf + F.startRadius);
    n += w.reveal(state, h[0], h[1], F.startView || 0);
    var cells = state.map && state.map.cells, T = C.TILES;
    if (!cells || !F.roadView) return n;
    var row = -1;
    for (var r = h[0] - 1; r >= 0 && row < 0; r--) if (cells[r][h[1]].t === 'crossroads') row = r;
    if (row < 0) return n;
    var after = -1;
    for (var c = h[1]; c < N; c++) {
      var t = T[cells[row][c].t];
      if (!t.road && after < 0) break;
      n += w.reveal(state, row, c, F.roadView);
      if (t.bridge) after = 3;
      if (after >= 0 && after-- === 0) break;
    }
    return n;
  };

  // ── Початок світу (для нового міста й після міграції) ──
  w.init = function (state, now) {
    state.fog = new Array(N * N + 1).join('0');
    w.revealStart(state);
    state.units = []; state.camps = []; state.log = state.log || [];
    state.nextUnitId = 1; state.campSerial = 0; state.battle = null;
    for (var i = 0; i < K.initial; i++) w.spawnCamp(state, now);
    state.nextCampAt = now + K.intervalHours * HOUR;
  };

  // ── Прохідність для загонів (M1, M4) ──
  // Гори, вода, річка й рамка — непрохідні (ліс тепер прохідний); болото — повільне; будівлі й стіни займають клітинку (крім ратуші — там дім загонів).
  w.walkable = function (state, r, c) {
    if (!G.city.inBounds(r, c) || G.city.isFrame(r, c)) return false;
    var t = T[state.map.cells[r][c].t];
    if (!t.passable && !t.buildable) return false;
    var b = G.city.at(state, r, c);
    return !b || b.type === 'town_hall';
  };
  w.stepCost = function (state, r, c) { return state.map.cells[r][c].t === 'marsh' ? C.MARSH_FACTOR : 1; };

  // A* на сітці (4 сусіди). Повертає шлях [[r,c], …] від from до to включно або null.
  w.findPath = function (state, from, to) {
    if (!w.walkable(state, to[0], to[1])) return null;
    var key = function (r, c) { return r * N + c; };
    var start = key(from[0], from[1]), goal = key(to[0], to[1]);
    var g = {}, came = {}, closed = {};
    var h = function (k) { return Math.abs(Math.floor(k / N) - to[0]) + Math.abs(k % N - to[1]); };
    // Двійкова купа за (f, ключ) — карта 96 × 96 завелика для лінійного пошуку в списку.
    var heap = [];
    function less(a, b) { return a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]); }
    function push(f, k) {
      heap.push([f, k]);
      for (var i = heap.length - 1; i > 0;) { var p = (i - 1) >> 1; if (!less(heap[i], heap[p])) break; var t = heap[i]; heap[i] = heap[p]; heap[p] = t; i = p; }
    }
    function pop() {
      var top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (var i = 0; ;) {
          var l = 2 * i + 1, r = l + 1, m = i;
          if (l < heap.length && less(heap[l], heap[m])) m = l;
          if (r < heap.length && less(heap[r], heap[m])) m = r;
          if (m === i) break;
          var t = heap[i]; heap[i] = heap[m]; heap[m] = t; i = m;
        }
      }
      return top;
    }
    g[start] = 0; push(h(start), start);
    while (heap.length) {
      var cur = pop()[1];
      if (closed[cur]) continue;
      if (cur === goal) {
        var path = [[Math.floor(cur / N), cur % N]];
        while (came[cur] != null) { cur = came[cur]; path.unshift([Math.floor(cur / N), cur % N]); }
        return path;
      }
      closed[cur] = true;
      var r = Math.floor(cur / N), c = cur % N;
      for (var d = 0; d < 4; d++) {
        var rr = r + DIRS[d][0], cc = c + DIRS[d][1], k = key(rr, cc);
        if (!G.city.inBounds(rr, cc) || closed[k] || !w.walkable(state, rr, cc)) continue;
        var ng = g[cur] + w.stepCost(state, rr, cc);
        if (g[k] == null || ng < g[k]) { g[k] = ng; came[k] = cur; push(ng + h(k), k); }
      }
    }
    return null;
  };

  // ── Загони ──
  w.unit = function (state, id) { return state.units.filter(function (u) { return u.id === id; })[0] || null; };
  w.unitPop = function (state) { return (state.units || []).reduce(function (a, u) { return a + U[u.type].pop; }, 0); };

  w.canTrain = function (state, type) {
    var def = U[type];
    if (!def) return { ok: false, reason: 'Невідомий загін' };
    if (!state.buildings.some(function (b) { return b.type === 'barracks'; })) return { ok: false, reason: 'Потрібна казарма' };
    if (G.city.population(state).free < def.pop) return { ok: false, reason: 'Бракує населення' };
    var lack = Object.keys(def.cost).filter(function (k) { return (state.stock[k] || 0) < def.cost[k]; });
    if (lack.length) return { ok: false, reason: 'Бракує: ' + lack.map(function (k) { return C.RESOURCE_NAMES[k].toLowerCase() + ' ' + Math.floor(state.stock[k] || 0) + '/' + def.cost[k]; }).join(', ') };
    return { ok: true, cost: def.cost };
  };
  w.train = function (state, type, now) {
    var chk = w.canTrain(state, type);
    if (!chk.ok) return chk;
    Object.keys(chk.cost).forEach(function (k) { state.stock[k] -= chk.cost[k]; });
    var u = { id: state.nextUnitId++, type: type, status: 'home', r: hall()[0], c: hall()[1], path: null, order: null };
    state.units.push(u);
    w.log(state, now, 'trained', U[type].name + ' №' + u.id + ' готовий у казармі', { unit: u.id });
    return { ok: true, unit: u };
  };

  // U2: вивести загін на карту — з'являється на клітинці ратуші.
  w.deploy = function (state, id, now) {
    var u = w.unit(state, id);
    if (!u) return { ok: false, reason: 'Загін не знайдено' };
    if (u.status !== 'home') return { ok: true, unit: u };
    u.status = 'idle'; u.r = hall()[0]; u.c = hall()[1]; u.path = null; u.order = null;
    w.log(state, now, 'deployed', U[u.type].name + ' №' + u.id + ' вийшов з міста', { unit: u.id });
    return { ok: true, unit: u };
  };

  function setPath(state, u, path, now, order) {
    var times = [0], t = 0, step = U[u.type].secPerPlot * 1000;
    for (var i = 1; i < path.length; i++) { t += step * w.stepCost(state, path[i][0], path[i][1]); times.push(t); }
    u.path = path; u.times = times; u.startAt = now; u.idx = 0; u.order = order;
    u.status = order.kind === 'home' ? 'returning' : order.kind === 'attack' ? 'attacking' : 'moving';
    u.battle = false;
    if (U[u.type].reveals) w.reveal(state, u.r, u.c, C.FOG.revealRadius);
  }

  // Наказ: рух на клітинку або атака табору (S2–S5). Новий наказ замінює старий.
  w.order = function (state, id, target, now) {
    var u = w.unit(state, id);
    if (!u) return { ok: false, reason: 'Загін не знайдено' };
    w.advance(state, now);
    var camp = w.campAt(state, target[0], target[1]);
    if (camp && !w.isRevealed(state, target[0], target[1])) camp = null;
    if (camp && !U[u.type].canAttack) return { ok: false, reason: 'Розвідник не атакує' };
    if (u.status === 'home') w.deploy(state, id, now);
    var path = w.findPath(state, [u.r, u.c], target);
    if (!path) return { ok: false, reason: 'Туди не пройти' };
    var isHome = target[0] === hall()[0] && target[1] === hall()[1];
    var order = camp ? { kind: 'attack', r: target[0], c: target[1], camp: camp.id } : { kind: isHome ? 'home' : 'move', r: target[0], c: target[1] };
    setPath(state, u, path, now, order);
    w.advance(state, now);
    return { ok: true, unit: u, order: order };
  };

  w.attack = function (state, id, campId, now) {
    var camp = state.camps.filter(function (k) { return k.id === campId; })[0];
    if (!camp) return { ok: false, reason: 'Табору вже немає' };
    return w.order(state, id, [camp.r, camp.c], now);
  };

  // S5: «Стоп» — лишається на поточній клітинці.
  w.stop = function (state, id, now) {
    var u = w.unit(state, id);
    if (!u) return { ok: false, reason: 'Загін не знайдено' };
    w.advance(state, now);
    if (u.status === 'home') return { ok: false, reason: 'Загін у місті' };
    u.path = null; u.order = null; u.status = 'idle'; u.battle = false;
    w.log(state, now, 'stopped', U[u.type].name + ' №' + u.id + ' зупинився на ' + u.r + ', ' + u.c, { unit: u.id });
    return { ok: true, unit: u };
  };

  // U3: «Додому».
  w.home = function (state, id, now) {
    var u = w.unit(state, id);
    if (!u) return { ok: false, reason: 'Загін не знайдено' };
    if (u.status === 'home') return { ok: true, unit: u };
    return w.order(state, id, hall().slice(), now);
  };

  // Позиція для малювання: дробова (між клітинками) на момент now. Стан не змінює.
  w.position = function (u, now) {
    if (!u.path) return { r: u.r, c: u.c };
    var dt = now - u.startAt, p = u.path, t = u.times, last = p.length - 1;
    if (dt <= 0) return { r: p[0][0], c: p[0][1] };
    if (dt >= t[last]) return { r: p[last][0], c: p[last][1] };
    for (var i = 1; i <= last; i++) {
      if (dt < t[i]) {
        var f = (dt - t[i - 1]) / (t[i] - t[i - 1]);
        return { r: p[i - 1][0] + (p[i][0] - p[i - 1][0]) * f, c: p[i - 1][1] + (p[i][1] - p[i - 1][1]) * f };
      }
    }
    return { r: p[last][0], c: p[last][1] };
  };

  // Просунути всі загони до моменту now: кроки, відкриття туману, прибуття, повернення, перешкоди.
  // Повертає події: [{type:'battle', unit, camp}] — прибуття загону до табору (бій запускає інтерфейс).
  w.advance = function (state, now) {
    var events = [];
    state.units.forEach(function (u) {
      for (var guard = 0; guard < 4 && u.path; guard++) {
        var p = u.path, t = u.times, last = p.length - 1, dt = now - u.startAt;
        var reach = u.idx;
        while (reach < last && t[reach + 1] <= dt) reach++;
        for (var k = u.idx + 1; k <= reach; k++) {
          if (!w.walkable(state, p[k][0], p[k][1])) {
            // M4: ціль перекрита — стоїть на останній доступній клітинці.
            w.log(state, u.startAt + t[k - 1], 'blocked', U[u.type].name + ' №' + u.id + ': шлях перекрито, зупинився на ' + u.r + ', ' + u.c, { unit: u.id });
            u.path = null; u.order = null; u.status = 'idle';
            return;
          }
          u.r = p[k][0]; u.c = p[k][1]; u.idx = k;
          if (U[u.type].reveals) w.reveal(state, u.r, u.c, C.FOG.revealRadius);
        }
        if (u.idx < last) return;
        var at = u.startAt + t[last], o = u.order;
        u.path = null;
        if (o.kind === 'home') {
          u.status = 'home'; u.order = null;
          w.log(state, at, 'returned', U[u.type].name + ' №' + u.id + ' повернувся в місто', { unit: u.id });
          return;
        }
        if (o.kind === 'attack') {
          var camp = w.campAt(state, o.r, o.c);
          if (camp && camp.id === o.camp) {
            u.status = 'attacking'; u.battle = true;
            w.log(state, at, 'attack', 'Загін №' + u.id + ' атакує табір рівня ' + camp.level + ' на ' + o.r + ', ' + o.c, { unit: u.id, camp: camp.id });
            events.push({ type: 'battle', unit: u.id, camp: camp.id });
            return;
          }
          w.log(state, at, 'arrived', 'Загін №' + u.id + ' дійшов, але табору вже немає', { unit: u.id });
        } else {
          w.log(state, at, 'arrived', U[u.type].name + ' №' + u.id + ' дійшов до ' + o.r + ', ' + o.c, { unit: u.id });
        }
        // U3: наказ виконано, нового немає — додому.
        var back = w.findPath(state, [u.r, u.c], hall());
        if (!back) { u.status = 'idle'; u.order = null; return; }
        setPath(state, u, back, at, { kind: 'home', r: hall()[0], c: hall()[1] });
      }
    });
    // Загони, що вже чекають бою (прибули, поки гра була закрита).
    state.units.forEach(function (u) {
      if (u.battle && u.status === 'attacking' && !events.some(function (e) { return e.unit === u.id; })) {
        events.push({ type: 'battle', unit: u.id, camp: u.order && u.order.camp });
      }
    });
    return events;
  };

  // ── Табори ворогів (D8) ──
  w.campAt = function (state, r, c) {
    return (state.camps || []).filter(function (k) { return k.r === r && k.c === c; })[0] || null;
  };
  // Де може стати табір: відкрита земля чи руїни (галявини), не рамка, не міська площа, не вода, без будівлі,
  // не ближче minDistFromHall до ратуші й досяжно від ратуші.
  w.canHostCamp = function (state, r, c) {
    if (!G.city.inBounds(r, c) || G.city.isFrame(r, c)) return false;
    var s = M.square;
    if (r >= s.r0 && r <= s.r1 && c >= s.c0 && c <= s.c1) return false;
    var t = T[state.map.cells[r][c].t];
    if (!t.buildable || t.water || t.road) return false;
    if (cheb(r, c, hall()[0], hall()[1]) < K.minDistFromHall) return false;
    if (G.city.at(state, r, c) || w.campAt(state, r, c)) return false;
    return true;
  };
  w.campLevel = function (r, c) {
    var d = cheb(r, c, hall()[0], hall()[1]);
    return d < K.levelDist.near ? 1 : d < K.levelDist.far ? 2 : 3;
  };
  w.spawnCamp = function (state, at) {
    var list = [], seen = G.cityMap.reach(state.map);
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) if (seen[r][c] && w.canHostCamp(state, r, c)) list.push([r, c]);
    if (!list.length) return null;
    state.campSerial++;
    var rand = rng((state.seed >>> 0) * 31 + state.campSerial * 2654435761);
    var p = list[Math.floor(rand() * list.length)];
    var camp = { id: state.campSerial, r: p[0], c: p[1], level: w.campLevel(p[0], p[1]), at: at };
    state.camps.push(camp);
    return camp;
  };
  // Таймер: один табір кожні intervalHours, не більше max. Поки табори на межі, час просто йде далі.
  w.tickCamps = function (state, now) {
    var made = [], step = K.intervalHours * HOUR;
    while (state.nextCampAt <= now) {
      if (state.camps.length < K.max) {
        var c = w.spawnCamp(state, state.nextCampAt);
        if (c) made.push(c);
      }
      state.nextCampAt += step;
    }
    return made;
  };

  // Підсумок бою біля табору: перемога — табір зникає, здобич у запас; поразка — табір лишається. Загін іде додому.
  w.resolveBattle = function (state, unitId, campId, won, now) {
    var u = unitId != null ? w.unit(state, unitId) : null;
    var camp = state.camps.filter(function (k) { return k.id === campId; })[0] || null;
    var loot = null;
    if (camp && won) {
      loot = JSON.parse(JSON.stringify(K.levels[camp.level].loot));
      Object.keys(loot).forEach(function (k) { state.stock[k] = (state.stock[k] || 0) + loot[k]; });
      state.camps = state.camps.filter(function (k) { return k !== camp; });
      w.log(state, now, 'won', 'Перемога: табір рівня ' + camp.level + ' знищено. Здобич: ' +
        Object.keys(loot).map(function (k) { return C.RESOURCE_NAMES[k].toLowerCase() + ' ' + loot[k]; }).join(', '), { camp: camp.id });
    } else if (camp) {
      w.log(state, now, 'lost', 'Поразка: табір рівня ' + camp.level + ' вистояв', { camp: camp.id });
    }
    if (u) {
      u.battle = false; u.path = null; u.order = null; u.status = 'idle';
      w.home(state, u.id, now);
    }
    return { won: !!(camp && won), loot: loot };
  };

  // Усе, що залежить від часу, — одним викликом.
  w.tick = function (state, now) {
    var camps = w.tickCamps(state, now);
    var events = w.advance(state, now);
    return { camps: camps, events: events };
  };
})(globalThis.GJ = globalThis.GJ || {});
