/* GADJEROS — екран міста (етап 2): карта на весь екран, камера з інерцією, туман, загони, табори,
   приховане керування (кнопка меню + смужка ресурсів, решта — у нижніх аркушах). Логіка — у city.js / city-world.js /
   city-battle.js; тут лише DOM, малювання, дотики й localStorage. */
(function (G) {
  'use strict';
  var C = G.CITY, B = C.BUILDINGS, T = C.TILES, N = C.MAP.size, A = C.TILE_ART, U = C.UNITS, K = C.CAMPS;
  var W;   // G.cityWorld (підвантажується до init)
  var $ = function (id) { return document.getElementById(id); };
  var HALL = C.MAP.townHall;
  var TILE = 64, FH = TILE * A.face / A.width;   // розміри клітинки при масштабі 1

  var state = null, timer = 0, toastTimer = 0, battlePending = false;
  var cv, ctx, Wd = 0, Ht = 0, dpr = 1;
  var view = { k: 1, x: 0, y: 0 };      // екран = view.x + світ.x · k
  var imgs = {}, drawQueued = false;
  var sel = { unit: null, plot: null }; // вибраний загін і/або ділянка
  var place = null;                      // режим будівництва: тип будівлі
  var sheet = null;                      // що відкрито в нижньому аркуші
  var resOpen = true;

  function now() { return Date.now(); }

  // ── Збереження (один ключ із версією; стара версія — спершу в резервний ключ) ──
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function save() { if (state) lsSet(C.STORAGE_KEY, G.city.serialize(state)); }
  function load() {
    var res = G.city.restore(lsGet(C.STORAGE_KEY), Math.floor(Math.random() * 1e9), now());
    if (res.backup) {
      var key = lsGet(res.backup.key) == null ? res.backup.key : res.backup.key + '_' + now();
      lsSet(key, res.backup.value);
    }
    state = res.state;
    if (res.fresh) save();
    if (res.migrated) toast('Місто перенесено на нову карту. Стару копію збережено.');
  }

  // ── Спрайти ──
  function img(path) {
    if (!imgs[path]) { var im = new Image(); im.onload = queueDraw; im.src = path; imgs[path] = im; }
    return imgs[path];
  }
  function ready(im) { return im.complete && im.naturalWidth > 0; }
  function tileArt(cell) { var t = T[cell.t]; return t.art[cell.v] || t.art[0]; }
  // Зменшені копії спрайтів клітинок (ширина — степінь двійки в пікселях екрана), з уже застосованим віддзеркаленням:
  // на карті 96 × 96 одночасно видно тисячі клітинок, і малювати кожну з повного 375-піксельного малюнка задорого.
  var mips = {};
  function tileImage(art, devW) {
    var im = img(C.SPRITE_DIR + art.s + C.SPRITE_EXT);
    if (!ready(im)) return null;
    var b = 16;
    while (b < devW && b < 512) b *= 2;
    var key = art.s + (art.f ? '|f|' : '||') + b;
    if (mips[key]) return mips[key];
    var cv = document.createElement('canvas');
    cv.width = b; cv.height = Math.max(1, Math.round(b * im.naturalHeight / im.naturalWidth));
    var g = cv.getContext('2d');
    g.imageSmoothingQuality = 'high';
    if (art.f) { g.translate(b, 0); g.scale(-1, 1); }
    g.drawImage(im, 0, 0, cv.width, cv.height);
    cv.ratio = im.naturalHeight / im.naturalWidth;
    return (mips[key] = cv);
  }

  // ── Геометрія й камера (D3) ──
  // Світові координати центру клітинки (r,c) при масштабі 1; центр карти — (0,0).
  var MID = (N - 1) / 2;
  function wx(r, c) { return (c - r) * TILE / 2; }
  function wy(r, c) { return (c + r - 2 * MID) * FH / 2; }
  function sx(r, c) { return view.x + wx(r, c) * view.k; }
  function sy(r, c) { return view.y + wy(r, c) * view.k; }
  function cellAt(px, py) {
    var u = (px - view.x) / view.k / (TILE / 2), v = (py - view.y) / view.k / (FH / 2) + 2 * MID;
    var c = Math.round((u + v) / 2), r = Math.round((v - u) / 2);
    return G.city.inBounds(r, c) ? [r, c] : null;
  }
  // Ромб карти: півширина a, піввисота b (при k = 1). Екран має лишатися всередині ромба — край карти не видно.
  var RA = N * TILE / 2, RB = N * FH / 2;
  function minK() { return (Wd / 2) / RA + (Ht / 2) / RB; }
  function maxK() { return Math.max(minK() * 3, 2.4); }
  // Видима частина екрана: коли відкрито аркуш, її межа — край аркуша (під аркушем карта може не діставати краю).
  function visRect() {
    var el = $('citySheet');
    if (el && !el.hidden && el.offsetWidth) {
      if (Wd > Ht && el.offsetWidth < Wd * 0.7) return [0, 0, Wd - el.offsetWidth - 16, Ht];
      return [0, 0, Wd, Math.max(Ht * 0.3, Ht - el.offsetHeight - 16)];
    }
    return [0, 0, Wd, Ht];
  }
  var VR = [0, 0, 0, 0];
  function clampView() {
    view.k = Math.max(minK() * 1.0001, Math.min(maxK(), view.k));
    VR = visRect();
    var w2 = (VR[2] - VR[0]) / 2, h2 = (VR[3] - VR[1]) / 2, cx = VR[0] + w2, cy = VR[1] + h2;
    var a = RA * view.k, b = RB * view.k, m = 1 - w2 / a - h2 / b;
    // центр видимої частини у світі відносно центру карти
    var u = (cx - view.x), v = (cy - view.y), A2 = a * m, B2 = b * m;
    var au = Math.abs(u), av = Math.abs(v);
    if (A2 <= 0 || B2 <= 0) { u = 0; v = 0; }
    else if (au / A2 + av / B2 > 1) {
      // проєкція на межу ромба в цій чверті
      var nx = 1 / A2, ny = 1 / B2, d = (au * nx + av * ny - 1) / (nx * nx + ny * ny);
      au = Math.max(0, Math.min(A2, au - d * nx)); av = Math.max(0, Math.min(B2, av - d * ny));
      var t = au / A2 + av / B2; if (t > 1) { au /= t; av /= t; }
      u = u < 0 ? -au : au; v = v < 0 ? -av : av;
      return setCentre(u, v, true);
    }
    setCentre(u, v, false);
    return false;
  }
  function setCentre(u, v, hit) { view.x = (VR[0] + VR[2]) / 2 - u; view.y = (VR[1] + VR[3]) / 2 - v; return hit; }
  // Середина видимої частини карти: у горизонтальному положенні аркуш стоїть праворуч і її не закриває.
  function focus() { var r = visRect(); return [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2]; }
  function centreOn(r, c, k, animate) {
    var tk = k || view.k, f = focus();
    var tx = f[0] - wx(r, c) * tk, ty = f[1] - wy(r, c) * tk;
    if (!animate) { view.k = tk; view.x = tx; view.y = ty; clampView(); queueDraw(); return; }
    var from = { k: view.k, x: view.x, y: view.y }, t0 = performance.now();
    stopFling();
    (function step(ts) {
      var f = Math.min(1, (ts - t0) / 320), e = 1 - Math.pow(1 - f, 3);
      view.k = from.k + (tk - from.k) * e; view.x = from.x + (tx - from.x) * e; view.y = from.y + (ty - from.y) * e;
      clampView(); draw();
      if (f < 1) anim = requestAnimationFrame(step); else anim = 0;
    })(t0);
  }
  var anim = 0;
  // Найменший масштаб ≥ k, за якого ратуша стає в центр видимої частини (екран не виходить за ромб карти).
  function hallK(k) {
    var a2 = RA, b2 = RB, u = Math.abs(wx(HALL[0], HALL[1])), v = Math.abs(wy(HALL[0], HALL[1]));
    var r = visRect(), w2 = (r[2] - r[0]) / 2, h2 = (r[3] - r[1]) / 2;
    for (var kk = Math.max(k, minK()); kk < maxK(); kk *= 1.05) {
      if ((u + w2 / kk) / a2 + (v + h2 / kk) / b2 <= 1) return kk;
    }
    return maxK();
  }

  // ── Малювання (лише на вимогу) ──
  function queueDraw() {
    if (drawQueued) return;
    drawQueued = true;
    requestAnimationFrame(function () { drawQueued = false; draw(); });
  }
  function diamond(cx, cy, w, h) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - h / 2); ctx.lineTo(cx + w / 2, cy); ctx.lineTo(cx, cy + h / 2); ctx.lineTo(cx - w / 2, cy); ctx.closePath();
  }


  // ── Шматки карти для дальнього масштабу ──
  // Карта 96 × 96 здалеку — це тисячі клітинок на екрані; щоб кадр лишався легким, клітинки й туман шматка 16 × 16
  // малюються один раз в окреме полотно (з розміром клітинки — степінь двійки в пікселях екрана). Шматок перемальовується,
  // лише коли змінились його клітинки чи туман (підпис), або не всі малюнки ще завантажились.
  var CH = 16, NCH = Math.ceil(N / CH), CHUNK_MAX_PX = 64, FOG_FILL = '#1e1a16', chunkTick = 0;
  var chunks = {}, chunkBucket = 0, TIDX = {};
  Object.keys(T).forEach(function (key, i) { TIDX[key] = i + 1; });
  function chunkSig(i, j) {
    var h = 7, f = state.fog;
    for (var r = i * CH; r < Math.min(N, i * CH + CH); r++) for (var c = j * CH; c < Math.min(N, j * CH + CH); c++) {
      var cell = state.map.cells[r][c];
      h = (Math.imul(h, 31) + (f.charCodeAt(r * N + c) === 49 ? 1 : 0) + TIDX[cell.t] * 2 + cell.v * 512) | 0;
    }
    return h;
  }
  function chunkBox(i, j) {
    var r0 = i * CH, c0 = j * CH, r1 = Math.min(N, r0 + CH) - 1, c1 = Math.min(N, c0 + CH) - 1;
    return { x0: wx(r1, c0) - TILE / 2, x1: wx(r0, c1) + TILE / 2, y0: wy(r0, c0) - FH / 2 - TILE * 1.1, y1: wy(r1, c1) + FH / 2 + TILE * 0.6 };
  }
  function renderChunk(i, j, b) {
    var box = chunkBox(i, j), kc = b / TILE, cv2 = document.createElement('canvas');
    cv2.width = Math.ceil((box.x1 - box.x0) * kc); cv2.height = Math.ceil((box.y1 - box.y0) * kc);
    var g = cv2.getContext('2d'), tw = b, fhc = FH * kc, slabc = A.slab * (b / A.width), complete = true;
    var r0 = i * CH, c0 = j * CH, r1 = Math.min(N, r0 + CH) - 1, c1 = Math.min(N, c0 + CH) - 1;
    for (var d = r0 + c0; d <= r1 + c1; d++) for (var r = Math.max(r0, d - c1); r <= Math.min(r1, d - c0); r++) {
      var c = d - r, X = (wx(r, c) - box.x0) * kc, Y = (wy(r, c) - box.y0) * kc;
      if (!W.isRevealed(state, r, c)) {
        g.beginPath(); g.moveTo(X, Y - fhc / 2); g.lineTo(X + tw / 2, Y); g.lineTo(X + tw / 2, Y + slabc);
        g.lineTo(X, Y + fhc / 2 + slabc); g.lineTo(X - tw / 2, Y + slabc); g.lineTo(X - tw / 2, Y); g.closePath();
        g.fillStyle = FOG_FILL; g.fill();
        continue;
      }
      var im2 = tileImage(tileArt(state.map.cells[r][c]), b);
      if (!im2) { complete = false; continue; }
      var th = tw * im2.ratio;
      g.drawImage(im2, X - tw / 2, Y + fhc / 2 + slabc - th, tw, th);
    }
    return { cv: cv2, box: box, sig: complete ? chunkSig(i, j) : null };
  }
  function drawChunks(k, devW) {
    var b = 16;
    while (b < devW && b < CHUNK_MAX_PX) b *= 2;
    if (b !== chunkBucket) { chunks = {}; chunkBucket = b; }
    for (var d = 0; d <= 2 * (NCH - 1); d++) for (var i = Math.max(0, d - NCH + 1); i <= Math.min(NCH - 1, d); i++) {
      var j = d - i, box = chunkBox(i, j);
      var X = view.x + box.x0 * k, Y = view.y + box.y0 * k, Wc = (box.x1 - box.x0) * k, Hc = (box.y1 - box.y0) * k;
      if (X > Wd || Y > Ht || X + Wc < 0 || Y + Hc < 0) continue;
      var key = i + ',' + j, ch = chunks[key];
      if (!ch || ch.sig === null || ch.sig !== chunkSig(i, j)) ch = chunks[key] = renderChunk(i, j, b);
      ch.used = ++chunkTick;
      ctx.drawImage(ch.cv, X, Y, Wc, Hc);
    }
    // пам'ять: великих шматків тримаємо не більше 24 (яких торкались найпізніше), малих — усі
    var keys = Object.keys(chunks), keep = b <= 32 ? NCH * NCH : 24;
    if (keys.length > keep) {
      keys.sort(function (a2, b2) { return chunks[a2].used - chunks[b2].used; });
      keys.slice(0, keys.length - keep).forEach(function (key2) { delete chunks[key2]; });
    }
  }

  function draw() {
    if (!state || !$('scr-city').classList.contains('on')) return;
    var k = view.k, w = TILE * k, fh = FH * k, s = w / A.width, slab = A.slab * s, t = now(), r, c, x, y, im;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#14110e'; ctx.fillRect(0, 0, Wd, Ht);
    var vis = function (x, y) { return x > -w && x < Wd + w && y > -w * 1.6 && y < Ht + w; };
    var valid = place ? placeable(place) : null;

    // клітинки: здалеку — готовими шматками карти, зблизька — кожна окремо (від дальніх до ближніх, туман поверх)
    var tw = A.width * s, devW = tw * dpr, fogged = [];
    if (devW <= CHUNK_MAX_PX) drawChunks(k, devW);
    else for (var d = 0; d <= 2 * (N - 1); d++) {
      for (r = Math.max(0, d - N + 1); r <= Math.min(N - 1, d); r++) {
        c = d - r; x = sx(r, c); y = sy(r, c);
        if (!vis(x, y)) continue;
        if (!W.isRevealed(state, r, c)) { fogged.push(x, y); continue; }
        im = tileImage(tileArt(state.map.cells[r][c]), devW);
        if (im) { var th = tw * im.ratio; ctx.drawImage(im, x - tw / 2, y + fh / 2 + slab - th, tw, th); }
      }
    }
    if (fogged.length) {
      ctx.beginPath();
      for (var fi = 0; fi < fogged.length; fi += 2) {
        x = fogged[fi]; y = fogged[fi + 1];
        ctx.moveTo(x, y - fh / 2); ctx.lineTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + slab);
        ctx.lineTo(x, y + fh / 2 + slab); ctx.lineTo(x - w / 2, y + slab); ctx.lineTo(x - w / 2, y); ctx.closePath();
      }
      ctx.fillStyle = FOG_FILL; ctx.fill();
      ctx.strokeStyle = 'rgba(201,168,92,.07)'; ctx.lineWidth = 1; ctx.stroke();
    }
    if (valid) for (r = 0; r < N; r++) for (c = 0; c < N; c++) {
      if (!valid[r * N + c]) continue;
      x = sx(r, c); y = sy(r, c);
      if (!vis(x, y)) continue;
      diamond(x, y, w, fh); ctx.fillStyle = 'rgba(143,174,90,.28)'; ctx.fill(); ctx.strokeStyle = 'rgba(201,168,92,.55)'; ctx.lineWidth = 1; ctx.stroke();
    }
    // вибрана ділянка
    if (sel.plot) {
      x = sx(sel.plot[0], sel.plot[1]); y = sy(sel.plot[0], sel.plot[1]);
      diamond(x, y, w, fh); ctx.fillStyle = 'rgba(201,168,92,.16)'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#d8b765'; ctx.stroke();
    }
    // будівлі, табори, загони — у порядку глибини
    var items = [];
    state.buildings.forEach(function (b) { items.push({ d: b.r + b.c, kind: 'b', o: b }); });
    state.camps.forEach(function (k2) { if (W.isRevealed(state, k2.r, k2.c)) items.push({ d: k2.r + k2.c + 0.1, kind: 'camp', o: k2 }); });
    state.units.forEach(function (u) {
      if (u.status === 'home') return;
      var p = W.position(u, t);
      items.push({ d: p.r + p.c + 0.2, kind: 'unit', o: u, p: p });
    });
    items.sort(function (a, b2) { return a.d - b2.d; });
    items.forEach(function (it) {
      if (it.kind === 'b') drawBuilding(it.o, s, w, fh, t);
      else if (it.kind === 'camp') drawCamp(it.o, w, fh);
      else drawUnit(it.o, it.p, w, fh);
    });
    // ціль вибраного загону
    var su = sel.unit != null ? W.unit(state, sel.unit) : null;
    if (su && su.order && su.path) drawTarget(su.order, w, fh);
  }

  function drawBuilding(b, s, w, fh, t) {
    var x = sx(b.r, b.c), y = sy(b.r, b.c);
    if (x < -w * 2 || x > Wd + w * 2 || y < -w * 2 || y > Ht + w * 2) return;
    var im = img(B[b.type].sprite);
    if (ready(im)) {
      var bw = im.naturalWidth * s, bh = im.naturalHeight * s;
      if (B[b.type].wall && b.hp <= 0) ctx.globalAlpha = 0.35;
      ctx.drawImage(im, x - bw / 2, y + fh / 2 - bh, bw, bh);
      ctx.globalAlpha = 1;
    }
    if (B[b.type].wall && b.hp < G.city.wallMaxHp(b)) bar(x, y - fh * 0.2, w * 0.5, b.hp / G.city.wallMaxHp(b), '#a5503a');
    if (B[b.type].produces) {
      var st = G.city.stored(b, t), cap = G.city.capacity(b.level);
      if (st >= 1) bar(x, y + fh * 0.32, w * 0.5, st / cap, st >= cap ? '#e0c060' : '#8fae5a');
    }
    if (b.level > 1) label(String(b.level), x + w * 0.3, y + fh * 0.1, Math.max(11, w * 0.16), '#e6dcc6');
  }

  // Табір: темний намет із прапорцем і рівнем (окремого арту таборів немає — простий знак).
  function drawCamp(k2, w, fh) {
    var x = sx(k2.r, k2.c), y = sy(k2.r, k2.c) + fh * 0.12, h = w * 0.42;
    ctx.beginPath(); ctx.ellipse(x, y + 2, w * 0.3, fh * 0.18, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - w * 0.24, y); ctx.lineTo(x, y - h); ctx.lineTo(x + w * 0.24, y); ctx.closePath();
    ctx.fillStyle = '#4a2420'; ctx.fill(); ctx.strokeStyle = '#c9a85c'; ctx.lineWidth = Math.max(1, w * 0.02); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x, y - h - w * 0.16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y - h - w * 0.16); ctx.lineTo(x + w * 0.12, y - h - w * 0.12); ctx.lineTo(x, y - h - w * 0.08); ctx.fillStyle = '#a5503a'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - w * 0.06, y); ctx.lineTo(x, y - h * 0.45); ctx.lineTo(x + w * 0.06, y); ctx.fillStyle = '#1c0f0c'; ctx.fill();
    label('рів. ' + k2.level, x, y + fh * 0.32, Math.max(11, w * 0.15), '#e8c46a');
  }

  // Загін: круглий знак із портретом картки (розвідник / легіонер) і золотим кільцем, якщо вибрано.
  function drawUnit(u, p, w, fh) {
    var x = sx(p.r, p.c), y = sy(p.r, p.c) - fh * 0.15, rad = Math.max(10, w * 0.2), selected = sel.unit === u.id;
    if (selected) {
      ctx.beginPath(); ctx.ellipse(x, y + rad * 0.9, rad * 1.45, rad * 0.6, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#e8c46a'; ctx.lineWidth = 2.5; ctx.stroke();
    }
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fillStyle = '#2a1626'; ctx.fill(); ctx.clip();
    var im = img(G.cardSrc(U[u.type].card));
    if (ready(im)) {
      var iw = rad * 2.6, ih = iw * im.naturalHeight / im.naturalWidth;
      ctx.drawImage(im, x - iw / 2, y - rad * 1.25, iw, ih);
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.lineWidth = selected ? 3 : 1.5; ctx.strokeStyle = selected ? '#e8c46a' : (u.type === 'scout' ? '#b9ae98' : '#c9a85c'); ctx.stroke();
    if (u.status === 'attacking' && u.battle) label('⚔', x + rad, y - rad, rad, '#e08a6a');
  }

  function drawTarget(o, w, fh) {
    var x = sx(o.r, o.c), y = sy(o.r, o.c);
    diamond(x, y, w * 0.55, fh * 0.55);
    ctx.setLineDash([4, 3]); ctx.lineWidth = 2; ctx.strokeStyle = o.kind === 'attack' ? '#e08a6a' : '#e8c46a'; ctx.stroke(); ctx.setLineDash([]);
    if (o.kind === 'attack') {
      var camp = state.camps.filter(function (k2) { return k2.id === o.camp; })[0];
      if (camp) label('ціль · рів. ' + camp.level, x, y - fh * 0.75, Math.max(11, w * 0.15), '#e08a6a');
    }
  }

  function bar(cx, cy, w, f, color) {
    var h = Math.max(3, w * 0.08);
    ctx.fillStyle = 'rgba(18,14,12,.85)'; ctx.fillRect(cx - w / 2 - 1, cy - 1, w + 2, h + 2);
    ctx.fillStyle = color; ctx.fillRect(cx - w / 2, cy, w * Math.max(0, Math.min(1, f)), h);
  }
  function label(text, x, y, size, color) {
    ctx.font = '600 ' + Math.round(size) + 'px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(18,14,12,.9)'; ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
  }

  // Де можна поставити будівлю (для підсвітки в режимі будівництва).
  function placeable(type) {
    var out = {};
    for (var r = 1; r < N - 1; r++) for (var c = 1; c < N - 1; c++) if (G.city.canBuild(state, type, r, c).ok) out[r * N + c] = true;
    return out;
  }

  // ── Розмір ──
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    Wd = window.innerWidth; Ht = window.innerHeight;
    cv.width = Math.round(Wd * dpr); cv.height = Math.round(Ht * dpr);
    cv.style.width = Wd + 'px'; cv.style.height = Ht + 'px';
    clampView();
  }

  // ── Смужка ресурсів (D4: згортається дотиком) ──
  function fmtN(x) { return Math.floor(x).toLocaleString('uk-UA'); }
  function renderRes() {
    var pop = G.city.population(state), el = $('cityRes');
    el.classList.toggle('closed', !resOpen);
    el.setAttribute('aria-expanded', resOpen ? 'true' : 'false');
    el.innerHTML = resOpen
      ? C.RESOURCES.map(function (k) { return '<span class="res" title="' + C.RESOURCE_NAMES[k] + '"><i class="ri ri-' + k + '"></i><b>' + fmtN(state.stock[k]) + '</b></span>'; }).join('') +
        '<span class="res" title="Населення: зайнято / усього"><i class="ri ri-pop"></i><b>' + pop.used + '/' + pop.total + '</b></span>'
      : '<span class="res"><i class="ri ri-gold"></i><b>' + fmtN(state.stock.gold) + '</b></span><span class="more">›</span>';
  }

  // ── Нижній аркуш ──
  function esc(s) { return String(s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  function costHtml(cost) {
    return Object.keys(cost).map(function (k) {
      var lack = (state.stock[k] || 0) < cost[k];
      return '<span class="cost' + (lack ? ' lack' : '') + '"><i class="ri ri-' + k + '"></i>' + cost[k] + '</span>';
    }).join(' ');
  }
  function act(label2, attrs, chk, cost, cls) {
    var off = chk && !chk.ok;
    return '<button class="gbtn' + (cls ? ' ' + cls : '') + '" type="button" ' + attrs + (off ? ' disabled' : '') + '><span>' + label2 + '</span>' +
      (cost ? '<small>' + costHtml(cost) + '</small>' : '') + (off ? '<em>' + esc(chk.reason) + '</em>' : '') + '</button>';
  }

  function openSheet(kind, arg) {
    sheet = { kind: kind, arg: arg };
    renderSheet();
  }
  function closeSheet() {
    sheet = null; sel.plot = null; sel.unit = null;
    $('citySheet').hidden = true;
    clampView(); queueDraw();
  }
  function renderSheet() {
    var el = $('citySheet');
    if (!sheet) { el.hidden = true; return; }
    var html = SHEETS[sheet.kind](sheet.arg, now());
    if (html == null) { closeSheet(); return; }
    $('citySheetTitle').innerHTML = html.title;
    $('citySheetBody').innerHTML = html.body;
    $('citySheetBack').hidden = !html.back;
    var was = el.hidden;
    el.hidden = false;
    el.dataset.kind = sheet.kind;
    if (was) clampView();
  }

  var STATUS = { home: 'у місті', idle: 'чекає', moving: 'у дорозі', attacking: 'іде в атаку', returning: 'повертається' };
  function unitName(u) { return U[u.type].name + ' №' + u.id; }
  function unitState(u) { return u.status === 'attacking' && u.battle ? 'біля табору — бій' : STATUS[u.status]; }
  function unitTarget(u) {
    if (!u.order) return u.status === 'home' ? '—' : 'клітинка ' + u.r + ', ' + u.c;
    if (u.order.kind === 'attack') return 'табір на ' + u.order.r + ', ' + u.order.c;
    if (u.order.kind === 'home') return 'ратуша';
    return 'клітинка ' + u.order.r + ', ' + u.order.c;
  }
  function eta(u, t) {
    if (!u.path) return '';
    var left = Math.max(0, u.startAt + u.times[u.times.length - 1] - t) / 1000;
    return left < 60 ? Math.ceil(left) + ' с' : Math.ceil(left / 60) + ' хв';
  }

  var SHEETS = {
    // D5: головна панель
    menu: function () {
      var ready2 = state.buildings.some(function (b) { return B[b.type].produces && G.city.stored(b, now()) >= 1; });
      var units = state.units.length, camps = state.camps.filter(function (k2) { return W.isRevealed(state, k2.r, k2.c); }).length;
      return { title: 'Місто', body: '<div class="grid">' +
        '<button class="gbtn tile" type="button" data-go="build"><span>Збудувати</span></button>' +
        '<button class="gbtn tile" type="button" data-act="collectAll"' + (ready2 ? '' : ' disabled') + '><span>Зібрати все</span></button>' +
        '<button class="gbtn tile" type="button" data-go="scouts"><span>Розвідка</span></button>' +
        '<button class="gbtn tile" type="button" data-go="units"><span>Загони</span><small>' + units + '</small></button>' +
        '<button class="gbtn tile" type="button" data-go="camps"><span>Табори</span><small>' + camps + ' відомо</small></button>' +
        '<button class="gbtn tile" type="button" data-go="log"><span>Журнал</span></button>' +
        '<button class="gbtn tile gold" type="button" data-act="battle"><span>Бій</span></button>' +
        '<button class="gbtn tile" type="button" data-act="home"><span>На головну</span></button>' +
        '</div><div class="row-end"><span class="hint">Подвійний дотик по карті — до ратуші</span><button class="mute gmute' + (G.music.state().muted ? ' off' : '') + '" type="button" aria-label="Звук">' + G.art.speaker + '</button></div>' };
    },
    build: function () {
      return { title: 'Збудувати', back: true, body: '<p class="hint">Оберіть будівлю, потім торкніться підсвіченої ділянки.</p>' +
        C.BUILD_MENU.map(function (type) {
          var any = Object.keys(placeable(type)).length > 0;
          return act(B[type].name, 'data-act="place" data-type="' + type + '"', any ? { ok: true } : { ok: false, reason: placeReason(type) }, G.city.cost(type, 1));
        }).join('') };
    },
    scouts: function (arg, t) {
      var list = state.units.filter(function (u) { return u.type === 'scout'; });
      return { title: 'Розвідка', back: true, body: '<p class="hint">Оберіть розвідника, потім торкніться місця в тумані — він відкриє карту на 2 клітинки довкола шляху й повернеться.</p>' +
        unitRows(list, t) + act('Навчити розвідника', 'data-act="train" data-type="scout"', W.canTrain(state, 'scout'), U.scout.cost) };
    },
    units: function (arg, t) {
      return { title: 'Загони', back: true, body: (state.units.length ? unitRows(state.units, t) : '<p class="hint">Загонів ще немає. Навчіть їх у казармі.</p>') +
        '<div class="row2">' + act('Розвідник', 'data-act="train" data-type="scout"', W.canTrain(state, 'scout'), U.scout.cost) +
        act('Загін', 'data-act="train" data-type="squad"', W.canTrain(state, 'squad'), U.squad.cost) + '</div>' };
    },
    camps: function () {
      var list = state.camps.filter(function (k2) { return W.isRevealed(state, k2.r, k2.c); });
      var next = Math.max(0, state.nextCampAt - now()) / 3600000;
      return { title: 'Табори', back: true, body: (list.length ? list.map(function (k2) {
          return '<button class="gbtn row" type="button" data-camp="' + k2.id + '"><span>Табір рівня ' + k2.level + '</span><small>' + k2.r + ', ' + k2.c + ' · здобич ' + costHtml(K.levels[k2.level].loot) + '</small></button>';
        }).join('') : '<p class="hint">Таборів ще не знайдено. Пошліть розвідника в туман.</p>') +
        '<p class="hint">На карті таборів: ' + state.camps.length + ' з ' + K.max + '. Наступний — через ' + (next < 1 ? Math.ceil(next * 60) + ' хв' : next.toFixed(1).replace('.', ',') + ' год') + '.</p>' };
    },
    log: function () {
      var list = state.log.slice(-40).reverse();
      return { title: 'Журнал', back: true, body: list.length ? list.map(function (e) {
          var when = new Date(e.at).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
          return '<p class="log"><time>' + when + '</time>' + esc(e.text) + '</p>';
        }).join('') : '<p class="hint">Поки порожньо.</p>' };
    },
    unit: function (id, t) {
      var u = W.unit(state, id);
      if (!u) return null;
      return { title: unitName(u), body:
        '<dl class="facts"><dt>Стан</dt><dd>' + unitState(u) + '</dd><dt>Ціль</dt><dd>' + unitTarget(u) + (u.path ? ' · ' + eta(u, t) : '') + '</dd></dl>' +
        (u.status === 'home' ? '<div class="row2">' + act('Вивести', 'data-act="deploy" data-id="' + u.id + '"') + '</div>'
          : '<p class="hint">' + (u.type === 'scout' ? 'Торкніться місця на карті — розвідник піде туди.' : 'Торкніться місця або табору на карті.') + '</p>' +
            '<div class="row2">' + act('Стоп', 'data-act="stop" data-id="' + u.id + '"', u.path ? { ok: true } : { ok: false, reason: 'Стоїть' }) +
            act('Додому', 'data-act="goHome" data-id="' + u.id + '"') + '</div>') };
    },
    camp: function (id) {
      var k2 = state.camps.filter(function (x) { return x.id === id; })[0];
      if (!k2) return null;
      var L = K.levels[k2.level], sq = pickSquad();
      return { title: 'Табір рівня ' + k2.level, body:
        '<dl class="facts"><dt>Де</dt><dd>' + k2.r + ', ' + k2.c + '</dd><dt>Військо</dt><dd>' + L.deck.map(function (c2) { return G.CARDS[c2].name; }).join(', ') +
        (L.strength !== 1 ? ' · сила ×' + String(L.strength).replace('.', ',') : '') + '</dd><dt>Здобич</dt><dd>' + costHtml(L.loot) + '</dd></dl>' +
        act('Атакувати', 'data-act="attack" data-camp="' + k2.id + '"', sq ? { ok: true } : { ok: false, reason: W.canTrain(state, 'squad').ok ? 'Немає вільного загону — навчіть у казармі' : 'Немає загону: ' + W.canTrain(state, 'squad').reason }, null, 'gold') };
    },
    plot: function (p, t) {
      var r = p[0], c = p[1];
      if (!W.isRevealed(state, r, c)) return { title: 'Туман', body: '<p class="hint">Тут ще не були. Пошліть розвідника.</p>' + act('Розвідка', 'data-go="scouts"') };
      var b = G.city.at(state, r, c);
      return b ? buildingSheet(b, t) : plotSheet(r, c);
    }
  };

  function placeReason(type) {
    var probe = null;
    for (var r = 1; r < N - 1 && !probe; r++) for (var c = 1; c < N - 1 && !probe; c++) {
      var x = G.city.canBuild(state, type, r, c);
      if (!/рамка|будувати не можна|Межа|Місце ратуші|зайнята|розвідано|табір|Поза|гор/.test(x.reason)) probe = x.reason;
    }
    return probe || (B[type].needsMountain ? 'Немає вільного місця біля гори' : 'Немає вільного місця');
  }
  function unitRows(list, t) {
    return list.map(function (u) {
      return '<button class="gbtn row' + (sel.unit === u.id ? ' on' : '') + '" type="button" data-unit="' + u.id + '"><span>' + unitName(u) + '</span><small>' + unitState(u) +
        (u.path ? ' · ' + eta(u, t) : '') + '</small></button>';
    }).join('');
  }
  function pickSquad() {
    var s2 = sel.unit != null ? W.unit(state, sel.unit) : null;
    if (s2 && s2.type === 'squad') return s2;
    return state.units.filter(function (u) { return u.type === 'squad' && !u.battle; })
      .sort(function (a, b) { return (a.status === 'home' ? 1 : 0) - (b.status === 'home' ? 1 : 0); })[0] || null;
  }

  function plotSheet(r, c) {
    var cell = state.map.cells[r][c], tile = T[cell.t];
    var gen = G.city.canBuild(state, 'house', r, c), title = cell.hall ? 'Ратуша' : tile.name;
    if (!gen.ok && /рамка|будувати не можна|Межа|Місце ратуші|Поза|табір/.test(gen.reason)) return { title: title, body: '<p class="hint">' + esc(gen.reason) + '</p>' };
    return { title: title, body: '<p class="hint">Ділянка ' + r + ', ' + c + (tile.forest ? ' · будівля замінить дерево' : '') + '</p>' + C.BUILD_MENU.map(function (type) {
      return act(B[type].name, 'data-act="build" data-type="' + type + '" data-r="' + r + '" data-c="' + c + '"', G.city.canBuild(state, type, r, c), G.city.cost(type, 1));
    }).join('') };
  }

  function buildingSheet(b, t) {
    var def = B[b.type], h = '';
    if (def.produces) {
      var st = G.city.stored(b, t), cap = G.city.capacity(b.level);
      h += '<dl class="facts"><dt>' + C.RESOURCE_NAMES[def.produces] + '</dt><dd>' + Math.floor(st) + ' / ' + cap + ' · ' + G.city.ratePerHour(b.level).toFixed(1).replace('.', ',') + ' за год</dd></dl>' +
        act('Зібрати', 'data-act="collect" data-id="' + b.id + '"', st >= 1 ? { ok: true } : { ok: false, reason: 'Ще нічого не накопичилось' });
    }
    if (def.pop) h += '<p class="hint">Мешканців: ' + def.pop[b.level - 1] + '</p>';
    if (b.type === 'town_hall') {
      var pop = G.city.population(state);
      h += '<p class="hint">Населення ' + pop.total + ' з ' + pop.cap + ', вільних ' + pop.free + '. Рівень ратуші обмежує рівні інших будівель.</p>';
    }
    if (def.wall) {
      var max = G.city.wallMaxHp(b);
      h += '<dl class="facts"><dt>Міцність</dt><dd>' + Math.round(b.hp) + ' / ' + max + '</dd></dl>';
      if (b.hp < max) h += act('Полагодити', 'data-act="repair" data-id="' + b.id + '"', { ok: true }, G.city.repairCost(b));
    }
    if (b.type === 'forge') h += forgeHtml();
    if (b.type === 'barracks') {
      var bb = G.city.barracksBonus(state);
      h += '<dl class="facts"><dt>У бій</dt><dd>карток ' + bb.unlockedCards + ', стартова мана ' + bb.startMana + '</dd></dl>' +
        '<div class="row2">' + act('Розвідник', 'data-act="train" data-type="scout"', W.canTrain(state, 'scout'), U.scout.cost) +
        act('Загін', 'data-act="train" data-type="squad"', W.canTrain(state, 'squad'), U.squad.cost) + '</div>';
    }
    if (b.type === 'market') {
      ['food', 'crafts'].forEach(function (res) {
        var rate = G.city.marketRate(state, res), n = rate * 10;
        h += act('Продати ' + n + ' ' + C.RESOURCE_NAMES[res].toLowerCase() + ' → 10 золота', 'data-act="sell" data-res="' + res + '" data-n="' + n + '"',
          (state.stock[res] || 0) >= n ? { ok: true } : { ok: false, reason: 'Курс ' + rate + ' : 1' });
      });
    }
    if (def.defense) h += '<p class="hint">Оборона почне діяти, коли повернуться набіги.</p>';
    if (b.level < C.MAX_LEVEL) h += act('Покращити до рів. ' + (b.level + 1), 'data-act="upgrade" data-id="' + b.id + '"', G.city.canUpgrade(state, b.id), G.city.cost(b.type, b.level + 1));
    return { title: def.name + ' <span class="lvl">рів. ' + b.level + '</span>', body: h };
  }

  function forgeHtml() {
    return '<p class="hint">Рівень картки дає +8 % здоров\'я й атаки в бою з міста.</p>' + G.cityBattle.playerSetup(state).deck.concat(
      G.DECKS.player.filter(function (k2) { return G.cityBattle.playerSetup(state).deck.indexOf(k2) < 0; })
    ).map(function (k2) {
      var lv = G.city.cardLevel(state, k2);
      return '<div class="forge"><span>' + G.CARDS[k2].name + ' <span class="lvl">рів. ' + lv + '</span></span>' +
        (lv < C.MAX_LEVEL ? act('+1', 'data-act="forgeCard" data-key="' + k2 + '"', G.city.canForge(state, k2), G.city.forgeCost(lv + 1)) : '<span class="lvl">макс.</span>') + '</div>';
    }).join('');
  }

  // ── Дії з аркуша ──
  function toast(text) {
    var el = $('cityToast');
    el.textContent = text; el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('on'); }, 2200);
  }
  function gotText(got) {
    var k = Object.keys(got);
    return k.length ? 'Зібрано: ' + k.map(function (x) { return C.RESOURCE_NAMES[x].toLowerCase() + ' ' + got[x]; }).join(', ') : 'Нічого збирати';
  }

  function onSheet(e) {
    var el = e.target.closest('button');
    if (!el || el.disabled || el.classList.contains('mute')) return;
    var t = now(), res, d = el.dataset;
    if (d.go) { sel.plot = null; openSheet(d.go); return; }
    if (d.unit) { selectUnit(+d.unit, true); return; }
    if (d.camp && !d.act) { var k2 = campById(+d.camp); if (k2) { centreOn(k2.r, k2.c, null, true); sel.plot = null; openSheet('camp', k2.id); } return; }
    switch (d.act) {
      case 'collectAll': toast(gotText(G.city.collect(state, t))); break;
      case 'collect': toast(gotText(G.city.collect(state, t, +d.id))); break;
      case 'battle': save(); startCityBattle(null, null); return;
      case 'home': leave(); return;
      case 'place':
        place = d.type; sheet = null; $('citySheet').hidden = true; clampView();
        $('cityPill').hidden = false; $('cityPillText').textContent = B[place].name + ': торкніться ділянки';
        queueDraw(); return;
      case 'build':
        res = G.city.build(state, d.type, +d.r, +d.c, t);
        toast(res.ok ? 'Збудовано: ' + B[d.type].name : res.reason);
        break;
      case 'upgrade': res = G.city.upgrade(state, +d.id, t); toast(res.ok ? 'Рівень ' + res.building.level : res.reason); break;
      case 'repair': res = G.city.repairWall(state, +d.id); toast(res.ok ? 'Стіну полагоджено' : res.reason); break;
      case 'sell': res = G.city.sell(state, d.res, +d.n); toast(res.ok ? '+' + res.gold + ' золота' : res.reason); break;
      case 'forgeCard': res = G.city.forgeCard(state, d.key); toast(res.ok ? G.CARDS[d.key].name + ': рівень ' + res.level : res.reason); break;
      case 'train':
        res = W.train(state, d.type, t);
        toast(res.ok ? U[d.type].name + ' №' + res.unit.id + ' готовий' : res.reason);
        break;
      case 'deploy': W.deploy(state, +d.id, t); selectUnit(+d.id, true); break;
      case 'stop': res = W.stop(state, +d.id, t); if (!res.ok) toast(res.reason); break;
      case 'goHome': res = W.home(state, +d.id, t); toast(res.ok ? 'Повертається в місто' : res.reason); break;
      case 'attack': {
        var sq = pickSquad();
        if (!sq) break;
        res = W.attack(state, sq.id, +d.camp, t);
        if (res.ok) { toast(unitName(sq) + ' іде на табір'); sel.unit = sq.id; sel.plot = null; openSheet('unit', sq.id); }
        else toast(res.reason);
        break;
      }
    }
    save(); renderRes(); renderSheet(); queueDraw(); refreshTimer();
  }
  function campById(id) { return state.camps.filter(function (k2) { return k2.id === id; })[0] || null; }

  function selectUnit(id, centre) {
    var u = W.unit(state, id);
    if (!u) return;
    sel.unit = id; sel.plot = null; place = null; $('cityPill').hidden = true;
    if (centre && u.status !== 'home') { var p = W.position(u, now()); centreOn(Math.round(p.r), Math.round(p.c), null, true); }
    openSheet('unit', id); queueDraw();
  }

  // ── Дотик по карті (S1–S6) ──
  function unitAtScreen(px, py) {
    var t = now(), w = TILE * view.k, fh = FH * view.k, best = null, bd = Infinity;
    state.units.forEach(function (u) {
      if (u.status === 'home') return;
      var p = W.position(u, t), x = sx(p.r, p.c), y = sy(p.r, p.c) - fh * 0.15, rad = Math.max(10, w * 0.2) + 10;
      var dd = Math.hypot(px - x, py - y);
      if (dd < rad && dd < bd) { bd = dd; best = u; }
    });
    return best;
  }
  function onTap(px, py) {
    var t = now();
    var hit = unitAtScreen(px, py);
    if (hit) {
      if (sel.unit === hit.id) { closeSheet(); return; }   // S1: повторний дотик знімає вибір
      selectUnit(hit.id, false); return;
    }
    var cell = cellAt(px, py);
    if (!cell) return;
    if (place) {
      var res = G.city.build(state, place, cell[0], cell[1], t);
      if (res.ok) { toast('Збудовано: ' + B[place].name); place = null; $('cityPill').hidden = true; save(); renderRes(); }
      else toast(res.reason);
      queueDraw(); return;
    }
    var camp = W.campAt(state, cell[0], cell[1]);
    if (camp && !W.isRevealed(state, cell[0], cell[1])) camp = null;
    if (sel.unit != null) {
      var u = W.unit(state, sel.unit);
      if (camp && u.type === 'scout') { toast('Розвідник не атакує'); return; }   // S4
      var r2 = W.order(state, u.id, cell, t);                                     // S2, S3, S5
      if (r2.ok) toast(r2.order.kind === 'attack' ? unitName(u) + ' іде в атаку' : r2.order.kind === 'home' ? 'Повертається в місто' : unitName(u) + ' рушив');
      else toast(r2.reason);
      save(); renderSheet(); renderRes(); queueDraw(); refreshTimer(); return;
    }
    if (camp) { sel.plot = cell; openSheet('camp', camp.id); queueDraw(); return; }
    if (sel.plot && sel.plot[0] === cell[0] && sel.plot[1] === cell[1]) { closeSheet(); return; }
    sel.plot = cell; openSheet('plot', cell); queueDraw();
  }

  // ── Жести: перетягування з інерцією, щипок, подвійний дотик (D3, S6) ──
  var ptrs = {}, g = null, fling = 0, lastTap = null, tapTimer = 0, TAP_PX = 10;
  function stopFling() { if (fling) cancelAnimationFrame(fling); fling = 0; if (anim) { cancelAnimationFrame(anim); anim = 0; } }
  function onDown(e) {
    e.preventDefault();
    stopFling();
    cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
    ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(ptrs);
    if (ids.length === 1) g = { mode: 'pan', sx: e.clientX, sy: e.clientY, vx0: view.x, vy0: view.y, moved: false, hist: [{ x: e.clientX, y: e.clientY, t: performance.now() }] };
    else if (ids.length === 2) {
      var a = ptrs[ids[0]], b = ptrs[ids[1]], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      g = { mode: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, k0: view.k, wx: (mx - view.x) / view.k, wy: (my - view.y) / view.k, moved: true };
    }
  }
  function onMove(e) {
    if (!ptrs[e.pointerId] || !g) return;
    ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
    if (g.mode === 'pinch') {
      var ids = Object.keys(ptrs); if (ids.length < 2) return;
      var a = ptrs[ids[0]], b = ptrs[ids[1]], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      view.k = Math.max(minK(), Math.min(maxK(), g.k0 * Math.hypot(a.x - b.x, a.y - b.y) / g.d0));
      view.x = mx - g.wx * view.k; view.y = my - g.wy * view.k;
      clampView(); queueDraw(); return;
    }
    var dx = e.clientX - g.sx, dy = e.clientY - g.sy;
    if (!g.moved && Math.hypot(dx, dy) < TAP_PX) return;   // S6: до 10 px — це ще дотик
    g.moved = true;
    view.x = g.vx0 + dx; view.y = g.vy0 + dy;
    clampView();
    g.hist.push({ x: e.clientX, y: e.clientY, t: performance.now() });
    if (g.hist.length > 6) g.hist.shift();
    queueDraw();
  }
  function onUp(e) {
    if (!ptrs[e.pointerId]) return;
    delete ptrs[e.pointerId];
    var left = Object.keys(ptrs).length;
    if (g && g.mode === 'pinch') {
      if (left === 1) { var id = Object.keys(ptrs)[0]; g = { mode: 'pan', sx: ptrs[id].x, sy: ptrs[id].y, vx0: view.x, vy0: view.y, moved: true, hist: [] }; }
      else if (!left) g = null;
      return;
    }
    if (left || !g) return;
    var gg = g; g = null;
    if (gg.moved) { startFling(gg.hist); return; }
    // чистий дотик: чекаємо, чи не буде другого (подвійний дотик — центр на ратуші)
    var t = performance.now(), px = e.clientX, py = e.clientY;
    if (lastTap && t - lastTap.t < 300 && Math.hypot(px - lastTap.x, py - lastTap.y) < 30) {
      clearTimeout(tapTimer); lastTap = null;
      centreOn(HALL[0], HALL[1], hallK(Math.max(view.k, minK() * 1.6)), true);   // місто в куті карти: наближаємо, доки ратушу можна поставити в центр
      return;
    }
    lastTap = { t: t, x: px, y: py };
    clearTimeout(tapTimer);
    tapTimer = setTimeout(function () { lastTap = null; onTap(px, py); }, 260);
  }
  function startFling(hist) {
    if (hist.length < 2) return;
    var a = hist[0], b = hist[hist.length - 1], dt = b.t - a.t;
    if (dt <= 0 || performance.now() - b.t > 80) return;
    var vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt, last = performance.now();   // пікселі за мс
    if (Math.hypot(vx, vy) < 0.25) return;
    (function step(ts) {
      var d = Math.min(40, ts - last); last = ts;
      view.x += vx * d; view.y += vy * d;
      var f = Math.pow(0.93, d / 16); vx *= f; vy *= f;
      if (clampView()) { vx *= 0.3; vy *= 0.3; }
      draw();
      fling = Math.hypot(vx, vy) > 0.02 ? requestAnimationFrame(step) : 0;
    })(last);
  }
  function onWheel(e) {
    e.preventDefault();
    var k = view.k * (e.deltaY < 0 ? 1.12 : 1 / 1.12), mx = e.clientX, my = e.clientY;
    var wx2 = (mx - view.x) / view.k, wy2 = (my - view.y) / view.k;
    view.k = Math.max(minK(), Math.min(maxK(), k));
    view.x = mx - wx2 * view.k; view.y = my - wy2 * view.k;
    clampView(); queueDraw();
  }

  // ── Час: табори, рух загонів, бій після прибуття ──
  function tick() {
    if (!state || document.hidden || !$('scr-city').classList.contains('on')) return;
    var res = W.tick(state, now());
    if (res.camps.length) save();
    var ev = res.events.filter(function (e) { return e.type === 'battle'; })[0];
    if (ev && !battlePending) {
      battlePending = true;
      save();
      var u = W.unit(state, ev.unit), camp = campById(ev.camp);
      toast((u ? unitName(u) : 'Загін') + ' атакує табір' + (camp ? ' рівня ' + camp.level : ''));
      setTimeout(function () {
        battlePending = false;
        if (!$('scr-city').classList.contains('on')) return;
        startCityBattle(ev.unit, ev.camp);
      }, 1400);
    }
    if (sheet && (sheet.kind === 'unit' || sheet.kind === 'units' || sheet.kind === 'scouts')) renderSheet();
    renderRes(); queueDraw();
  }
  // Поки хтось іде — оновлюємо двічі на секунду; інакше — раз на 10 с (смужки сховищ).
  function refreshTimer() {
    var moving = state && state.units.some(function (u) { return u.path || u.battle; });
    var ms = moving ? 500 : 10000;
    if (timer && timer.ms === ms) return;
    stopTimer();
    timer = { id: setInterval(function () { tick(); refreshTimer(); }, ms), ms: ms };
  }
  function stopTimer() { if (timer) clearInterval(timer.id); timer = 0; }

  // ── Бій із міста (D10, D11, S3) ──
  function startCityBattle(unitId, campId) {
    var opts = G.cityBattle.begin(state, unitId, campId, now());
    save(); stopTimer(); closeSheet();
    G.ui.startBattle({
      create: function () { return G.cityBattle.start(opts); },
      onResult: function (winner) {
        var r = G.cityBattle.finish(state, winner, now());
        save();
        resultNote = r && r.won && r.loot ? 'Перемога! Здобич: ' + Object.keys(r.loot).map(function (k2) { return C.RESOURCE_NAMES[k2].toLowerCase() + ' ' + r.loot[k2]; }).join(', ')
          : r && r.won ? 'Перемога!' : 'Поразка. Загін повертається в місто.';
      },
      onExit: function () {
        if (state.battle && state.battle.phase === 'battle') resultNote = 'Бій покинуто — поразка.';
        G.cityBattle.leave(state, now());
        save();
        open();
        if (resultNote) toast(resultNote);
        resultNote = '';
      }
    });
  }
  var resultNote = '';

  // ── Відкрити / закрити ──
  var firstOpen = true;
  function open() {
    if (!state) load();
    W.tick(state, now());
    place = null; $('cityPill').hidden = true;
    G.ui.show('scr-city');
    resize();
    if (firstOpen) { firstOpen = false; centreOn(HALL[0], HALL[1], Math.min(maxK(), Math.max(minK() * 1.6, 0.55)), false); }   // здалеку: видно місто, ліс і дороги
    renderRes(); renderSheet(); draw();
    refreshTimer();
    tick();
  }
  function leave() { save(); stopTimer(); closeSheet(); G.ui.show('scr-main'); }

  function init() {
    W = G.cityWorld;
    cv = $('cityCanvas'); ctx = cv.getContext('2d');
    $('btnCity').addEventListener('click', open);
    $('cityMenuBtn').addEventListener('click', function () {
      if (sheet && sheet.kind === 'menu') { closeSheet(); return; }
      place = null; $('cityPill').hidden = true; sel.plot = null; sel.unit = null; openSheet('menu'); queueDraw();
    });
    $('cityRes').addEventListener('click', function () { resOpen = !resOpen; renderRes(); });
    $('citySheetBody').addEventListener('click', onSheet);
    $('citySheetClose').addEventListener('click', closeSheet);
    $('citySheetBack').addEventListener('click', function () { sel.plot = null; sel.unit = null; openSheet('menu'); queueDraw(); });
    $('cityPillCancel').addEventListener('click', function () { place = null; $('cityPill').hidden = true; queueDraw(); });
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', function (e) { delete ptrs[e.pointerId]; g = null; });
    cv.addEventListener('wheel', onWheel, { passive: false });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) save();
      else if (state && $('scr-city').classList.contains('on')) tick();
    });
    var rz = 0;
    window.addEventListener('resize', function () {
      clearTimeout(rz);
      rz = setTimeout(function () { if ($('scr-city').classList.contains('on')) { resize(); queueDraw(); } }, 120);
    });
  }

  // Для перевірок у браузері.
  G.cityUi = {
    open: open, state: function () { return state; }, view: view, save: save, tick: tick,
    screenOf: function (r, c) { return [sx(r, c), sy(r, c)]; },
    sel: function () { return { unit: sel.unit, plot: sel.plot, sheet: sheet && sheet.kind, place: place }; },
    centreOn: centreOn, minK: minK, maxK: maxK
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(globalThis.GJ = globalThis.GJ || {});
