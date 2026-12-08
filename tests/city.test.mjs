// Тести шару міста GADJEROS. Запуск: node tests/city.test.mjs (Node 18+, без сторонніх пакетів).
// Перший тест — «золотий»: бій з фіксованим seed має закінчуватися точно так, як до появи міста.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function load(files) {
  const ctx = vm.createContext({ console, Math, Date });
  for (const f of files) vm.runInContext(readFileSync(join(root, f), 'utf8'), ctx, { filename: f });
  return ctx.GJ;
}
const BATTLE = ['js/data.js', 'js/engine.js', 'js/bot.js'];

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + (e && e.stack || e)); }
}

console.log('GADJEROS: тести міста');

// ── Золотий тест ──
function battleSnapshot(G, opt, playerBot) {
  const s = G.createGame(opt);
  let t = 0;
  while (!s.over && t < 4000) {
    if (playerBot && t % 20 === 0) G.botThink(s, 0);
    G.step(s, 0.05);
    t++;
  }
  return JSON.parse(JSON.stringify({
    time: +s.time.toFixed(2), winner: s.winner, reason: s.reason,
    towers: s.towers.map(x => Math.round(x.hp)),
    units: s.units.map(u => `${u.side}:${u.key}:${u.lane}:${u.x.toFixed(3)}:${Math.round(u.hp)}`),
    played: s.sides.map(x => x.played), mana: s.sides.map(x => +x.mana.toFixed(3)), hands: s.sides.map(x => x.hand.join(','))
  }));
}

const GOLDEN_A = {
    "time": 180,
    "winner": 1,
    "reason": "Час вийшов: ворожі вежі міцніші",
    "towers": [
      1555,
      2000,
      2000,
      1680
    ],
    "units": [
      "1:archer:1:9.200:135",
      "1:scout:1:9.930:70",
      "1:cavalry:1:6.370:300",
      "1:archer:0:10.000:250",
      "1:legion:0:5.950:300",
      "1:scout:0:5.960:90",
      "1:spear:0:6.770:300",
      "0:archer:1:4.200:200",
      "0:legion:0:5.000:455"
    ],
    "played": [
      47,
      47
    ],
    "mana": [
      2,
      5
    ],
    "hands": [
      "ram,spear,caesar,ballista",
      "chief,ram,ballista,cavalry"
    ]
  };
const GOLDEN_B = {
    "time": 65,
    "winner": 1,
    "reason": "Вашу верхню вежу зруйновано",
    "towers": [
      0,
      1850,
      2000,
      2000
    ],
    "units": [
      "1:archer:0:7.300:150",
      "1:cavalry:0:8.060:500"
    ],
    "played": [
      0,
      9
    ],
    "mana": [
      10,
      4.75
    ],
    "hands": [
      "ram,cavalry,archer,ballista",
      "ram,legion,ballista,chief"
    ]
  };

test('золотий тест А: бот проти бота, seed 5, кінцевий стан незмінний', () => {
  assert.deepEqual(battleSnapshot(load(BATTLE), { seed: 5 }, true), GOLDEN_A);
});

test('золотий тест Б: навчальний бій, seed 20261208, гравець не діє', () => {
  assert.deepEqual(battleSnapshot(load(BATTLE), { seed: 20261208, tutorial: true }, false), GOLDEN_B);
});

console.log(`\n${passed} пройдено, ${failed} провалено`);
if (failed) process.exit(1);
