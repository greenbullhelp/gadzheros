/* GADJEROS — перехідник «місто → бій» (D10). Будує колоди й множники сили з кузні, казарми й табору
   і передає їх у наявний старт бою (G.createGame). Правил бою не змінює. Без DOM. */
(function (G) {
  'use strict';
  var C = G.CITY, BT = C.BATTLE;
  var cb = G.cityBattle = {};

  // Що місто дає гравцеві: колода (відкриті картки), стартова мана, множники сили карток.
  cb.playerSetup = function (state) {
    var bonus = G.city.barracksBonus(state) || BT.noBarracks;
    // Щонайменше рука + 1 картка: екран бою показує «Далі» — наступну картку з черги, і вона мусить існувати.
    var n = Math.max(G.RULES.hand + 1, Math.min(BT.unlockOrder.length, bonus.unlockedCards));
    var deck = BT.unlockOrder.slice(0, n), mods = {};
    deck.forEach(function (k) {
      var up = G.city.cardLevel(state, k) - 1;
      if (up > 0) mods[k] = { hp: 1 + BT.forgePerLevel.hp * up, atk: 1 + BT.forgePerLevel.atk * up };
    });
    return { deck: deck, startMana: Math.min(G.RULES.manaMax, bonus.startMana), mods: mods };
  };

  // Суперник: колода й сила табору; без табору — звичайна колода бота.
  cb.enemySetup = function (level) {
    if (!level) return { deck: G.DECKS.bot.slice(), mods: {} };
    var L = C.CAMPS.levels[level], mods = {};
    if (L.strength !== 1) L.deck.forEach(function (k) { mods[k] = { hp: L.strength, atk: L.strength }; });
    return { deck: L.deck.slice(), mods: mods };
  };

  // Параметри для G.createGame (+ startMana, яку виставляє cb.start після створення).
  cb.options = function (state, campLevel, seed) {
    var p = cb.playerSetup(state), e = cb.enemySetup(campLevel);
    var opt = { playerDeck: p.deck, botDeck: e.deck, mods: [p.mods, e.mods], startMana: p.startMana, tutorial: false };
    if (seed != null) opt.seed = seed;
    return opt;
  };

  // Старт бою з параметрами міста: звичайний G.createGame, потім стартова мана гравця.
  cb.start = function (opt) {
    var s = G.createGame(opt);
    if (opt.startMana != null) s.sides[0].mana = opt.startMana;
    return s;
  };

  // ── Стан «місто → бій → місто» (D11, S3) ──
  // idle → battle (cb.begin) → result (cb.finish, коли бій закінчився) → idle (cb.leave повертає екран міста).
  // Якщо гравець вийшов із бою до кінця — це поразка: табір лишається, загін іде додому.
  cb.begin = function (state, unitId, campId, now) {
    var camp = campId != null ? state.camps.filter(function (k) { return k.id === campId; })[0] : null;
    state.battle = { phase: 'battle', unit: unitId != null ? unitId : null, camp: camp ? camp.id : null, level: camp ? camp.level : null, at: now };
    return cb.options(state, camp ? camp.level : null);
  };
  cb.finish = function (state, winner, now) {
    var b = state.battle;
    if (!b || b.phase !== 'battle') return null;
    var won = winner === 0;
    var res = b.camp != null || b.unit != null ? G.cityWorld.resolveBattle(state, b.unit, b.camp, won, now) : { won: won, loot: null };
    if (b.camp == null) G.cityWorld.log(state, now, won ? 'won' : 'lost', won ? 'Перемога в бою' : 'Поразка в бою');
    b.phase = 'result'; b.won = won; b.loot = res.loot;
    return res;
  };
  cb.leave = function (state, now) {
    var b = state.battle;
    if (b && b.phase === 'battle') cb.finish(state, 1, now);
    state.battle = null;
    return 'scr-city';
  };
})(globalThis.GJ = globalThis.GJ || {});
