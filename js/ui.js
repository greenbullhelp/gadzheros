/* GADJEROS — екрани, рука, мана, навчальна підказка, результат. */
(function (G) {
  'use strict';
  var C = G.CARDS, R = G.RULES;
  var $ = function (id) { return document.getElementById(id); };
  var TUTORIAL_KEY = 'gadjeros.tutorial.v1';

  var TUTORIAL = [
    'Мана наповнюється внизу. Чекай, доки її вистачить на картку.',
    'Торкнись картки, потім місця на своїй половині поля — ліворуч від річки. Юніти переходять річку лише мостами.',
    'Зруйнуй ворожу вежу або переможи вождя. Бережи Цезаря: перші 30 секунд його захищає щит.'
  ];

  function seen() { try { return localStorage.getItem(TUTORIAL_KEY) === '1'; } catch (e) { return false; } }
  function markSeen() { try { localStorage.setItem(TUTORIAL_KEY, '1'); } catch (e) { /* приватний режим */ } }

  // ── Головний екран і магазин ──
  // Предмети магазину: x і підошва y — частки фону shop_bg (1774×887), w — ширина предмета від ширини фону.
  var SHOP_IMG = [1774, 887], PEDESTAL_BOTTOM = 0.76;
  var SHOP = [
    { kind: 'armor', name: 'Броня «Стара бронза»', price: 300, x: 0.24, y: 0.53, w: 0.115 },
    { kind: 'standard', name: 'Штандарт легіону', price: 250, x: 0.50, y: 0.46, w: 0.16 },
    { kind: 'frame', name: 'Рамка портрета «Лавр»', price: 150, x: 0.77, y: 0.53, w: 0.105 }
  ];

  function buildStatic() {
    var caesarPic = '<img src="' + G.cardSrc('caesar') + '" alt="">';
    $('badgePic').innerHTML = caesarPic;
    $('picPlayer').innerHTML = caesarPic;
    $('picBot').innerHTML = G.art.bust(1);
    $('logoLaurel').innerHTML = '<svg viewBox="0 0 140 44" aria-hidden="true">' +
      G.art.laurel([66, 40], [30, 40], [8, 14], 7, 8, '#6f6431', '#c9a85c') +
      G.art.laurel([74, 40], [110, 40], [132, 14], 7, 8, '#6f6431', '#c9a85c') + '</svg>';
    $('shopStage').innerHTML = SHOP.map(function (it, i) {
      return '<div class="item" data-n="' + i + '">' + G.art.shopItem(it.kind) + '</div>' +
        '<div class="tag" data-n="' + i + '"><h3>' + it.name + '</h3>' +
        '<div class="price"><span class="coin"></span>' + it.price + '</div>' +
        '<button class="btn" type="button" disabled>Скоро</button></div>';
    }).join('');
    var mutes = document.querySelectorAll('.mute');
    for (var i = 0; i < mutes.length; i++) mutes[i].innerHTML = G.art.speaker;
  }

  // Прямокутник фону після background-size: cover.
  function coverRect(W, H, iw, ih) {
    var k = Math.max(W / iw, H / ih), w = iw * k, h = ih * k;
    return { x: (W - w) / 2, y: (H - h) / 2, w: w, h: h };
  }

  function layoutShop() {
    var W = window.innerWidth, H = window.innerHeight, r = coverRect(W, H, SHOP_IMG[0], SHOP_IMG[1]);
    var stage = $('shopStage');
    SHOP.forEach(function (it, i) {
      var el = stage.querySelector('.item[data-n="' + i + '"]'), tag = stage.querySelector('.tag[data-n="' + i + '"]');
      var size = it.w * r.w;
      el.style.width = size + 'px'; el.style.height = size + 'px';
      el.style.left = (r.x + it.x * r.w) + 'px';
      el.style.top = (r.y + it.y * r.h) + 'px';
      var top = r.y + PEDESTAL_BOTTOM * r.h + 6, th = tag.offsetHeight || 84;
      tag.style.left = (r.x + it.x * r.w) + 'px';
      tag.style.top = Math.min(top, H - th - 6) + 'px';
    });
  }

  // Розкладка бою A: поле 2:1 повністю, панелі збоку, рука внизу.
  function layoutBattle() {
    var W = window.innerWidth, H = window.innerHeight;
    var hand = Math.max(76, Math.min(130, H * 0.21)), side = Math.max(96, W * 0.11);
    var fh = Math.floor(Math.min(H - hand, (W - side * 2) / 2)), fw = fh * 2;
    var box = $('scr-battle');
    box.style.setProperty('--fw', fw + 'px');
    box.style.setProperty('--fh', fh + 'px');
  }

  function show(id) {
    ['scr-main', 'scr-shop', 'scr-battle', 'scr-city'].forEach(function (x) { $(x).classList.toggle('on', x === id); });
    if (id === 'scr-shop') layoutShop();
    G.music.use(id === 'scr-battle' ? 'battle' : 'menu');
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
      '<img src="' + G.cardSrc(key) + '" alt="" draggable="false">' +
      '<span class="cost">' + c.cost + '</span><span class="nm">' + c.name + '</span></button>';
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
    if (w !== hud.mana) { hud.mana = w; $('manaFill').style.height = w + '%'; $('manaNum').textContent = m; }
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

  var cityHook = null;   // D11: бій із міста — { create, onResult, onExit }
  function startBattle(ext) {
    if (ext && ext.create) cityHook = ext;
    var tutorial = !cityHook && !seen();
    state = cityHook ? cityHook.create() : G.createGame({ tutorial: tutorial });
    sel = null;
    hud = { hand: '', mana: -1, timer: '', low: '', shieldP: '', shieldB: '', note: '' };
    $('result').hidden = true;
    layoutBattle();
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
    $('resAgain').hidden = !!cityHook;
    if (cityHook) cityHook.onResult(w);
    $('result').hidden = false;
  }

  function leaveBattle() {
    stopLoop();
    state = null;
    if (cityHook) { var h = cityHook; cityHook = null; h.onExit(); return; }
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
    G.music.init();
    G.music.use('menu');
    $('btnBattle').addEventListener('click', function () { cityHook = null; startBattle(); });
    $('btnShop').addEventListener('click', function () { show('scr-shop'); });
    $('shopBack').addEventListener('click', function () { show('scr-main'); });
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
      rz = setTimeout(function () {
        if ($('scr-shop').classList.contains('on')) layoutShop();
        if (renderer && state) { layoutBattle(); renderer.resize(); renderer.draw(state, sel); }
      }, 120);
    });
  }

  // Хук для шару міста: місто відкриває свій екран і запускає бій без змін у самому бою.
  G.ui = { show: show, startBattle: startBattle };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(globalThis.GJ = globalThis.GJ || {});
