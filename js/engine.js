/* GADJEROS — двигун бою. Лише правила, без малювання: його перевіряють тести в Node. */
(function (G) {
  'use strict';
  var R = G.RULES, C = G.CARDS;
  var LANES = ['верхню', 'нижню'];

  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  function shuffle(list, rand) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function makeSide(keys, rand) {
    var order = shuffle(keys, rand);
    return { mana: R.manaStart, hand: order.slice(0, R.hand), queue: order.slice(R.hand), rate: 1, played: 0 };
  }

  // ── Маршрути через мости ──
  var F = G.FIELD;

  // Позиція вздовж доріжки (0…18) → точка поля {fx, fy}.
  G.lanePoint = function (lane, x) {
    var p = F.lanes[lane], a, b, t;
    if (x <= R.river) { a = p[0]; b = p[1]; t = (x - R.towerX[0]) / (R.river - R.towerX[0]); }
    else { a = p[1]; b = p[2]; t = (x - R.river) / (R.towerX[1] - R.river); }
    return { fx: a[0] + (b[0] - a[0]) * t, fy: a[1] + (b[1] - a[1]) * t };
  };

  // Точка поля (fx) → позиція вздовж доріжки.
  G.laneX = function (lane, fx) {
    var p = F.lanes[lane];
    if (fx <= p[1][0]) return R.towerX[0] + (fx - p[0][0]) / (p[1][0] - p[0][0]) * (R.river - R.towerX[0]);
    return R.river + (fx - p[1][0]) / (p[2][0] - p[1][0]) * (R.towerX[1] - R.river);
  };

  G.onBridge = function (lane, x) {
    var fx = G.lanePoint(lane, x).fx;
    return fx >= F.bridge[0] && fx <= F.bridge[1];
  };

  // Де малювати юніта: на доріжці з невеликим зсувом убік, який біля мосту зникає,
  // щоб ніхто не опинився над водою.
  G.unitPoint = function (u) {
    var p = G.lanePoint(u.lane, u.x);
    var d = Math.abs(p.fx - 0.5), fade = Math.max(0, Math.min(1, (d - 0.08) / 0.06));
    p.fy += (u.offset || 0) * 0.025 * fade;
    return p;
  };

  // Черга на мості: не підходити ближче за bridgeGap до юніта попереду, якщо хтось із них на мості.
  function bridgeBlocked(s, u, nx) {
    var dir = u.side === 0 ? 1 : -1;
    var nfx = G.lanePoint(u.lane, nx).fx, nOn = nfx >= F.bridge[0] && nfx <= F.bridge[1];
    for (var i = 0; i < s.units.length; i++) {
      var o = s.units[i];
      if (o === u || o.lane !== u.lane || o.hp <= 0) continue;
      var ahead = (o.x - u.x) * dir > 0 || (o.x === u.x && o.id < u.id);
      if (!ahead) continue;
      var ofx = G.lanePoint(o.lane, o.x).fx;
      var oOn = ofx >= F.bridge[0] && ofx <= F.bridge[1];
      if ((nOn || oOn) && Math.abs(nfx - ofx) < F.bridgeGap) return true;
    }
    return false;
  }

  G.createGame = function (opt) {
    opt = opt || {};
    var rand = rng(opt.seed != null ? opt.seed : Date.now());
    var s = {
      time: 0, over: false, winner: null, reason: '', rand: rand, nextId: 1,
      sides: [makeSide(opt.playerDeck || G.DECKS.player, rand), makeSide(opt.botDeck || G.DECKS.bot, rand)],
      towers: [], units: [], fx: [],
      useBot: opt.bot !== false, botTimer: 0, tutorial: !!opt.tutorial,
      mods: opt.mods || null   // необов'язково: [{картка: {hp, atk}}, {…}] — множники сили для кожної сторони
    };
    if (s.tutorial) s.sides[1].rate = R.tutorialBotRate;
    for (var side = 0; side < 2; side++) {
      for (var lane = 0; lane < 2; lane++) {
        s.towers.push({ side: side, lane: lane, x: R.towerX[side], hp: R.towerHp, maxHp: R.towerHp, timer: 0 });
      }
    }
    return s;
  };

  G.tower = function (s, side, lane) {
    for (var i = 0; i < s.towers.length; i++) {
      var t = s.towers[i];
      if (t.side === side && t.lane === lane) return t;
    }
    return null;
  };

  G.commanderOnField = function (s, side) {
    for (var i = 0; i < s.units.length; i++) {
      var u = s.units[i];
      if (u.side === side && u.commander) return u;
    }
    return null;
  };

  G.shieldLeft = function (s, key) {
    var c = C[key];
    return c && c.shield ? Math.max(0, c.shield - s.time) : 0;
  };

  G.canPlay = function (s, side, idx, lane, x) {
    if (s.over) return false;
    var sd = s.sides[side], key = sd.hand[idx];
    if (!key) return false;
    if (sd.mana < C[key].cost) return false;
    if (lane !== 0 && lane !== 1) return false;
    var r = R.spawn[side];
    if (typeof x === 'number' && (x < r[0] - 1 || x > r[1] + 1)) return false;
    if (C[key].commander && G.commanderOnField(s, side)) return false;
    return true;
  };

  G.play = function (s, side, idx, lane, x) {
    if (!G.canPlay(s, side, idx, lane, x)) return false;
    var sd = s.sides[side], key = sd.hand[idx], c = C[key], r = R.spawn[side];
    if (typeof x !== 'number') x = side === 0 ? r[0] + 1 : r[1] - 1;
    x = Math.min(r[1], Math.max(r[0], x));
    sd.mana -= c.cost;
    sd.played++;
    sd.queue.push(key);
    sd.hand[idx] = sd.queue.shift();
    var id = s.nextId++, m = s.mods && s.mods[side] && s.mods[side][key] || null, hp = m && m.hp ? Math.round(c.hp * m.hp) : c.hp;
    s.units.push({
      id: id, key: key, side: side, lane: lane, x: x,
      hp: hp, maxHp: hp, timer: 0.4, hit: 0, atkMul: m && m.atk || 1,
      commander: !!c.commander, offset: ((id * 37) % 7 - 3) / 3
    });
    return true;
  };

  function auraBonus(s, u) {
    if (u.commander) return 1;
    for (var i = 0; i < s.units.length; i++) {
      var o = s.units[i];
      if (o.side === u.side && o.commander && o.lane === u.lane && o.hp > 0 &&
          Math.abs(o.x - u.x) <= C[o.key].auraR) return 1 + C[o.key].aura;
    }
    return 1;
  }

  G.damageTo = function (s, target, amount) {
    if (target.key && C[target.key].commander && G.shieldLeft(s, target.key) > 0) {
      target.blocked = 0.3;
      return 0;
    }
    target.hp -= amount;
    target.hit = 0.15;
    return amount;
  };

  function nearestEnemy(s, u, reach) {
    var best = null, bd = Infinity;
    for (var i = 0; i < s.units.length; i++) {
      var o = s.units[i];
      if (o.side === u.side || o.lane !== u.lane || o.hp <= 0) continue;
      var d = Math.abs(o.x - u.x);
      if (d <= reach && d < bd) { bd = d; best = o; }
    }
    return best;
  }

  function finish(s, winner, reason) {
    if (s.over) return;
    s.over = true; s.winner = winner; s.reason = reason;
  }

  function tick(s, dt) {
    s.time += dt;
    var rate = s.time >= R.doubleAt ? 2 : 1;
    for (var k = 0; k < 2; k++) {
      var sd = s.sides[k];
      sd.mana = Math.min(R.manaMax, sd.mana + dt / R.manaEvery * rate * sd.rate);
    }

    if (s.useBot && G.botThink) {
      s.botTimer += dt;
      if (s.botTimer >= R.botThink) { s.botTimer -= R.botThink; G.botThink(s, 1); }
    }

    // Юніти: бити, якщо є в кого, інакше йти вперед.
    for (var i = 0; i < s.units.length; i++) {
      var u = s.units[i], c = C[u.key];
      if (u.hit > 0) u.hit -= dt;
      if (u.blocked > 0) u.blocked -= dt;
      u.timer = Math.max(0, u.timer - dt);
      var foe = c.towersOnly ? null : nearestEnemy(s, u, c.range);
      var tw = G.tower(s, 1 - u.side, u.lane);
      var towerInReach = tw && tw.hp > 0 && Math.abs(tw.x - u.x) <= c.range + R.towerReach;
      if (foe || towerInReach) {
        if (u.timer <= 0) {
          var dmg = c.atk * (u.atkMul || 1) * auraBonus(s, u);
          if (foe) {
            if (c.bonusVs && foe.key === c.bonusVs) dmg *= c.bonus;
            G.damageTo(s, foe, dmg);
          } else {
            tw.hp -= dmg; tw.hit = 0.15;
          }
          u.timer = c.cd; u.swing = 0.2;
          if (c.ranged) s.fx.push({ lane: u.lane, x1: u.x, x2: foe ? foe.x : tw.x, t: 0.25, side: u.side });
        }
      } else {
        var nx = u.x + (u.side === 0 ? 1 : -1) * c.speed * dt;
        if (!bridgeBlocked(s, u, nx)) u.x = nx;
      }
      if (u.swing > 0) u.swing -= dt;
    }

    // Вежі.
    for (var t = 0; t < s.towers.length; t++) {
      var w = s.towers[t];
      if (w.hit > 0) w.hit -= dt;
      if (w.hp <= 0) continue;
      w.timer = Math.max(0, w.timer - dt);
      var target = nearestEnemy(s, { side: w.side, lane: w.lane, x: w.x }, R.towerRange + R.towerReach);
      if (target && w.timer <= 0) {
        G.damageTo(s, target, R.towerAtk);
        w.timer = R.towerCd;
        s.fx.push({ lane: w.lane, x1: w.x, x2: target.x, t: 0.2, side: w.side, tower: true });
      }
    }

    for (var f = s.fx.length - 1; f >= 0; f--) { s.fx[f].t -= dt; if (s.fx[f].t <= 0) s.fx.splice(f, 1); }

    // Загиблі й кінець бою.
    var fallen = [];
    s.units = s.units.filter(function (u) { if (u.hp <= 0) { fallen.push(u); return false; } return true; });
    for (var d = 0; d < fallen.length; d++) {
      if (fallen[d].commander) {
        finish(s, 1 - fallen[d].side, fallen[d].side === 0 ? 'Цезар загинув' : 'Вождя варварів переможено');
      }
    }
    for (var q = 0; q < s.towers.length; q++) {
      var tq = s.towers[q];
      if (tq.hp <= 0) {
        tq.hp = 0;
        finish(s, 1 - tq.side, (tq.side === 1 ? 'Ворожу ' : 'Вашу ') + LANES[tq.lane] + ' вежу зруйновано');
      }
    }
    if (!s.over && s.time >= R.duration) {
      var sum = [0, 0];
      s.towers.forEach(function (x) { sum[x.side] += x.hp; });
      var a = Math.round(sum[0]), b = Math.round(sum[1]);
      if (a > b) finish(s, 0, 'Час вийшов: ваші вежі міцніші');
      else if (b > a) finish(s, 1, 'Час вийшов: ворожі вежі міцніші');
      else finish(s, -1, 'Час вийшов: вежі однаково цілі');
    }
  }

  // Крок симуляції: великі проміжки ріжемо на шматки по 0,05 с.
  G.step = function (s, dt) {
    while (dt > 0 && !s.over) {
      var d = Math.min(0.05, dt);
      tick(s, d);
      dt -= d;
    }
  };
})(globalThis.GJ = globalThis.GJ || {});
