/* GADJEROS — конфіг шару міста. Усі числа й шляхи до спрайтів лише тут.
   DRAFT: усі числа економіки нижче — чернетка для перегляду власником (R7). */
(function (G) {
  'use strict';

  var C = G.CITY = {};

  C.STORAGE_KEY = 'gadzheros_city';
  C.VERSION = 3;   // «Жива планета»: карта 96 × 96 (етап 2 — 24 × 24, версія 2)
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
    startRadius: 2,   // без туману від початку: міська площа + 2 клітинки довкола (будувати можна лише тут і далі розвіданим)
    startView: 13,    // на старті видно околиці: квадрат радіуса 13 довкола ратуші (ліс, перехрестя, пагорби)
    roadView: 2,      // і найближчу дорогу на схід до мосту через річку (смуга ±2 клітинки, ще 3 клітинки за мостом)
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
    minDistFromHall: 8,     // не ближче до ратуші (у клітинках, Чебишев)
    // Рівень табору — за відстанню від ратуші: < near → 1, < far → 2, далі → 3.
    levelDist: { near: 22, far: 44 },
    levels: {
      1: { deck: ['scout', 'spear', 'legion', 'archer'], strength: 0.85, loot: { gold: 60, food: 40 } },
      2: { deck: ['scout', 'spear', 'legion', 'archer', 'cavalry', 'ballista'], strength: 1, loot: { gold: 120, crafts: 40, coal: 15 } },
      3: { deck: ['scout', 'spear', 'legion', 'archer', 'cavalry', 'ballista', 'ram', 'chief'], strength: 1.1, loot: { gold: 220, crafts: 80, coal: 30 } }
    }
  };

  // ── Клітинки карти «Жива планета» ──
  // Сторони клітинки: N — верхня права грань ромба, E — нижня права, S — нижня ліва, W — верхня ліва.
  // Ряд r росте вниз-ліворуч (S), колонка c — вниз-праворуч (E).
  // art — варіанти малюнка; f: true — малюнок віддзеркалено по горизонталі (N ↔ W, E ↔ S). Так одна клітинка дороги
  // чи річки дає обидва напрямки; арт не повертається й не перемальовується. Напрямки перевірено на складених малюнках.
  function a(list) { return list.map(function (x) { var p = x.split('|'); return { s: p[0], f: p[1] === 'f' }; }); }
  // Клітинки без напрямку (трава, ліс, гори…) мають ще й віддзеркалені варіанти — більше різноманіття без нового арту.
  function am(list) { return a(list.concat(list.map(function (x) { return x + '|f'; }))); }
  var GRASS = am(['terrain/sheetA_tile_05', 'terrain/sheetB_tile_05']);
  C.TILES = {
    grass:      { name: 'Трава',            art: GRASS, buildable: true, passable: true },
    meadow:     { name: 'Луг зі ставком',   art: am(['terrain/sheetA_tile_01', 'terrain/sheetB_tile_01']), buildable: true, passable: true },
    pathGrass:  { name: 'Трава зі стежкою', art: am(['terrain/sheetC_tile_02']), buildable: true, passable: true },
    farm:       { name: 'Рілля',            art: am(['terrain/sheetC_tile_06']), buildable: true, passable: true },
    hill:       { name: 'Пагорб',           art: am(['terrain/sheetC_tile_07']), buildable: true, passable: true },
    // Ліс прохідний; будівля замінює дерево на цій клітинці (forest).
    forest:     { name: 'Ліс',              art: am(['terrain/sheetA_tile_02', 'terrain/sheetA_tile_03', 'terrain/sheetB_tile_02', 'terrain/sheetB_tile_03']),
                  buildable: true, passable: true, forest: true },
    forestEdge: { name: 'Узлісся',          art: am(['terrain/sheetC_tile_01']), buildable: true, passable: true, forest: true },
    mountain:   { name: 'Гора',             art: am(['terrain/sheetA_tile_04', 'terrain/sheetB_tile_04']), blocking: true, mountain: true },
    peak:       { name: 'Сніжна вершина',   art: am(['terrain/sheetC_tile_03']), blocking: true, mountain: true },
    marsh:      { name: 'Болото',           art: am(['terrain/sheetA_tile_08', 'terrain/sheetB_tile_08']), passable: true },
    // Озеро: мілина в центрі, верхній кут — вода з берегом (C04), задні сторони — піщаний берег, довкола болото.
    lake:       { name: 'Мілина озера',     art: am(['terrain/sheetA_tile_07', 'terrain/sheetB_tile_07']), water: true, lake: true },
    lakeCorner: { name: 'Озеро',            art: a(['terrain/sheetC_tile_04']), water: true, lake: true },
    // Піщаний берег і пляж: вода вздовж грані E (без віддзеркалення) або S (віддзеркалено).
    shoreE:     { name: 'Береговий пісок',  art: a(['roads/roadriver_tile_07', 'roads/roadriver_tile_08', 'terrain/sheetC_tile_08']), buildable: true, passable: true, shore: true },
    shoreS:     { name: 'Береговий пісок',  art: a(['roads/roadriver_tile_07|f', 'roads/roadriver_tile_08|f', 'terrain/sheetC_tile_08|f']), buildable: true, passable: true, shore: true },
    // Річка: пряма за течією і вигини (кут N–E та, віддзеркалено, W–S).
    riverNS:    { name: 'Річка',            art: a(['roads/roadriver_tile_04|f']), water: true, river: true },
    riverEW:    { name: 'Річка',            art: a(['roads/roadriver_tile_04']), water: true, river: true },
    riverNE:    { name: 'Вигин річки',      art: a(['roads/roadriver_tile_05']), water: true, river: true },
    riverWS:    { name: 'Вигин річки',      art: a(['roads/roadriver_tile_05|f']), water: true, river: true },
    bridgeNS:   { name: 'Кам\'яний міст',   art: a(['roads/roadriver_tile_06']), passable: true, road: true, bridge: true },
    bridgeEW:   { name: 'Кам\'яний міст',   art: a(['roads/roadriver_tile_06|f']), passable: true, road: true, bridge: true },
    roadNS:     { name: 'Дорога',           art: a(['roads/roadriver_tile_01']), passable: true, road: true },
    roadEW:     { name: 'Дорога',           art: a(['roads/roadriver_tile_01|f']), passable: true, road: true },
    roadCorner: { name: 'Поворот дороги',   art: a(['roads/roadriver_tile_02', 'roads/roadriver_tile_02|f']), passable: true, road: true },   // кут E–S
    crossroads: { name: 'Перехрестя',       art: a(['roads/roadriver_tile_03']), passable: true, road: true },
    cobbleNS:   { name: 'Бруківка',         art: a(['terrain/sheetC_tile_05']), passable: true, road: true },
    cobbleEW:   { name: 'Бруківка',         art: a(['terrain/sheetC_tile_05|f']), passable: true, road: true },
    ruinsFire:  { name: 'Руїни з вогнищем', art: a(['terrain/sheetA_tile_06']), passable: true, ruins: true },
    ruinsArch:  { name: 'Руїни з аркою',    art: a(['terrain/sheetB_tile_06']), passable: true, ruins: true }
  };
  C.SPRITE_DIR = 'assets/city/';
  C.SPRITE_EXT = '.webp';

  // Геометрія спрайтів клітинок (виміряно з картинок): ширина 375, верхня грань 232, плита 55.
  C.TILE_ART = { width: 375, face: 232, slab: 55 };

  // ── Карта «Жива планета» 96 × 96 (js/planet-map.js) ──
  // Місто — у нижньому лівому куті; ворота міста (прохід у стіні) — вхід на карту, від них на північ іде головна дорога.
  var S = 96, ROAD = 18, HALL = [85, ROAD], SQ = 3;
  C.MAP = {
    size: S,
    roadCol: ROAD,
    townHall: HALL,
    squareHalf: SQ,                                                    // площа 7 × 7, кільце — стіна
    square: { r0: HALL[0] - SQ, r1: HALL[0] + SQ, c0: HALL[1] - SQ, c1: HALL[1] + SQ },
    wallGap: [HALL[0] - SQ, ROAD],                                     // ворота: дорога в кільці — єдиний прохід
    entrance: [HALL[0] - SQ, ROAD],
    // Параметри генерації. DRAFT.
    planet: {
      forestRing: [4, 6],          // товщина лісового кільця вздовж краю
      roadRows: [[12, 16], [28, 32], [44, 48], [59, 63], [73, 76]],   // рядки доріг на схід (кожна — міст через річку)
      westArm: [3, 5],             // коротка гілка на захід від головної дороги (до руїн чи стежки)
      eastTail: [8, 18],           // наскільки гілка заходить за річку, перш ніж стати стежкою
      riverStart: [36, 44],        // колонка, де річка входить з верхнього краю (r = 0)
      riverEnd: [62, 70],          // колонка, де виходить на нижньому краї
      riverJogs: [11, 15],         // скільки разів річка звертає на схід
      mountains: [2, 3],           // скупчення гір
      mountainRadius: [3, 5],
      lake: { rows: [4, 5], cols: [5, 7] },
      forestWet: 0.7,              // вологість, вище якої ростуть лісові плями
      farmDry: 0.22, farmLow: 0.5, // рілля: сухо й низько
      meadow: 0.025, pathGrass: 0.035
    }
  };
})(globalThis.GJ = globalThis.GJ || {});
