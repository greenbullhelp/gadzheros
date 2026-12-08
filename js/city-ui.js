/* GADJEROS — екран міста: ізометрична карта на canvas (перемальовка лише на вимогу), панель дій, збереження.
   Уся логіка — у city.js; тут лише DOM, малювання й localStorage. */
(function (G) {
  'use strict';
  var C = G.CITY, B = C.BUILDINGS, T = C.TILES, N = C.MAP.size, A = C.TILE_ART;
  var $ = function (id) { return document.getElementById(id); };
  var HOUR = 3600000;

  var state = null, sel = null, panelMode = null, toastTimer = 0, tickTimer = 0;
  var cv, ctx, W = 0, H = 0, dpr = 1, panelW = 0;
  var view = { k: 1, x: 0, y: 0 };   // масштаб і зсув карти на екрані
  var imgs = {}, drawQueued = false;

  // ── Збереження ──
  function now() { return Date.now(); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function save() { if (state) lsSet(C.STORAGE_KEY, G.city.serialize(state)); }
  function load() {
    var res = G.city.restore(lsGet(C.STORAGE_KEY), Math.floor(Math.random() * 1e9), now());
    if (res.backup) {
      // Стару копію не перезаписуємо: якщо резерв із такою назвою вже є — додаємо час.
      var key = lsGet(res.backup.key) == null ? res.backup.key : res.backup.key + '_' + now();
      lsSet(key, res.backup.value);
    }
    state = res.state;
    if (res.fresh) save();
  }

  // ── Спрайти ──
  function img(path) {
    if (!imgs[path]) {
      var im = new Image();
      im.onload = queueDraw;
      im.src = path;
      imgs[path] = im;
    }
    return imgs[path];
  }
  function tileSprite(cell) {
    var t = T[cell.t];
    return C.SPRITE_DIR + (cell.alt && t.alt ? t.alt : t.sprite) + C.SPRITE_EXT;
  }

  // ── Геометрія ──
  // Ширина клітинки на екрані — w; висота верхньої грані — fh. Центр клітинки (r,c) — нижче.
  function geo() { var w = 64 * view.k; return { w: w, fh: w * A.face / A.width, s: w / A.width }; }
  function cellCenter(r, c, g) { return [view.x + (c - r) * g.w / 2, view.y + (c + r) * g.fh / 2]; }
  function cellAt(px, py) {
    var g = geo(), u = (px - view.x) / (g.w / 2), v = (py - view.y) / (g.fh / 2);
    var c = Math.round((u + v) / 2), r = Math.round((v - u) / 2);
    return G.city.inBounds(r, c) ? [r, c] : null;
  }
  function fit() {
    var aw = W - panelW, ah = H - 52;
    var k = Math.min(aw / (N * 64), ah / (N * 64 * A.face / A.width + 40)) * 0.98;
    view.k = Math.max(0.35, k);
    var g = geo();
    // центр карти — середина клітинки (5.5, 5.5)
    view.x = aw / 2;
    view.y = 52 + ah / 2 - 11 * g.fh / 2;
  }
  function clampView() {
    var g = geo(), mw = N * g.w, mh = N * g.fh;
    var aw = W - panelW;
    view.x = Math.max(-mw / 2 + 60, Math.min(aw + mw / 2 - 60, view.x));
    view.y = Math.max(-mh + 60, Math.min(H - 60, view.y));
  }

  // ── Малювання ──
  function queueDraw() {
    if (drawQueued) return;
    drawQueued = true;
    requestAnimationFrame(function () { drawQueued = false; draw(); });
  }
  function diamond(cx, cy, g) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - g.fh / 2); ctx.lineTo(cx + g.w / 2, cy);
    ctx.lineTo(cx, cy + g.fh / 2); ctx.lineTo(cx - g.w / 2, cy); ctx.closePath();
  }
  function draw() {
    if (!state || !$('scr-city').classList.contains('on')) return;
    var g = geo(), t = now(), r, c, p, im;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // клітинки: від дальніх до ближніх; низ малюнка = низ грані + плита
    for (var d = 0; d <= 2 * (N - 1); d++) {
      for (r = Math.max(0, d - N + 1); r <= Math.min(N - 1, d); r++) {
        c = d - r; p = cellCenter(r, c, g);
        im = img(tileSprite(state.map.cells[r][c]));
        if (!im.complete || !im.naturalWidth) continue;
        var tw = im.naturalWidth * g.s, th = im.naturalHeight * g.s;
        ctx.drawImage(im, p[0] - tw / 2, p[1] + g.fh / 2 + A.slab * g.s - th, tw, th);
      }
    }
    // виділення
    if (sel) {
      p = cellCenter(sel[0], sel[1], g);
      diamond(p[0], p[1], g);
      ctx.fillStyle = 'rgba(201,168,92,.18)'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#c9a85c'; ctx.stroke();
    }
    // будівлі: розмір з manifest (природний розмір файлу) у тому ж масштабі, низ — на нижній вершині ділянки
    var list = state.buildings.slice().sort(function (a, b) { return (a.r + a.c) - (b.r + b.c) || a.c - b.c; });
    list.forEach(function (b) {
      p = cellCenter(b.r, b.c, g);
      im = img(B[b.type].sprite);
      if (im.complete && im.naturalWidth) {
        var bw = im.naturalWidth * g.s, bh = im.naturalHeight * g.s;
        var broken = B[b.type].wall && b.hp <= 0;
        if (broken) ctx.globalAlpha = 0.35;
        ctx.drawImage(im, p[0] - bw / 2, p[1] + g.fh / 2 - bh, bw, bh);
        ctx.globalAlpha = 1;
      }
      if (B[b.type].wall && b.hp < G.city.wallMaxHp(b)) bar(p[0], p[1] - g.fh * 0.2, g.w * 0.5, b.hp / G.city.wallMaxHp(b), '#a5503a');
      if (B[b.type].produces) {
        var st = G.city.stored(b, t), cap = G.city.capacity(b.level);
        if (st >= 1) bar(p[0], p[1] + g.fh * 0.32, g.w * 0.5, st / cap, st >= cap ? '#e0c060' : '#8fae5a');
      }
      if (b.level > 1) {
        ctx.font = '600 ' + Math.max(10, g.w * 0.16) + 'px Georgia, serif';
        ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(23,12,21,.9)'; ctx.fillStyle = '#e6dcc6';
        ctx.strokeText(b.level, p[0] + g.w * 0.3, p[1] + g.fh * 0.1); ctx.fillText(b.level, p[0] + g.w * 0.3, p[1] + g.fh * 0.1);
      }
    });
  }
  function bar(cx, cy, w, f, color) {
    var h = Math.max(3, w * 0.08);
    ctx.fillStyle = 'rgba(23,12,21,.8)'; ctx.fillRect(cx - w / 2 - 1, cy - 1, w + 2, h + 2);
    ctx.fillStyle = color; ctx.fillRect(cx - w / 2, cy, w * Math.max(0, Math.min(1, f)), h);
  }

  // ── Розмір ──
  function resize() {
    var box = $('cityMap');
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = box.clientWidth; H = box.clientHeight;
    panelW = $('cityPanel').offsetWidth + 12;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
  }

  // ── Верхня смуга ──
  function fmtN(x) { return Math.floor(x).toLocaleString('uk-UA'); }
  function renderTop() {
    var pop = G.city.population(state);
    $('cityRes').innerHTML = C.RESOURCES.map(function (k) {
      return '<span class="res res-' + k + '" title="' + C.RESOURCE_NAMES[k] + '"><i></i>' + fmtN(state.stock[k]) + '</span>';
    }).join('') + '<span class="res res-pop" title="Населення: зайнято / усього"><i></i>' + pop.used + '/' + pop.total + '</span>';
  }

  // ── Панель ──
  function costHtml(cost) {
    return Object.keys(cost).map(function (k) {
      var lack = (state.stock[k] || 0) < cost[k];
      return '<span class="cost' + (lack ? ' lack' : '') + '"><i class="ri ri-' + k + '"></i>' + cost[k] + '</span>';
    }).join(' ');
  }
  function act(label, attrs, chk, cost) {
    return '<button class="btn btn-act" type="button" ' + attrs + (chk && !chk.ok ? ' disabled' : '') + '>' + label +
      (cost ? '<small>' + costHtml(cost) + '</small>' : '') + '</button>' +
      (chk && !chk.ok ? '<p class="why">' + esc(chk.reason) + '</p>' : '');
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }

  function renderPanel() {
    var html = '', t = now();
    if (panelMode === 'log') html = logHtml();
    else if (panelMode === 'forge') html = forgeHtml();
    else if (sel) {
      var b = G.city.at(state, sel[0], sel[1]);
      html = b ? buildingHtml(b, t) : cellHtml(sel[0], sel[1]);
    } else html = summaryHtml(t);
    $('cityPanelBody').innerHTML = html;
  }

  function summaryHtml(t) {
    var hall = G.city.townHall(state), pop = G.city.population(state);
    var ready = state.buildings.some(function (b) { return B[b.type].produces && G.city.stored(b, t) >= 1; });
    var bonus = G.city.barracksBonus(state);
    return '<h3>Місто</h3>' +
      '<p class="muted">Ратуша рівня ' + hall.level + ' · населення ' + pop.total + ' з ' + pop.cap + ', вільних ' + pop.free + '.</p>' +
      '<p class="muted">Торкніться ділянки на карті, щоб будувати, або будівлі — щоб керувати нею.</p>' +
      act('Зібрати все', 'data-act="collectAll"', ready ? { ok: true } : { ok: false, reason: 'Сховища поки порожні' }) +
      (bonus ? '<p class="note">Казарма: відкрито карток ' + bonus.unlockedCards + ', стартова мана ' + bonus.startMana + '. Поки лише показ — у бій не передається.</p>' : '') +
      '<div class="row2">' +
      '<button class="btn btn-act" type="button" data-act="raid">Пробний набіг</button>' +
      '<button class="btn btn-act" type="button" data-act="log">Журнал</button></div>' +
      '<button class="btn btn-act btn-battle" type="button" data-act="battle">Бій</button>';
  }

  function cellHtml(r, c) {
    var cell = state.map.cells[r][c], tile = T[cell.t];
    var head = '<h3>' + (cell.hall ? 'Ратуша' : tile.name) + '</h3><p class="muted">Ділянка ' + r + ', ' + c + '</p>';
    var gen = G.city.canBuild(state, 'house', r, c);
    if (!gen.ok && /рамка|будувати не можна|межа міста|Межа міста|Місце ратуші|Поза/.test(gen.reason)) {
      return head + '<p class="why">' + esc(gen.reason) + '</p>' + backBtn();
    }
    return head + C.BUILD_MENU.map(function (type) {
      var chk = G.city.canBuild(state, type, r, c);
      return act(B[type].name, 'data-act="build" data-type="' + type + '"', chk, G.city.cost(type, 1));
    }).join('') + backBtn();
  }

  function buildingHtml(b, t) {
    var def = B[b.type], h = '<h3>' + def.name + ' <span class="lvl">рів. ' + b.level + '</span></h3>';
    if (def.produces) {
      var st = G.city.stored(b, t), cap = G.city.capacity(b.level);
      h += '<p>' + C.RESOURCE_NAMES[def.produces] + ': ' + Math.floor(st) + ' / ' + cap +
        ' <span class="muted">(' + G.city.ratePerHour(b.level).toFixed(1).replace('.', ',') + ' за год)</span></p>' +
        act('Зібрати', 'data-act="collect" data-id="' + b.id + '"', st >= 1 ? { ok: true } : { ok: false, reason: 'Ще нічого не накопичилось' });
    }
    if (def.pop) h += '<p class="muted">Мешканців: ' + def.pop[b.level - 1] + '</p>';
    if (b.type === 'town_hall') {
      var pop = G.city.population(state);
      h += '<p class="muted">Межа населення ' + pop.cap + '. Рівень ратуші обмежує рівні інших будівель.</p>';
    }
    if (def.wall) {
      var max = G.city.wallMaxHp(b);
      h += '<p>Міцність: ' + Math.round(b.hp) + ' / ' + max + (b.hp <= 0 ? ' — <b class="warn">зруйновано</b>' : '') + '</p>';
      if (b.hp < max) h += act('Полагодити', 'data-act="repair" data-id="' + b.id + '"', { ok: true }, G.city.repairCost(b));
    }
    if (b.type === 'forge') h += '<button class="btn btn-act" type="button" data-act="forge">Покращити картки</button>';
    if (b.type === 'barracks') {
      var bb = G.city.barracksBonus(state);
      h += '<p>Відкрито карток: ' + bb.unlockedCards + '<br>Стартова мана: ' + bb.startMana + '</p><p class="note">Поки лише показ — у бій не передається.</p>';
    }
    if (b.type === 'market') {
      ['food', 'crafts'].forEach(function (res) {
        var rate = G.city.marketRate(state, res), n = rate * 10;
        h += act('Продати ' + n + ' ' + C.RESOURCE_NAMES[res].toLowerCase() + ' → 10 золота',
          'data-act="sell" data-res="' + res + '" data-n="' + n + '"',
          (state.stock[res] || 0) >= n ? { ok: true } : { ok: false, reason: 'Курс ' + rate + ' : 1, бракує ' + C.RESOURCE_NAMES[res].toLowerCase() });
      });
    }
    if (def.defense) h += '<p class="note">Оборона почне працювати на наступному етапі.</p>';
    if (b.level < C.MAX_LEVEL) {
      var up = G.city.canUpgrade(state, b.id);
      h += act('Покращити до рів. ' + (b.level + 1), 'data-act="upgrade" data-id="' + b.id + '"', up, G.city.cost(b.type, b.level + 1));
    } else h += '<p class="muted">Найвищий рівень.</p>';
    return h + backBtn();
  }

  function forgeHtml() {
    var h = '<h3>Кузня</h3><p class="note">Рівні карток зберігаються в місті; у бій поки не передаються.</p>';
    Object.keys(G.CARDS).filter(function (k) { return G.DECKS.player.indexOf(k) >= 0; }).forEach(function (k) {
      var lv = G.city.cardLevel(state, k);
      var chk = G.city.canForge(state, k);
      h += '<div class="forge-row"><span>' + G.CARDS[k].name + ' <span class="lvl">рів. ' + lv + '</span></span>' +
        (lv < C.MAX_LEVEL ? act('+1', 'data-act="forgeCard" data-key="' + k + '"', chk, G.city.forgeCost(lv + 1)) : '<span class="muted">макс.</span>') + '</div>';
    });
    return h + backBtn();
  }

  function logHtml() {
    var h = '<h3>Журнал набігів</h3>';
    var log = state.raidLog.slice(-12).reverse();
    if (!log.length) h += '<p class="muted">Набігів ще не було.</p>';
    log.forEach(function (x) {
      var when = new Date(x.at).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      h += '<p class="log">' + when + ' · з краю ' + x.entry.join(', ') + ': ' +
        (x.target ? 'стіна ' + x.target.join(', ') + ' −' + x.damage + (x.destroyed ? ', <b class="warn">зруйновано</b>' : ', лишилось ' + Math.round(x.hpAfter)) : 'цілих стін немає') + '</p>';
    });
    return h + backBtn();
  }
  function backBtn() { return '<button class="btn btn-act btn-ghost" type="button" data-act="back">‹ Назад</button>'; }

  // ── Дії ──
  function toast(text) {
    var t = $('cityToast');
    t.textContent = text; t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 1800);
  }
  function gotText(got) {
    var k = Object.keys(got);
    return k.length ? 'Зібрано: ' + k.map(function (x) { return C.RESOURCE_NAMES[x].toLowerCase() + ' ' + got[x]; }).join(', ') : 'Нічого збирати';
  }
  function randomEntry() {
    var list = [];
    for (var i = 0; i < N; i++) list.push([0, i], [N - 1, i], [i, 0], [i, N - 1]);
    return list[Math.floor(Math.random() * list.length)];
  }

  function onPanel(e) {
    var btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    var a = btn.dataset.act, t = now(), res;
    if (a === 'back') { panelMode = null; sel = null; }
    else if (a === 'log') panelMode = 'log';
    else if (a === 'forge') panelMode = 'forge';
    else if (a === 'battle') { save(); stop(); G.ui.startBattle(); return; }
    else if (a === 'collectAll') toast(gotText(G.city.collect(state, t)));
    else if (a === 'collect') toast(gotText(G.city.collect(state, t, +btn.dataset.id)));
    else if (a === 'build') {
      res = G.city.build(state, btn.dataset.type, sel[0], sel[1], t);
      toast(res.ok ? 'Збудовано: ' + B[btn.dataset.type].name : res.reason);
    } else if (a === 'upgrade') {
      res = G.city.upgrade(state, +btn.dataset.id, t);
      toast(res.ok ? 'Рівень ' + res.building.level : res.reason);
    } else if (a === 'repair') {
      res = G.city.repairWall(state, +btn.dataset.id);
      toast(res.ok ? 'Стіну полагоджено' : res.reason);
    } else if (a === 'sell') {
      res = G.city.sell(state, btn.dataset.res, +btn.dataset.n);
      toast(res.ok ? '+' + res.gold + ' золота' : res.reason);
    } else if (a === 'forgeCard') {
      res = G.city.forgeCard(state, btn.dataset.key);
      toast(res.ok ? G.CARDS[btn.dataset.key].name + ': рівень ' + res.level : res.reason);
    } else if (a === 'raid') {
      var entry = randomEntry();
      G.city.scheduleRaid(state, t, entry);
      var log = G.city.processRaids(state, t);
      var x = log[log.length - 1];
      toast(x && x.target ? 'Набіг з краю ' + entry.join(', ') + ': стіна ' + x.target.join(', ') + ' −' + x.damage : 'Набіг: цілих стін немає');
      if (x && x.target) sel = x.target;
    }
    save(); renderTop(); renderPanel(); queueDraw();
  }

  // ── Карта: дотик, перетягування, масштаб ──
  var ptrs = {}, drag = null;
  function onDown(e) {
    cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
    ptrs[e.pointerId] = [e.clientX, e.clientY];
    var ids = Object.keys(ptrs);
    if (ids.length === 1) drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false };
    else if (ids.length === 2) {
      var a = ptrs[ids[0]], b = ptrs[ids[1]];
      drag = { pinch: true, d: Math.hypot(a[0] - b[0], a[1] - b[1]), k: view.k, vx: view.x, vy: view.y, mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2, moved: true };
    }
  }
  function onMove(e) {
    if (!ptrs[e.pointerId] || !drag) return;
    ptrs[e.pointerId] = [e.clientX, e.clientY];
    var rect = cv.getBoundingClientRect();
    if (drag.pinch) {
      var ids = Object.keys(ptrs); if (ids.length < 2) return;
      var a = ptrs[ids[0]], b = ptrs[ids[1]];
      zoomAt(drag.k * Math.hypot(a[0] - b[0], a[1] - b[1]) / drag.d, drag.mx - rect.left, drag.my - rect.top, drag);
      return;
    }
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 8) return;
    drag.moved = true;
    view.x = drag.vx + dx; view.y = drag.vy + dy;
    clampView(); queueDraw();
  }
  function onUp(e) {
    var d = drag;
    delete ptrs[e.pointerId];
    if (Object.keys(ptrs).length === 0) {
      drag = null;
      if (d && !d.moved && !d.pinch) {
        var rect = cv.getBoundingClientRect();
        var cell = cellAt(e.clientX - rect.left, e.clientY - rect.top);
        sel = cell && !(sel && sel[0] === cell[0] && sel[1] === cell[1]) ? cell : null;
        panelMode = null;
        renderPanel(); queueDraw();
      }
    }
  }
  // Масштаб навколо точки (px,py): клітинка під пальцем лишається на місці.
  function zoomAt(k, px, py, base) {
    base = base || { k: view.k, vx: view.x, vy: view.y };
    k = Math.max(0.35, Math.min(3, k));
    view.x = px - (px - base.vx) * k / base.k;
    view.y = py - (py - base.vy) * k / base.k;
    view.k = k;
    clampView(); queueDraw();
  }
  function onWheel(e) {
    e.preventDefault();
    var rect = cv.getBoundingClientRect();
    zoomAt(view.k * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX - rect.left, e.clientY - rect.top);
  }

  // ── Відкрити / закрити ──
  function open() {
    if (!state) load();
    sel = null; panelMode = null;
    G.ui.show('scr-city');
    resize(); fit();
    renderTop(); renderPanel(); draw();
    // Сховища наповнюються з часом: раз на 10 с оновлюємо цифри й смужки (без постійного циклу малювання).
    clearInterval(tickTimer);
    tickTimer = setInterval(function () {
      if (document.hidden) return;
      renderTop();
      if (!document.activeElement || !$('cityPanel').contains(document.activeElement)) renderPanel();
      queueDraw();
    }, 10000);
  }
  function stop() { clearInterval(tickTimer); tickTimer = 0; }
  function close() { save(); stop(); sel = null; G.ui.show('scr-main'); }

  function init() {
    cv = $('cityCanvas'); ctx = cv.getContext('2d');
    $('btnCity').addEventListener('click', open);
    $('cityBack').addEventListener('click', close);
    $('cityPanelBody').addEventListener('click', onPanel);
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', function (e) { delete ptrs[e.pointerId]; drag = null; });
    cv.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });
    var rz = 0;
    window.addEventListener('resize', function () {
      clearTimeout(rz);
      rz = setTimeout(function () { if ($('scr-city').classList.contains('on')) { resize(); fit(); queueDraw(); } }, 120);
    });
  }

  // Для перевірок у браузері.
  G.cityUi = { open: open, state: function () { return state; }, view: view, cellAt: cellAt, save: save };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(globalThis.GJ = globalThis.GJ || {});
