/* GADJEROS — картки, колоди й правила бою. Усі числа балансу тут. */
(function (G) {
  'use strict';

  // range: дальність удару в клітинках; швидкість — клітинок за секунду; cd — пауза між ударами, с.
  G.CARDS = {
    scout:    { name: 'Розвідник',    cost: 1, hp: 150,  atk: 35,  cd: 0.8, range: 1, speed: 1.8, role: 'Дешева приманка' },
    spear:    { name: 'Списоносець',  cost: 2, hp: 300,  atk: 45,  cd: 1.0, range: 1, speed: 1.2, role: '×2 урону вершникам', bonusVs: 'cavalry', bonus: 2 },
    legion:   { name: 'Легіонер',     cost: 3, hp: 600,  atk: 60,  cd: 1.0, range: 1, speed: 1.0, role: 'Основа війська' },
    archer:   { name: 'Лучник',       cost: 3, hp: 250,  atk: 50,  cd: 1.2, range: 5, speed: 1.0, role: 'Б’є здалеку', ranged: true },
    cavalry:  { name: 'Вершник',      cost: 4, hp: 500,  atk: 80,  cd: 1.1, range: 1, speed: 1.6, role: 'Швидкий прорив' },
    ballista: { name: 'Баліста',      cost: 5, hp: 400,  atk: 120, cd: 2.0, range: 6, speed: 0.6, role: 'Облога здалеку', ranged: true },
    ram:      { name: 'Таран',        cost: 5, hp: 1000, atk: 150, cd: 1.5, range: 1, speed: 0.7, role: 'Б’є лише вежі', towersOnly: true },
    caesar:   { name: 'Цезар',        cost: 4, hp: 1400, atk: 100, cd: 1.0, range: 1, speed: 0.8, role: 'Полководець',
                commander: true, aura: 0.15, auraR: 3, shield: 30 },
    // Вождь бота на 5 % слабший за Цезаря: здоров'я й атака × 0,95.
    chief:    { name: 'Вождь варварів', cost: 4, hp: 1330, atk: 95, cd: 1.0, range: 1, speed: 0.8, role: 'Полководець',
                commander: true, aura: 0.15, auraR: 3, shield: 30 }
  };

  G.DECKS = {
    player: ['scout', 'spear', 'legion', 'archer', 'cavalry', 'ballista', 'ram', 'caesar'],
    bot:    ['scout', 'spear', 'legion', 'archer', 'cavalry', 'ballista', 'ram', 'chief']
  };

  G.RULES = {
    fieldLen: 18,          // довжина поля в клітинках (гравець ліворуч, суперник праворуч)
    river: 9,              // середина поля
    towerX: [1.5, 16.5],   // вежі гравця й суперника
    towerReach: 0.8,       // «товщина» вежі для дальності
    towerHp: 2000, towerAtk: 50, towerCd: 1, towerRange: 6,
    spawn: [[2.5, 7.5], [10.5, 15.5]],
    manaStart: 5, manaMax: 10, manaEvery: 2,
    duration: 180, doubleAt: 120,
    hand: 4,
    botThink: 1,
    tutorialBotRate: 0.7
  };
})(globalThis.GJ = globalThis.GJ || {});
