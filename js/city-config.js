/* GADJEROS — конфіг шару міста. Усі числа й шляхи до спрайтів лише тут.
   DRAFT: усі числа економіки нижче — чернетка для перегляду власником (R7). */
(function (G) {
  'use strict';

  var C = G.CITY = {};

  C.STORAGE_KEY = 'gadzheros_city';
  C.VERSION = 2;   // етап 2: карта 24 × 24, туман, загони, табори
  C.BACKUP_PREFIX = 'gadzheros_city_backup_v';

  C.RESOURCES = ['food', 'crafts', 'gold', 'coal'];
  C.RESOURCE_NAMES = { food: 'Їжа', crafts: 'Ремесла', gold: 'Золото', coal: 'Вугілля' };

  // DRAFT: стартовий запас нового міста.
  C.START_STOCK = { food: 150, crafts: 100, gold: 200, coal: 30 };

  C.MAX_LEVEL = 5;

  // ── Сховища й виробництво (R7) ──
  // DRAFT: місткість сховища за рівнем; швидкість = місткість / WINDOW_HOURS на кожному рівні (12,5 / год на рівні 1).
  C.STORAGE_CAP = [100, 130, 170, 210, 280];
  C.WINDOW_HOURS = 8;

  // Множники ціни за рівнем: ціна рівня n = base × LEVEL_COST_MULT[n-1]. DRAFT.
  C.LEVEL_COST_MULT = [1, 1.6, 2.5, 4, 6];

  // ── Будівлі ──
  // base — ціна зведення (рівень 1); подальші рівні множаться на LEVEL_COST_MULT. Усі числа DRAFT.
  // produces — що накопичується в сховищі будівлі; workers — скільки населення займає.
  // maxCount — скільки таких будівель можна мати за рівнем ратуші (індекс = рівень ратуші − 1).
  C.BUILDINGS = {
    town_hall: {
      name: 'Ратуша', sprite: 'assets/city/buildings/town_hall.webp',
      base: { gold: 150, crafts: 60 }, workers: 0, unique: true, buildable: false,
      popCap: [10, 16, 24, 34, 46],          // DRAFT: межа населення
      basePop: 4                             // DRAFT: населення без жодного будинку
    },
    house: {
      name: 'Будинок', sprite: 'assets/city/buildings/house.webp',
      base: { gold: 20, crafts: 10 }, workers: 0,
      pop: [4, 6, 8, 10, 12],                // DRAFT: населення від будинку за рівнем
      produces: 'crafts',                    // DRAFT: ремісники в будинках дають ремесла (інших джерел ремесел немає)
      maxCount: [2, 3, 4, 5, 6]
    },
    farm: {
      name: 'Ферма', sprite: 'assets/city/buildings/farm.webp',
      base: { gold: 30, crafts: 5 }, workers: 2, produces: 'food', maxCount: [1, 2, 2, 3, 3]
    },
    coal_mine: {
      name: 'Вугільна шахта', sprite: 'assets/city/buildings/coal_mine.webp',
      base: { gold: 40, crafts: 10 }, workers: 3, produces: 'coal', needsMountain: true, maxCount: [1, 1, 2, 2, 3]
    },
    gold_mine: {
      name: 'Золота шахта', sprite: 'assets/city/buildings/gold_mine.webp',
      base: { gold: 50, crafts: 15, food: 20 }, workers: 3, produces: 'gold', needsMountain: true, maxCount: [1, 1, 2, 2, 3]
    },
    forge: {
      name: 'Кузня', sprite: 'assets/city/buildings/forge.webp',
      base: { gold: 80, crafts: 30 }, workers: 2, maxCount: [1, 1, 1, 1, 1],
      cardUpgrade: { crafts: 20, coal: 15 }  // DRAFT: ціна покращення картки до рівня n = × (n − 1)
    },
    barracks: {
      name: 'Казарма', sprite: 'assets/city/buildings/barracks.webp',
      base: { gold: 70, crafts: 20, food: 30 }, workers: 2, maxCount: [1, 1, 1, 1, 1],
      unlockedCards: [4, 5, 6, 7, 8],        // DRAFT: скільки карток відкрито (R4: лише показ, у бій не передається)
      startMana: [5, 5, 6, 6, 7]             // DRAFT: стартова мана (R4: лише показ)
    },
    market: {
      name: 'Ринок', sprite: 'assets/city/buildings/market.webp',
      base: { gold: 60, crafts: 20 }, workers: 1, maxCount: [1, 1, 1, 1, 1],
      rate: { food: [5, 4, 4, 3, 3], crafts: [3, 3, 2, 2, 2] }   // DRAFT: скільки одиниць за 1 золото
    },
    wall_segment: {
      name: 'Стіна', sprite: 'assets/city/buildings/wall_segment.webp',
      base: { gold: 30, crafts: 10 }, workers: 0, wall: true, buildable: false,
      hp: [300, 450, 650, 900, 1200],        // DRAFT (бриф): міцність за рівнем
      repairPer: 10                          // DRAFT: 1 ремесло за кожні 10 HP ремонту
    },
    crossbow_tower: {
      name: 'Вежа-арбалет', sprite: 'assets/city/defense/crossbow_tower.webp',
      base: { gold: 60, crafts: 25 }, workers: 1, defense: true, maxCount: [1, 1, 2, 2, 3]
    },
    catapult: {
      name: 'Катапульта', sprite: 'assets/city/defense/catapult.webp',
      base: { gold: 80, crafts: 35 }, workers: 2, defense: true, maxCount: [0, 1, 1, 2, 2]
    },
    archer_tower: {
      name: 'Вежа лучників', sprite: 'assets/city/defense/archer_tower.webp',
      base: { gold: 70, crafts: 30 }, workers: 2, defense: true, maxCount: [1, 1, 2, 2, 3]
    }
  };
  // Що можна звести через інтерфейс (ратушу й стіни ставить сама гра).
  C.BUILD_MENU = ['house', 'farm', 'coal_mine', 'gold_mine', 'forge', 'barracks', 'market', 'crossbow_tower', 'archer_tower', 'catapult'];

  // ── Набіги на місто (етап 1). D9: вимкнено прапорцем; код лишається. ──
  C.RAID = { raidsEnabled: false, damage: 120 };   // DRAFT

  // ── Бій із міста (D10, js/city-battle.js) ── усі числа DRAFT
  C.BATTLE = {
    // У якому порядку казарма відкриває картки (кількість — barracks.unlockedCards за рівнем).
    unlockOrder: ['legion', 'archer', 'spear', 'caesar', 'scout', 'cavalry', 'ballista', 'ram'],
    noBarracks: { unlockedCards: 5, startMana: 5 },   // місто без казарми; менше 5 карток бути не може (рука 4 + «Далі»)
    forgePerLevel: { hp: 0.08, atk: 0.08 }            // +8 % здоров'я й атаки за кожен рівень картки понад 1
  };

  // ── Туман війни й загони (D7, доповнення U1–M4) ── усі числа DRAFT
  C.FOG = {
    startRadius: 2,   // без туману від початку: міська площа + 2 клітинки довкола
    revealRadius: 2   // розвідник відкриває клітинки на відстані ≤ 2 (Чебишев: квадрат 5 × 5) на кожному кроці
  };
  C.UNITS = {
    scout: { name: 'Розвідник', pop: 1, cost: { food: 20, gold: 15 }, secPerPlot: 20, reveals: true, canAttack: false, card: 'scout' },
    squad: { name: 'Загін', pop: 2, cost: { food: 40, gold: 40, crafts: 10 }, secPerPlot: 30, reveals: false, canAttack: true, card: 'legion' }
  };
  C.MARSH_FACTOR = 2;   // болото: удвічі довше
  C.LOG_MAX = 200;      // скільки записів журналу зберігати

  // ── Табори ворогів (D8) ── усі числа DRAFT
  C.CAMPS = {
    intervalHours: 6,       // новий табір кожні 6 годин
    max: 6,                 // не більше 6 на карті
    initial: 2,             // скільки таборів у новому місті
    minDistFromHall: 6,     // не ближче до ратуші (у клітинках, Чебишев)
    // Рівень табору — за відстанню від ратуші: < near → 1, < far → 2, далі → 3.
    levelDist: { near: 10, far: 15 },
    levels: {
      1: { deck: ['scout', 'spear', 'legion', 'archer'], strength: 0.85, loot: { gold: 60, food: 40 } },
      2: { deck: ['scout', 'spear', 'legion', 'archer', 'cavalry', 'ballista'], strength: 1, loot: { gold: 120, crafts: 40, coal: 15 } },
      3: { deck: ['scout', 'spear', 'legion', 'archer', 'cavalry', 'ballista', 'ram', 'chief'], strength: 1.1, loot: { gold: 220, crafts: 80, coal: 30 } }
    }
  };

  // ── Клітинки карти ──
  // Сторони клітинки: N — верхня права грань ромба, E — нижня права, S — нижня ліва, W — верхня ліва.
  // Ряд r росте вниз-ліворуч, колонка c — вниз-праворуч (ізометрія).
  // Краї: land / road / river / water. Таблиця прочитана з картинок (див. PR).
  var LAND = { N: 'land', E: 'land', S: 'land', W: 'land' };
  var WATER = { N: 'water', E: 'water', S: 'water', W: 'water' };
  C.TILES = {
    ground:      { name: 'Відкрита земля', sprite: 'terrain/sheetB_tile_05', alt: 'terrain/sheetA_tile_05', edges: LAND, buildable: true,  passable: true },
    ruins:       { name: 'Руїни',          sprite: 'terrain/sheetB_tile_06', alt: 'terrain/sheetA_tile_06', edges: LAND, buildable: true,  passable: true },
    forestA:     { name: 'Ліс',            sprite: 'terrain/sheetB_tile_02', alt: 'terrain/sheetA_tile_02', edges: LAND, blocking: true },
    forestB:     { name: 'Ліс',            sprite: 'terrain/sheetB_tile_03', alt: 'terrain/sheetA_tile_03', edges: LAND, blocking: true },
    mountain:    { name: 'Гора',           sprite: 'terrain/sheetB_tile_04', alt: 'terrain/sheetA_tile_04', edges: LAND, blocking: true },
    marsh:       { name: 'Болото',         sprite: 'terrain/sheetB_tile_08', alt: 'terrain/sheetA_tile_08', edges: LAND, passable: true },
    shoal:       { name: 'Мілина',         sprite: 'terrain/sheetB_tile_07', alt: 'terrain/sheetA_tile_07', edges: WATER, water: true },
    // Прямий берег є лише в наборі доріг/річки: вода вздовж грані E. На кутах N і S вода заходить трохи на грань.
    shore:       { name: 'Берег',          sprite: 'roads/roadriver_tile_07', alt: 'roads/roadriver_tile_08',
                   edges: { N: 'land', E: 'water', S: 'land', W: 'land' }, water: true },
    // R5: береговий кут вимкнено — дефект стикування країв. Генератор його ніколи не ставить.
    shoreCorner: { name: 'Береговий кут',  sprite: 'terrain/sheetB_tile_01', alt: 'terrain/sheetA_tile_01', edges: LAND, disabled: true },
    roadStraight:{ name: 'Дорога',         sprite: 'roads/roadriver_tile_01', edges: { N: 'road', E: 'land', S: 'road', W: 'land' }, passable: true, road: true },
    roadCorner:  { name: 'Поворот дороги', sprite: 'roads/roadriver_tile_02', edges: { N: 'land', E: 'road', S: 'road', W: 'land' }, passable: true, road: true,
                   note: 'на малюнку дорога виходить біля правої вершини, а не по центру грані E' },
    crossroads:  { name: 'Перехрестя',     sprite: 'roads/roadriver_tile_03', edges: { N: 'road', E: 'road', S: 'road', W: 'road' }, passable: true, road: true },
    river:       { name: 'Річка',          sprite: 'roads/roadriver_tile_04', edges: { N: 'land', E: 'river', S: 'land', W: 'river' }, water: true, river: true },
    riverBend:   { name: 'Вигин річки',    sprite: 'roads/roadriver_tile_05', edges: { N: 'river', E: 'land', S: 'river', W: 'land' }, water: true, river: true },
    bridge:      { name: 'Міст',           sprite: 'roads/roadriver_tile_06', edges: { N: 'road', E: 'river', S: 'road', W: 'river' }, passable: true, road: true, river: true }
  };
  C.FOREST_TILES = ['forestA', 'forestB'];
  C.SPRITE_DIR = 'assets/city/';
  C.SPRITE_EXT = '.webp';

  // Геометрія спрайтів клітинок (виміряно з картинок): ширина 375, верхня грань 232, плита 55.
  C.TILE_ART = { width: 375, face: 232, slab: 55 };

  // ── Карта (R1, R2; етап 2 — D1: 24 × 24) ──
  // Усі координати рахуються від розміру: річка на 1/6 висоти, дорога посередині, ратуша на 2/3 висоти по центру,
  // міська площа — квадрат (2·squareHalf + 1)² навколо ратуші, її зовнішнє кільце — стіна з одним проходом для дороги.
  var S = 24, RIVER = Math.round(S / 6), ROAD = S / 2, HALL = [Math.round(S * 2 / 3), S / 2], SQ = 3;
  C.MAP = {
    size: S,
    riverRow: RIVER,                                                   // 4
    roadCol: ROAD,                                                     // 12
    townHall: HALL,                                                    // [16, 12]
    squareHalf: SQ,                                                    // DRAFT: площа 7 × 7, кільце 24 клітинки (23 стіни)
    square: { r0: HALL[0] - SQ, r1: HALL[0] + SQ, c0: HALL[1] - SQ, c1: HALL[1] + SQ },
    wallGap: [HALL[0] - SQ, ROAD],                                     // дорога в кільці — єдиний прохід
    frameExceptions: [[RIVER, 0], [RIVER, S - 1], [0, ROAD]],          // R1: вхід річки, вихід річки, вихід дороги
    maxTries: 50,
    // Сіяне оздоблення (не змінює річку, дорогу й місто). DRAFT.
    decor: {
      forestClumps: [12, 18], forestSize: [2, 8], forestMinDist: 6,
      mountainClusters: [3, 5], mountainSize: [2, 4], mountainRows: [RIVER + 1, RIVER + 2, RIVER + 3],
      marsh: [6, 10], marshRows: [RIVER - 1, RIVER + 1],
      ruins: [3, 6], ruinsMinDist: 5,
      maxPocket: 12,   // відрізані ділянки до 12 клітинок заростають лісом
      altChance: 0.3
    }
  };
})(globalThis.GJ = globalThis.GJ || {});
