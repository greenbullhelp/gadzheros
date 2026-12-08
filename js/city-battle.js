/* GADJEROS — перехідник «місто → бій» (D10). Будує колоди й множники сили з кузні, казарми й табору
   і передає їх у наявний старт бою (G.createGame). Правил бою не змінює. Без DOM. */
(function (G) {
  'use strict';
  var C = G.CITY, BT = C.BATTLE;
  var cb = G.cityBattle = {};

  // Що місто дає гравцеві: колода (відкриті картки), стартова мана, множники сили карток.
  cb.playerSetup = function (state) {
    var bonus = G.city.barracksBonus(state) || BT.noBarracks;
    var n = Math.max(G.RULES.hand, Math.min(BT.unlockOrder.length, bonus.unlockedCards));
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
})(globalThis.GJ = globalThis.GJ || {});
