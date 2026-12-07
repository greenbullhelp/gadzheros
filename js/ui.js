/* GADJEROS — екрани, рука, мана, навчальна підказка, результат. */
(function (G) {
  'use strict';
  var C = G.CARDS, R = G.RULES;
  var $ = function (id) { return document.getElementById(id); };
  var TUTORIAL_KEY = 'gadjeros.tutorial.v1';

  var TUTORIAL = [
    'Мана наповнюється внизу. Чекай, доки її вистачить на картку.',
    'Торкнись картки, потім місця на своїй половині поля — ліворуч від річки.',
    'Зруйнуй ворожу вежу або переможи вождя. Бережи Цезаря: перші 30 секунд його захищає щит.'
  ];

  function seen() { try { return localStorage.getItem(TUTORIAL_KEY) === '1'; } catch (e) { return false; } }
  function markSeen() { try { localStorage.setItem(TUTORIAL_KEY, '1'); } catch (e) { /* приватний режим */ } }

  // ── Екрани ──
  function show(id) {
    ['scr-main', 'scr-shop', 'scr-battle'].forEach(function (s) { $(s).classList.toggle('on', s === id); });
  }

  // ── Головний екран і магазин ──
  function buildStatic() {
    $('scene').innerHTML = G.art.scene();
    $('badgePic').innerHTML = G.art.bust(0);
    $('picPlayer').innerHTML = G.art.bust(0);
    $('picBot').innerHTML = G.art.bust(1);
    $('logoLaurel').innerHTML = '<svg viewBox="0 0 140 44" aria-hidden="true">' +
      G.art.laurel([66, 40], [30, 40], [8, 14], 7, 8, '#6f6431', '#c9a85c') +
      G.art.laurel([74, 40], [110, 40], [132, 14], 7, 8, '#6f6431', '#c9a85c') + '</svg>';
    var items = [
      { kind: 'armor', name: 'Броня «Стара бронза»', price: 300 },
      { kind: 'standard', name: 'Штандарт легіону', price: 250 },
      { kind: 'frame', name: 'Рамка портрета «Лавр»', price: 150 }
    ];
    $('arches').innerHTML = items.map(function (it) {
      return '<div class="arch">' + G.art.shopItem(it.kind) + '<h3>' + it.name + '</h3>' +
        '<div class="price"><span class="coin"></span>' + it.price + '</div>' +
        '<button class="btn" type="button" disabled>Скоро</button></div>';
    }).join('');
  }

  // ── Бій ──
  var state = null, renderer = null, sel = null, raf = 0, last = 0, paused = false, tutorialOn = false;
  var hud = { hand: '', mana: -1, timer: '', low: '', shieldP: '', shieldB: '', note: '' };
  var toastTimer = 0;

  function toast(text) {
    var t = $('toast');
    t.textContent = text; t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 1600);
  }

  function cardHtml(key, i) {
    var c = C[key];
    return '<button class="card' + (c.commander ? ' cmd' : '') + '" type="button"' + (i != null ? ' data-i="' + i + '"' : '') +
      ' aria-label="' + c.name + ', ' + c.cost + ' мани">' +
      '<span class="cost">' + c.cost + '</span>' + G.art.cardIcon(key) + '<span class="nm">' + c.name + '</span></button>';
  }

  function renderHand() {
    var sd = state.sides[0], sig = sd.hand.join(',') + '|' + sd.queue[0];
    if (sig === hud.hand) return;
    hud.hand = sig; hud.low = '';
    $('hand').innerHTML = sd.hand.map(cardHtml).join('');
    $('nextCard').innerHTML = cardHtml(sd.queue[0]);
  }

  function fmt(t) {
    var s = Math.max(0, Math.ceil(t)), m = Math.floor(s / 60);
    return m + ':' + String(s % 60).padStart(2, '0');
  }

  function updateHud() {
    var sd = state.sides[0];
    renderHand();
    var m = Math.floor(sd.mana);
    var w = (sd.mana / R.manaMax * 100).toFixed(1);
    if (w !== hud.mana) { hud.mana = w; $('manaFill').style.width = w + '%'; $('manaNum').textContent = m; }
    var low = sd.hand.map(function (k, i) { return (C[k].cost > sd.mana ? 1 : 0) + (sel === i ? 2 : 0); }).join('');
    if (low !== hud.low) {
      hud.low = low;
      var cards = $('hand').children;
      for (var i = 0; i < cards.length; i++) {
        cards[i].classList.toggle('low', low[i] === '1' || low[i] === '3');
        cards[i].classList.toggle('sel', low[i] >= '2');
      }
    }
    var tm = fmt(R.duration - state.time);
    if (tm !== hud.timer) { hud.timer = tm; $('timer').textContent = tm; }
    var note = state.time >= R.doubleAt ? 'мана ×2' : '';
    if (note !== hud.note) { hud.note = note; $('timerNote').textContent = note; }
    var sp = shieldText(0), sb = shieldText(1);
    if (sp !== hud.shieldP) { hud.shieldP = sp; $('shieldPlayer').textContent = sp; }
    if (sb !== hud.shieldB) { hud.shieldB = sb; $('shieldBot').textContent = sb; }
  }

  function shieldText(side) {
    var key = side === 0 ? 'caesar' : 'chief';
    var left = G.shieldLeft(state, key);
    if (left > 0) return 'щит ' + Math.ceil(left) + ' с';
    var u = G.commanderOnField(state, side);
    return u ? Math.ceil(u.hp) + ' / ' + u.maxHp : '';
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if (!last) last = ts;
    var dt = (ts - last) / 1000;
    if (dt < 1 / 32) return;            // ≈30 кадрів на секунду досить
    last = ts;
    if (!paused && !tutorialOn) G.step(state, Math.min(dt, 0.1));
    renderer.draw(state, sel);
    updateHud();
    if (state.over) finish();
  }

  function startLoop() { stopLoop(); last = 0; raf = requestAnimationFrame(frame); }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  function startBattle() {
    var tutorial = !seen();
    state = G.createGame({ tutorial: tutorial });
    sel = null;
    hud = { hand: '', mana: -1, timer: '', low: '', shieldP: '', shieldB: '', note: '' };
    $('result').hidden = true;
    show('scr-battle');
    if (!renderer) renderer = new G.Renderer($('field'));
    renderer.resize();
    tutorialOn = tutorial;
    if (tutorial) showTutorial(0); else $('tutorial').hidden = true;
    startLoop();
  }

  function showTutorial(i) {
    $('tutorial').hidden = false;
    $('tutStep').textContent = 'Навчальний бій · крок ' + (i + 1) + ' з ' + TUTORIAL.length;
    $('tutText').textContent = TUTORIAL[i];
    $('tutNext').textContent = i === TUTORIAL.length - 1 ? 'До бою' : 'Далі';
    $('tutNext').dataset.step = i;
  }

  function finish() {
    stopLoop();
    sel = null;
    renderer.draw(state, null);
    var w = state.winner;
    $('resTitle').textContent = w === 0 ? 'Перемога' : w === 1 ? 'Поразка' : 'Нічия';
    $('resReason').textContent = state.reason + '.';
    $('result').hidden = false;
  }

  function leaveBattle() {
    stopLoop();
    state = null;
    show('scr-main');
  }

  function onField(e) {
    if (!state || state.over || tutorialOn) return;
    if (sel == null) { toast('Спершу оберіть картку'); return; }
    var f = renderer.toField(e.clientX, e.clientY);
    if (!f.own) { toast('Ставте лише на своїй половині — ліворуч від річки'); return; }
    var key = state.sides[0].hand[sel];
    if (C[key].cost > state.sides[0].mana) { toast('Бракує мани'); return; }
    if (C[key].commander && G.commanderOnField(state, 0)) { toast('Цезар уже на полі'); return; }
    if (G.play(state, 0, sel, f.lane, f.x)) { sel = null; hud.low = ''; }
  }

  function onHand(e) {
    var b = e.target.closest('.card[data-i]');
    if (!b || !state || state.over) return;
    var i = +b.dataset.i;
    sel = sel === i ? null : i;
    hud.low = '';
    if (sel != null && C[state.sides[0].hand[sel]].cost > state.sides[0].mana) toast('Бракує мани — зачекайте');
  }

  function init() {
    buildStatic();
    $('btnBattle').addEventListener('click', startBattle);
    $('btnShop').addEventListener('click', function () { show('scr-shop'); });
    $('shopBack').addEventListener('click', function () { show('scr-main'); });
    $('shopBack2').addEventListener('click', function () { show('scr-main'); });
    $('battleExit').addEventListener('click', leaveBattle);
    $('resAgain').addEventListener('click', startBattle);
    $('resHome').addEventListener('click', leaveBattle);
    $('hand').addEventListener('click', onHand);
    $('field').addEventListener('pointerdown', onField);
    $('tutNext').addEventListener('click', function () {
      var i = +this.dataset.step + 1;
      if (i < TUTORIAL.length) { showTutorial(i); return; }
      $('tutorial').hidden = true; tutorialOn = false; markSeen(); last = 0;
    });
    document.addEventListener('visibilitychange', function () {
      paused = document.hidden;
      if (!state || state.over) return;
      if (document.hidden) stopLoop(); else startLoop();
    });
    var rz = 0;
    window.addEventListener('resize', function () {
      clearTimeout(rz);
      rz = setTimeout(function () { if (renderer && state) { renderer.resize(); renderer.draw(state, sel); } }, 120);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(globalThis.GJ = globalThis.GJ || {});
