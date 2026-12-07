/* GADJEROS — суперник. Думає раз на секунду, грає не більше однієї картки за раз. */
(function (G) {
  'use strict';
  var C = G.CARDS, R = G.RULES;

  // Чим відповідати на загрозу: для кожного типу — список бажаних карток.
  var COUNTERS = {
    cavalry: ['spear'], archer: ['cavalry', 'scout'], ballista: ['cavalry', 'scout'],
    ram: ['legion', 'spear'], caesar: ['legion', 'archer'], legion: ['archer', 'spear']
  };

  function affordable(sd, allowCommander) {
    var out = [];
    sd.hand.forEach(function (k, i) {
      if (C[k].cost <= sd.mana && (allowCommander || !C[k].commander)) out.push(i);
    });
    out.sort(function (a, b) { return C[sd.hand[a]].cost - C[sd.hand[b]].cost; });
    return out;
  }

  G.botThink = function (s, side) {
    if (s.over) return false;
    var sd = s.sides[side], foe = 1 - side;
    var mine = s.units.filter(function (u) { return u.side === side; });
    var commanderOut = !!G.commanderOnField(s, side);
    var back = side === 1 ? R.spawn[1][1] : R.spawn[0][0];
    var dir = side === 1 ? -1 : 1;

    function tryPlay(i, lane, x) {
      return i != null && i >= 0 && G.play(s, side, i, lane, x);
    }

    // 1. Контратака: ворог на нашій половині (або вже біля мосту).
    var threat = null;
    s.units.forEach(function (u) {
      if (u.side !== foe) return;
      var depth = side === 1 ? u.x - (R.river - 1) : (R.river + 1) - u.x;
      if (depth > 0 && (!threat || depth > threat.depth)) threat = { u: u, depth: depth };
    });
    if (threat) {
      var list = affordable(sd, false);
      var wish = COUNTERS[threat.u.key] || [];
      var pick = null;
      for (var w = 0; w < wish.length && pick == null; w++) {
        for (var j = 0; j < list.length; j++) if (sd.hand[list[j]] === wish[w]) { pick = list[j]; break; }
      }
      if (pick == null && list.length) pick = list[0];
      if (pick != null) {
        var ranged = C[sd.hand[pick]].ranged;
        var x = ranged ? back : threat.u.x - dir * 2;
        if (tryPlay(pick, threat.u.lane, x)) return true;
      }
    }

    // Слабша ворожа вежа — туди й наступаємо.
    var t0 = G.tower(s, foe, 0), t1 = G.tower(s, foe, 1);
    var lane = t0.hp < t1.hp ? 0 : t1.hp < t0.hp ? 1 : (s.rand() < 0.5 ? 0 : 1);

    // 3. Полководець: лише коли вже є прикриття.
    if (!commanderOut && sd.mana >= 8 && mine.length >= 2) {
      var ci = sd.hand.findIndex(function (k) { return C[k].commander; });
      if (ci >= 0) {
        var cnt = [0, 0]; mine.forEach(function (u) { cnt[u.lane]++; });
        if (tryPlay(ci, cnt[0] >= cnt[1] ? 0 : 1, back)) return true;
      }
    }

    // 2. Наступ: найдешевша картка.
    if (sd.mana >= 7) {
      var a = affordable(sd, false);
      if (a.length && tryPlay(a[0], lane, back)) return true;
    }

    // 4. Повна мана — грати хоч щось, щоб не стояти.
    if (sd.mana >= R.manaMax - 0.01) {
      var any = affordable(sd, true);
      for (var q = 0; q < any.length; q++) if (tryPlay(any[q], lane, back)) return true;
    }
    return false;
  };
})(globalThis.GJ = globalThis.GJ || {});
