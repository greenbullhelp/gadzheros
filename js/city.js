/* GADJEROS — логіка міста без DOM. Час (`now`, мс) передається в кожну функцію, тож тести можуть «перемотувати» години. */
(function (G) {
  'use strict';
  var C = G.CITY, B = C.BUILDINGS, M = C.MAP;
  var HOUR = 3600000;
  var city = G.city = {};

  function lvlIdx(level) { return Math.max(0, Math.min(C.MAX_LEVEL, level) - 1); }

  // ── Межі карти (у двигуні, а не лише в інтерфейсі) ──
  city.inBounds = function (r, c) { return Number.isInteger(r) && Number.isInteger(c) && r >= 0 && c >= 0 && r < M.size && c < M.size; };
  city.isFrame = function (r, c) { return r === 0 || c === 0 || r === M.size - 1 || c === M.size - 1; };
  city.isWallRing = function (r, c) {
    var s = M.square;
    var inside = r >= s.r0 && r <= s.r1 && c >= s.c0 && c <= s.c1;
    return inside && (r === s.r0 || r === s.r1 || c === s.c0 || c === s.c1);
  };
  city.wallRingCells = function () {
    var out = [], s = M.square;
    for (var r = s.r0; r <= s.r1; r++) for (var c = s.c0; c <= s.c1; c++) {
      if (city.isWallRing(r, c) && !(r === M.wallGap[0] && c === M.wallGap[1])) out.push([r, c]);
    }
    return out;
  };

  // ── Ціни ──
  city.cost = function (type, level) {
    var base = B[type].base, k = C.LEVEL_COST_MULT[lvlIdx(level)], out = {};
    Object.keys(base).forEach(function (res) { out[res] = Math.round(base[res] * k); });
    return out;
  };
  function canPay(state, cost) { return Object.keys(cost).every(function (k) { return (state.stock[k] || 0) >= cost[k]; }); }
  function pay(state, cost) { Object.keys(cost).forEach(function (k) { state.stock[k] -= cost[k]; }); }
  function missing(state, cost) {
    return Object.keys(cost).filter(function (k) { return (state.stock[k] || 0) < cost[k]; })
      .map(function (k) { return C.RESOURCE_NAMES[k] + ' ' + Math.floor(state.stock[k] || 0) + '/' + cost[k]; }).join(', ');
  }

  // ── Стан ──
  city.create = function (seed, now) {
    var map = G.cityMap.generate(seed);
    var state = {
      version: C.VERSION, seed: seed, createdAt: now, map: map,
      stock: JSON.parse(JSON.stringify(C.START_STOCK)),
      buildings: [], nextId: 1, cardLevels: {}, raids: [], raidLog: []
    };
    addBuilding(state, 'town_hall', M.townHall[0], M.townHall[1], now);
    city.wallRingCells().forEach(function (rc) { addBuilding(state, 'wall_segment', rc[0], rc[1], now); });
    if (G.cityWorld) G.cityWorld.init(state, now);   // етап 2: туман, загони, табори, журнал
    return state;
  };

  function addBuilding(state, type, r, c, now) {
    var b = { id: state.nextId++, type: type, r: r, c: c, level: 1 };
    if (B[type].produces) { b.store = 0; b.lastAt = now; }
    if (B[type].wall) b.hp = B[type].hp[0];
    state.buildings.push(b);
    return b;
  }

  city.at = function (state, r, c) {
    for (var i = 0; i < state.buildings.length; i++) { var b = state.buildings[i]; if (b.r === r && b.c === c) return b; }
    return null;
  };
  city.byId = function (state, id) {
    for (var i = 0; i < state.buildings.length; i++) if (state.buildings[i].id === id) return state.buildings[i];
    return null;
  };
  city.townHall = function (state) {
    for (var i = 0; i < state.buildings.length; i++) if (state.buildings[i].type === 'town_hall') return state.buildings[i];
    return null;
  };
  city.count = function (state, type) { return state.buildings.filter(function (b) { return b.type === type; }).length; };

  city.tileAt = function (state, r, c) { return state.map.cells[r][c].t; };

  // ── Населення ──
  city.population = function (state) {
    var hall = city.townHall(state), cap = B.town_hall.popCap[lvlIdx(hall.level)];
    var total = B.town_hall.basePop, used = 0;
    state.buildings.forEach(function (b) {
      if (b.type === 'house') total += B.house.pop[lvlIdx(b.level)];
      used += B[b.type].workers || 0;
    });
    if (G.cityWorld && state.units) used += G.cityWorld.unitPop(state);   // загони теж займають населення
    return { total: Math.min(total, cap), cap: cap, used: used, free: Math.min(total, cap) - used };
  };

  // ── Виробництво й сховища (R7) ──
  city.capacity = function (level) { return C.STORAGE_CAP[lvlIdx(level)]; };
  city.ratePerHour = function (level) { return city.capacity(level) / C.WINDOW_HOURS; };

  // Скільки накопичилось у сховищі на момент now (без зміни стану).
  city.stored = function (b, now) {
    if (!B[b.type].produces) return 0;
    var dt = Math.max(0, now - b.lastAt) / HOUR;
    return Math.min(city.capacity(b.level), b.store + city.ratePerHour(b.level) * dt);
  };

  // Зафіксувати накопичене (перед зміною рівня чи збором).
  function settle(b, now) {
    if (!B[b.type].produces) return;
    b.store = city.stored(b, now);
    b.lastAt = Math.max(b.lastAt, now);
  }

  city.collect = function (state, now, id) {
    var got = {};
    state.buildings.forEach(function (b) {
      if (!B[b.type].produces || (id != null && b.id !== id)) return;
      settle(b, now);
      var n = Math.floor(b.store);
      if (n <= 0) return;
      b.store -= n;
      state.stock[B[b.type].produces] += n;
      got[B[b.type].produces] = (got[B[b.type].produces] || 0) + n;
    });
    return got;
  };

  // ── Будівництво ──
  city.canBuild = function (state, type, r, c) {
    var def = B[type];
    if (!def) return { ok: false, reason: 'Невідома будівля' };
    if (!city.inBounds(r, c)) return { ok: false, reason: 'Поза межами карти' };
    if (city.isFrame(r, c)) return { ok: false, reason: 'Лісова рамка: будувати не можна' };
    if (def.unique || def.buildable === false && !def.wall) return { ok: false, reason: 'Цю будівлю не можна звести вручну' };
    var tile = C.TILES[city.tileAt(state, r, c)];
    if (!tile.buildable) return { ok: false, reason: tile.name + ': будувати не можна' };
    if (state.map.cells[r][c].hall) return { ok: false, reason: 'Місце ратуші' };
    if (state.fog && !G.cityWorld.isRevealed(state, r, c)) return { ok: false, reason: 'Ділянку ще не розвідано' };
    if (state.camps && G.cityWorld.campAt(state, r, c)) return { ok: false, reason: 'Тут табір ворога' };
    if (city.at(state, r, c)) return { ok: false, reason: 'Ділянка зайнята' };
    var ring = city.isWallRing(r, c);
    if (def.wall) {
      if (!ring || (r === M.wallGap[0] && c === M.wallGap[1])) return { ok: false, reason: 'Стіна стоїть лише на межі міста' };
    } else if (ring) {
      return { ok: false, reason: 'Межа міста — лише для стіни' };
    }
    if (def.needsMountain && !city.nextToMountain(state, r, c)) return { ok: false, reason: 'Шахта має стояти поруч із горою' };
    var hall = city.townHall(state);
    if (def.maxCount && city.count(state, type) >= def.maxCount[lvlIdx(hall.level)]) {
      return { ok: false, reason: 'Ліміт для ратуші рівня ' + hall.level };
    }
    if ((def.workers || 0) > city.population(state).free) return { ok: false, reason: 'Бракує населення' };
    var cost = city.cost(type, 1);
    if (!canPay(state, cost)) return { ok: false, reason: 'Бракує: ' + missing(state, cost) };
    return { ok: true, cost: cost };
  };

  city.build = function (state, type, r, c, now) {
    var chk = city.canBuild(state, type, r, c);
    if (!chk.ok) return chk;
    pay(state, chk.cost);
    // Ліс: будівля замінює дерево на цій клітинці — під нею лишається трава.
    if (C.TILES[city.tileAt(state, r, c)].forest) state.map.cells[r][c] = { t: 'grass', v: (r + c) % C.TILES.grass.art.length };
    return { ok: true, building: addBuilding(state, type, r, c, now) };
  };

  city.nextToMountain = function (state, r, c) {
    return [[-1, 0], [1, 0], [0, -1], [0, 1]].some(function (d) {
      var rr = r + d[0], cc = c + d[1];
      return city.inBounds(rr, cc) && !!C.TILES[city.tileAt(state, rr, cc)].mountain;
    });
  };

  // ── Рівні ──
  city.canUpgrade = function (state, id) {
    var b = city.byId(state, id);
    if (!b) return { ok: false, reason: 'Будівлю не знайдено' };
    if (b.level >= C.MAX_LEVEL) return { ok: false, reason: 'Найвищий рівень' };
    var hall = city.townHall(state);
    if (b.type !== 'town_hall' && b.level + 1 > hall.level) return { ok: false, reason: 'Спершу покращте ратушу до рівня ' + (b.level + 1) };
    if (B[b.type].wall && b.hp <= 0) return { ok: false, reason: 'Спершу полагодьте стіну' };
    var cost = city.cost(b.type, b.level + 1);
    if (!canPay(state, cost)) return { ok: false, reason: 'Бракує: ' + missing(state, cost) };
    return { ok: true, cost: cost };
  };

  city.upgrade = function (state, id, now) {
    var chk = city.canUpgrade(state, id);
    if (!chk.ok) return chk;
    var b = city.byId(state, id), def = B[b.type];
    settle(b, now);
    pay(state, chk.cost);
    var lost = def.wall ? def.hp[lvlIdx(b.level)] - b.hp : 0;
    b.level++;
    if (def.wall) b.hp = def.hp[lvlIdx(b.level)] - lost;
    return { ok: true, building: b };
  };

  // ── Кузня: покращення карток (R4: зберігається в місті, у бій не передається) ──
  city.cardLevel = function (state, key) { return state.cardLevels[key] || 1; };
  city.forgeCost = function (toLevel) {
    var k = toLevel - 1, base = B.forge.cardUpgrade;
    return { crafts: base.crafts * k, coal: base.coal * k };
  };
  city.canForge = function (state, key) {
    var forge = state.buildings.filter(function (b) { return b.type === 'forge'; })[0];
    if (!forge) return { ok: false, reason: 'Немає кузні' };
    var next = city.cardLevel(state, key) + 1;
    if (next > forge.level) return { ok: false, reason: 'Потрібна кузня рівня ' + next };
    var cost = city.forgeCost(next);
    if ((state.stock.coal || 0) < cost.coal) return { ok: false, reason: 'Без вугілля кузня не працює' };
    if (!canPay(state, cost)) return { ok: false, reason: 'Бракує: ' + missing(state, cost) };
    return { ok: true, cost: cost, level: next };
  };
  city.forgeCard = function (state, key) {
    var chk = city.canForge(state, key);
    if (!chk.ok) return chk;
    pay(state, chk.cost);
    state.cardLevels[key] = chk.level;
    return { ok: true, level: chk.level };
  };

  // ── Казарма (R4: лише показ) ──
  city.barracksBonus = function (state) {
    var b = state.buildings.filter(function (x) { return x.type === 'barracks'; })[0];
    if (!b) return null;
    return { unlockedCards: B.barracks.unlockedCards[lvlIdx(b.level)], startMana: B.barracks.startMana[lvlIdx(b.level)] };
  };

  // ── Ринок ──
  city.marketRate = function (state, res) {
    var m = state.buildings.filter(function (x) { return x.type === 'market'; })[0];
    if (!m || !B.market.rate[res]) return null;
    return B.market.rate[res][lvlIdx(m.level)];
  };
  // Продати `units` одиниць food/crafts. Продається лише кратне курсу, залишок не списується.
  city.sell = function (state, res, units) {
    var rate = city.marketRate(state, res);
    if (!rate) return { ok: false, reason: 'Немає ринку' };
    units = Math.min(Math.floor(units), Math.floor(state.stock[res] || 0));
    var gold = Math.floor(units / rate);
    if (gold <= 0) return { ok: false, reason: 'Замало для обміну (курс ' + rate + ' : 1)' };
    state.stock[res] -= gold * rate;
    state.stock.gold += gold;
    return { ok: true, gold: gold, spent: gold * rate };
  };

  // ── Стіна ──
  city.walls = function (state) { return state.buildings.filter(function (b) { return B[b.type].wall; }); };
  city.wallMaxHp = function (b) { return B.wall_segment.hp[lvlIdx(b.level)]; };
  city.damageWall = function (b, dmg) { b.hp = Math.max(0, b.hp - Math.max(0, dmg)); return b.hp; };
  city.repairCost = function (b) { return { crafts: Math.ceil((city.wallMaxHp(b) - b.hp) / B.wall_segment.repairPer) }; };
  city.repairWall = function (state, id) {
    var b = city.byId(state, id);
    if (!b || !B[b.type].wall) return { ok: false, reason: 'Це не стіна' };
    if (b.hp >= city.wallMaxHp(b)) return { ok: false, reason: 'Стіна ціла' };
    var cost = city.repairCost(b);
    if (!canPay(state, cost)) return { ok: false, reason: 'Бракує: ' + missing(state, cost) };
    pay(state, cost);
    b.hp = city.wallMaxHp(b);
    return { ok: true };
  };

  // ── Набіги (заготовка етапу 1, без бою) ──
  // Ціль — найближча до точки входу ціла ділянка стіни; при рівній відстані — менший ряд, потім колонка.
  city.nearestIntactWall = function (state, entry) {
    var best = null, bd = Infinity;
    city.walls(state).forEach(function (w) {
      if (w.hp <= 0) return;
      var d = Math.hypot(w.r - entry[0], w.c - entry[1]);
      if (d < bd - 1e-9 || (Math.abs(d - bd) < 1e-9 && (w.r < best.r || (w.r === best.r && w.c < best.c)))) { bd = d; best = w; }
    });
    return best;
  };
  city.scheduleRaid = function (state, at, entry, damage) {
    if (!C.RAID.raidsEnabled) return { ok: false, reason: 'Набіги вимкнено' };   // D9
    if (!city.inBounds(entry[0], entry[1]) || !city.isFrame(entry[0], entry[1])) return { ok: false, reason: 'Набіг приходить лише з краю карти' };
    var raid = { at: at, entry: [entry[0], entry[1]], damage: damage != null ? damage : C.RAID.damage };
    state.raids.push(raid);
    return { ok: true, raid: raid };
  };
  city.processRaids = function (state, now) {
    var done = [];
    state.raids = state.raids.filter(function (raid) {
      if (raid.at > now) return true;
      var w = city.nearestIntactWall(state, raid.entry);
      var log = { at: raid.at, entry: raid.entry, damage: raid.damage, target: null, hpAfter: null, destroyed: false };
      if (w) {
        city.damageWall(w, raid.damage);
        log.target = [w.r, w.c]; log.hpAfter = w.hp; log.destroyed = w.hp <= 0;
      }
      state.raidLog.push(log);
      done.push(log);
      return false;
    });
    return done;
  };

  // ── Збереження ──
  city.serialize = function (state) { return JSON.stringify(state); };
  // Відновити стан із рядка зі сховища. Нічого не видаляє: якщо версія інша, повертає копію для резерву
  // (ключ gadzheros_city_backup_v<стара версія>). Версію 1 (етап 1) переносить у нове місто (D12), інші — нове місто.
  city.restore = function (raw, seed, now) {
    if (raw == null) return { state: city.create(seed, now), backup: null, fresh: true };
    var parsed = null;
    try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
    if (parsed && parsed.version === C.VERSION) {
      // збереження з першої версії «Живої планети» бачило лише площу: відкриваємо й околиці (повторно нічого не змінює)
      if (G.cityWorld && typeof parsed.fog === 'string' && parsed.map) G.cityWorld.revealStart(parsed);
      return { state: parsed, backup: null, fresh: false };
    }
    var old = parsed && parsed.version != null ? parsed.version : 'unknown';
    var backup = { key: C.BACKUP_PREFIX + old, value: raw };
    if (parsed && (parsed.version === 1 || parsed.version === 2)) return { state: city.migrateV1(parsed, seed, now), backup: backup, fresh: true, migrated: true };
    return { state: city.create(seed, now), backup: backup, fresh: true };
  };

  // Старе місто (версія 1 — 12 × 12, версія 2 — 24 × 24) → «Жива планета» 96 × 96. Стара карта не вміщується в нову, тому:
  // нове місто; запас, рівні карток і рівні ратуші та стін переносяться; інші будівлі не переставляємо,
  // а повертаємо їхню повну вартість (з усіма рівнями) у запас. Загони й табори старої карти не переносяться.
  city.migrateV1 = function (old, seed, now) {
    var st = city.create(old.seed != null ? old.seed : seed, now);
    var refund = {};
    (old.buildings || []).forEach(function (b) {
      if (!B[b.type]) return;
      if (b.type === 'town_hall') { city.townHall(st).level = Math.max(1, Math.min(C.MAX_LEVEL, b.level | 0)); return; }
      if (B[b.type].wall) return;
      for (var l = 1; l <= Math.min(C.MAX_LEVEL, b.level | 0); l++) {
        var cost = city.cost(b.type, l);
        Object.keys(cost).forEach(function (k) { refund[k] = (refund[k] || 0) + cost[k]; });
      }
    });
    var walls = (old.buildings || []).filter(function (b) { return b.type === 'wall_segment'; });
    var wallLevel = walls.length ? Math.min.apply(null, walls.map(function (b) { return b.level | 0; })) : 1;
    city.walls(st).forEach(function (w) { w.level = Math.max(1, Math.min(wallLevel, city.townHall(st).level)); w.hp = city.wallMaxHp(w); });
    C.RESOURCES.forEach(function (k) {
      var had = old.stock && typeof old.stock[k] === 'number' ? Math.floor(old.stock[k]) : 0;
      st.stock[k] = Math.max(st.stock[k], had) + (refund[k] || 0);
    });
    st.cardLevels = old.cardLevels && typeof old.cardLevels === 'object' ? JSON.parse(JSON.stringify(old.cardLevels)) : {};
    if (G.cityWorld) G.cityWorld.log(st, now, 'migrated', 'Місто перенесено на нову карту «Жива планета» 96 × 96. Старі будівлі повернули свою вартість у запас.');
    return st;
  };
})(globalThis.GJ = globalThis.GJ || {});
