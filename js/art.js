/* GADJEROS — уся графіка в SVG: сцена головного екрана, предмети магазину, малюнки карток. */
(function (G) {
  'use strict';
  var A = G.art = {};

  // Листя лавра вздовж кривої (квадратична Безьє p0 → p1 → p2).
  function laurel(p0, p1, p2, n, len, fill, edge) {
    var out = '';
    for (var i = 0; i < n; i++) {
      var t = (i + 0.5) / n, u = 1 - t;
      var x = u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0];
      var y = u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1];
      var dx = 2 * u * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
      var dy = 2 * u * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
      var ang = Math.atan2(dy, dx) * 180 / Math.PI;
      var side = i % 2 ? 1 : -1;
      out += '<ellipse cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" rx="' + len + '" ry="' + (len * 0.38).toFixed(1) +
        '" transform="rotate(' + (ang + side * 32).toFixed(1) + ' ' + x.toFixed(1) + ' ' + y.toFixed(1) + ') translate(' + (len * 0.55).toFixed(1) + ' ' + (side * len * 0.25).toFixed(1) + ')"' +
        ' fill="' + fill + '" stroke="' + edge + '" stroke-width="1"/>';
    }
    return out;
  }
  A.laurel = laurel;

  function columns(x0, x1, n, top, bottom, w) {
    var out = '', step = (x1 - x0) / (n - 1);
    for (var i = 0; i < n; i++) {
      var x = x0 + i * step;
      out += '<rect x="' + (x - w / 2) + '" y="' + top + '" width="' + w + '" height="' + (bottom - top) + '" fill="url(#gCol)"/>';
      for (var f = 1; f < 4; f++) {
        out += '<line x1="' + (x - w / 2 + f * w / 4) + '" y1="' + (top + 6) + '" x2="' + (x - w / 2 + f * w / 4) + '" y2="' + (bottom - 6) + '" stroke="#5a4c3e" stroke-width="1.5" opacity=".55"/>';
      }
      out += '<rect x="' + (x - w / 2 - 7) + '" y="' + (top - 12) + '" width="' + (w + 14) + '" height="12" fill="#9c8b72"/>' +
             '<rect x="' + (x - w / 2 - 5) + '" y="' + bottom + '" width="' + (w + 10) + '" height="9" fill="#857561"/>';
    }
    return out;
  }

  function merlons(x0, x1, y, w, gap, h) {
    var out = '';
    for (var x = x0; x < x1; x += w + gap) {
      out += '<rect x="' + x + '" y="' + (y - h) + '" width="' + w + '" height="' + (h + 2) + '" fill="url(#gStone)"/>' +
             '<rect x="' + x + '" y="' + (y - h) + '" width="' + w + '" height="4" fill="#6d6058" opacity=".6"/>';
    }
    return out;
  }

  function banner(x, y, h) {
    var w = 74;
    return '<g>' +
      '<rect x="' + (x - 46) + '" y="' + (y - 8) + '" width="92" height="8" rx="3" fill="#5b4626"/>' +
      '<path d="M' + (x - w / 2) + ' ' + y + 'h' + w + 'v' + h + 'l-' + (w / 2) + ' -26l-' + (w / 2) + ' 26z" fill="url(#gBanner)"/>' +
      '<path d="M' + (x - w / 2 + 7) + ' ' + (y + 6) + 'h' + (w - 14) + 'v' + (h - 18) + 'l-' + (w / 2 - 7) + ' -20l-' + (w / 2 - 7) + ' 20z" fill="none" stroke="#b8954f" stroke-width="1.4" opacity=".85"/>' +
      '<g opacity=".9">' + laurel([x - 22, y + 70], [x - 26, y + 30], [x - 2, y + 22], 6, 9, '#6f6431', '#b8954f') +
                         laurel([x + 22, y + 70], [x + 26, y + 30], [x + 2, y + 22], 6, 9, '#6f6431', '#b8954f') + '</g>' +
      '<text x="' + x + '" y="' + (y + 62) + '" text-anchor="middle" font-family="Georgia,serif" font-size="20" fill="#d8c9a8" letter-spacing="2">G</text>' +
      '</g>';
  }

  // Цезар: погруддя у три чверті, обличчям праворуч. Координати — для сцени 1600×740.
  function caesar() {
    return '<g id="caesar">' +
      // плащ за спиною
      '<path d="M40 740 C60 640 110 570 210 535 C300 505 420 505 520 540 C600 570 650 640 680 740 Z" fill="url(#gCloak)"/>' +
      // кіраса
      '<path d="M150 740 C165 640 205 585 290 560 C340 548 420 548 470 560 C545 585 590 640 600 740 Z" fill="url(#gBronze)"/>' +
      '<path d="M235 640 C280 615 330 612 372 640 M380 640 C420 612 470 615 515 640" fill="none" stroke="#3a2a14" stroke-width="3" opacity=".7"/>' +
      '<path d="M250 690 C300 670 340 672 372 690 M380 690 C410 672 455 670 500 690" fill="none" stroke="#3a2a14" stroke-width="2.5" opacity=".55"/>' +
      '<path d="M376 585 V740" stroke="#3a2a14" stroke-width="2" opacity=".5"/>' +
      '<path d="M215 600 C260 575 330 565 376 566 C430 566 495 578 540 602" fill="none" stroke="#d6b778" stroke-width="1.5" opacity=".55"/>' +
      // наплічник
      '<path d="M455 560 C520 555 580 585 600 640 C560 625 510 620 470 625 Z" fill="#7a5c2e"/>' +
      '<path d="M462 572 C515 570 560 590 584 625" fill="none" stroke="#d6b778" stroke-width="1.2" opacity=".5"/>' +
      // плащ через ліве плече з фібулою
      '<path d="M110 600 C170 545 250 530 320 560 C300 600 280 650 250 740 L95 740 C95 690 98 640 110 600 Z" fill="url(#gCloakFront)"/>' +
      '<path d="M150 610 C180 650 190 700 185 740 M210 580 C230 630 228 690 215 740" fill="none" stroke="#1f0c16" stroke-width="3" opacity=".55"/>' +
      '<circle cx="305" cy="575" r="17" fill="#8a6a34" stroke="#d6b778" stroke-width="1.5"/>' +
      '<circle cx="305" cy="575" r="7" fill="#4a3518"/>' +
      // шия
      '<path d="M305 455 C320 500 318 530 300 562 L440 562 C420 530 415 500 420 450 Z" fill="url(#gSkinDark)"/>' +
      '<path d="M330 548 C360 560 400 560 430 548" fill="none" stroke="#5a3b28" stroke-width="2" opacity=".5"/>' +
      // голова
      '<path d="M262 330 C258 270 290 214 360 204 C410 198 448 225 458 270 C462 288 464 298 470 312 C478 330 488 345 486 356 C484 364 474 366 468 368 C472 376 470 382 466 386 C470 392 468 400 462 404 C466 420 464 438 452 452 C436 468 404 476 372 476 C340 476 312 456 300 430 C292 412 286 398 280 380 C266 366 262 350 262 330 Z" fill="url(#gSkin)"/>' +
      // тінь на щоці й щелепі
      '<path d="M300 430 C318 462 350 476 380 476 C350 462 332 440 326 410 C322 388 318 370 300 362 C292 380 292 405 300 430 Z" fill="#6e4a34" opacity=".45"/>' +
      '<path d="M420 300 C428 330 432 360 440 392 C446 416 446 440 440 455 C454 440 462 420 462 404 C468 398 468 390 466 386 C470 380 472 374 468 368 C450 360 442 340 438 310 Z" fill="#a37a59" opacity=".35"/>' +
      // вухо
      '<path d="M318 350 C300 340 290 356 294 378 C298 400 312 410 324 404 C318 388 318 368 318 350 Z" fill="#a17656"/>' +
      '<path d="M310 362 C304 372 306 388 314 396" fill="none" stroke="#6e4a34" stroke-width="2"/>' +
      // волосся
      '<path d="M262 336 C254 268 292 210 362 202 C414 196 452 222 460 268 C444 252 420 246 398 250 C376 254 350 262 330 286 C318 300 314 320 316 342 C300 336 282 336 262 336 Z" fill="#2b1f19"/>' +
      '<path d="M300 250 C320 236 350 230 380 232 M290 280 C312 262 340 254 366 256" fill="none" stroke="#4a3a2e" stroke-width="2" opacity=".7"/>' +
      // брова, око, ніс, рот
      '<path d="M410 292 C424 284 444 284 458 292" fill="none" stroke="#2b1f19" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M418 312 C428 304 444 304 452 312 C444 318 428 318 418 312 Z" fill="#efe4cc"/>' +
      '<circle cx="440" cy="311" r="4.5" fill="#2b1f19"/>' +
      '<path d="M416 314 C428 322 444 322 454 314" fill="none" stroke="#5a3b28" stroke-width="1.6"/>' +
      '<path d="M458 300 C466 322 476 340 484 354" fill="none" stroke="#6e4a34" stroke-width="2" opacity=".7"/>' +
      '<path d="M466 368 C458 372 452 372 446 368" fill="none" stroke="#5a3b28" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M428 396 C442 392 454 392 466 396" fill="none" stroke="#5a3221" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M436 352 C426 370 424 384 430 396" fill="none" stroke="#6e4a34" stroke-width="1.8" opacity=".6"/>' +
      '<path d="M444 424 C452 428 458 428 462 424" fill="none" stroke="#6e4a34" stroke-width="1.6" opacity=".55"/>' +
      // відблиск вечірнього світла по профілю
      '<path d="M458 270 C462 288 466 300 472 314 C480 332 488 346 486 356" fill="none" stroke="#f1dfb8" stroke-width="2" opacity=".45"/>' +
      // лавровий вінок
      '<path d="M268 330 C290 280 360 248 452 254" fill="none" stroke="#5a4a22" stroke-width="5"/>' +
      laurel([266, 334], [300, 262], [452, 254], 15, 18, '#7b7038', '#c2a45f') +
      '</g>';
  }

  A.scene = function () {
    return '<svg class="scene-svg" viewBox="0 0 1600 740" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<defs>' +
        '<linearGradient id="gSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#170e16"/><stop offset=".45" stop-color="#2c1a27"/><stop offset=".72" stop-color="#4a2f33"/><stop offset="1" stop-color="#6a4a3a"/></linearGradient>' +
        '<radialGradient id="gGlow" cx=".62" cy=".62" r=".5"><stop offset="0" stop-color="#9a6e48" stop-opacity=".35"/><stop offset="1" stop-color="#9a6e48" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="gStone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b403b"/><stop offset="1" stop-color="#2b2421"/></linearGradient>' +
        '<linearGradient id="gCol" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6d604f"/><stop offset=".45" stop-color="#a8977c"/><stop offset="1" stop-color="#5a4e40"/></linearGradient>' +
        '<linearGradient id="gBronze" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b48d4e"/><stop offset=".5" stop-color="#7a5a2c"/><stop offset="1" stop-color="#3c2c16"/></linearGradient>' +
        '<linearGradient id="gCloak" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a1d30"/><stop offset="1" stop-color="#1e0b15"/></linearGradient>' +
        '<linearGradient id="gCloakFront" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6a2840"/><stop offset="1" stop-color="#2d1220"/></linearGradient>' +
        '<linearGradient id="gBanner" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a2240"/><stop offset="1" stop-color="#2a1226"/></linearGradient>' +
        '<linearGradient id="gSkin" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8f654a"/><stop offset=".7" stop-color="#c39a76"/><stop offset="1" stop-color="#d2ad87"/></linearGradient>' +
        '<linearGradient id="gSkinDark" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6e4a34"/><stop offset="1" stop-color="#a87e5c"/></linearGradient>' +
        '<radialGradient id="gVignette" cx=".5" cy=".45" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#0c060b" stop-opacity=".75"/></radialGradient>' +
        '<pattern id="pBricks" width="120" height="56" patternUnits="userSpaceOnUse">' +
          '<rect width="120" height="56" fill="url(#gStone)"/>' +
          '<path d="M0 0.5H120M0 28.5H120M0.5 0V28M60.5 28V56" stroke="#1d1715" stroke-width="2"/>' +
          '<path d="M2 3H58M62 31H118" stroke="#6d6058" stroke-width="1" opacity=".35"/>' +
        '</pattern>' +
      '</defs>' +
      '<rect width="1600" height="740" fill="url(#gSky)"/>' +
      '<rect width="1600" height="740" fill="url(#gGlow)"/>' +
      // далекі пагорби й місто
      '<path d="M0 470 C160 440 260 452 380 430 C480 414 560 436 640 420 L640 520 L0 520 Z" fill="#24161f"/>' +
      '<path d="M1300 430 h30 v-40 h20 v40 h40 v-24 h26 v24 h40 v-60 l20 -16 l20 16 v60 h24 v90 h-220 z" fill="#21141c"/>' +
      // палац
      '<g id="palace">' +
        '<rect x="660" y="285" width="820" height="250" fill="#1a1016"/>' +
        '<path d="M650 262 L1070 150 L1490 262 Z" fill="#8a7b65"/>' +
        '<path d="M690 252 L1070 166 L1450 252 Z" fill="#6c5f4e"/>' +
        '<path d="M650 262 L1070 150 L1490 262" fill="none" stroke="#c2a45f" stroke-width="1.5" opacity=".7"/>' +
        '<circle cx="1070" cy="220" r="20" fill="none" stroke="#c2a45f" stroke-width="1.4" opacity=".6"/>' +
        '<rect x="640" y="262" width="860" height="26" fill="#9c8b72"/>' +
        '<rect x="640" y="286" width="860" height="5" fill="#5e5242"/>' +
        columns(700, 1440, 10, 300, 520, 34) +
        '<rect x="620" y="528" width="900" height="12" fill="#7c6d5a"/>' +
        '<rect x="600" y="540" width="940" height="12" fill="#6a5d4d"/>' +
      '</g>' +
      // кам'яні стіни з бастіонами
      '<g id="walls">' +
        '<rect x="0" y="575" width="1600" height="165" fill="url(#pBricks)"/>' +
        merlons(6, 1600, 577, 64, 46, 34) +
        '<rect x="560" y="500" width="150" height="240" fill="url(#pBricks)"/>' + merlons(560, 700, 502, 36, 21, 28) +
        '<rect x="1430" y="490" width="170" height="250" fill="url(#pBricks)"/>' + merlons(1430, 1600, 492, 36, 21, 28) +
        '<rect x="0" y="575" width="1600" height="3" fill="#c2a45f" opacity=".25"/>' +
        '<path d="M1000 740 V650 a70 70 0 0 1 140 0 V740 Z" fill="#140c10"/>' +
        '<path d="M1000 740 V650 a70 70 0 0 1 140 0 V740" fill="none" stroke="#6d6058" stroke-width="5"/>' +
      '</g>' +
      banner(800, 312, 150) + banner(1340, 312, 150) +
      caesar() +
      '<rect width="1600" height="740" fill="url(#gVignette)"/>' +
      '</svg>';
  };

  // Маленький портрет для табличок і рамки.
  A.bust = function (side) {
    if (side === 1) {
      return '<svg viewBox="0 0 60 60" aria-hidden="true"><rect width="60" height="60" fill="#2a1622"/>' +
        '<path d="M8 60 C12 46 22 42 30 42 C38 42 48 46 52 60 Z" fill="#4a3a2a"/>' +
        '<path d="M18 30 C18 18 24 12 31 12 C39 12 44 19 43 30 C42 40 37 46 30 46 C23 46 18 40 18 30 Z" fill="#b48a68"/>' +
        '<path d="M16 22 C18 10 28 6 34 7 C42 8 46 14 46 22 C40 16 24 16 16 22 Z" fill="#5c4a36"/>' +
        '<path d="M20 34 C22 48 28 52 31 52 C36 52 42 46 42 34 C38 40 26 40 20 34 Z" fill="#3a2a1e"/>' +
        '<circle cx="35" cy="27" r="1.8" fill="#1b120d"/></svg>';
    }
    return '<svg viewBox="0 0 60 60" aria-hidden="true"><rect width="60" height="60" fill="#2a1622"/>' +
      '<path d="M6 60 C10 46 20 42 30 42 C40 42 50 46 54 60 Z" fill="#7a5a2c"/>' +
      '<path d="M6 60 C10 48 16 44 26 44 L20 60 Z" fill="#5a2338"/>' +
      '<path d="M19 30 C19 18 25 12 32 12 C39 12 44 18 44 26 C46 30 47 33 46 34 L44 35 C44 40 40 46 33 46 C26 46 19 40 19 30 Z" fill="#c39a76"/>' +
      '<path d="M18 30 C17 17 24 11 32 11 C38 11 43 14 44 21 C38 18 30 19 25 24 C23 26 22 29 22 31 Z" fill="#2b1f19"/>' +
      '<path d="M18 28 C22 18 30 14 43 17" fill="none" stroke="#8a7a3c" stroke-width="3.5" stroke-dasharray="4 2"/>' +
      '<circle cx="38" cy="27" r="1.8" fill="#2b1f19"/></svg>';
  };

  var ICON_BG = '<rect width="60" height="60" fill="#22131d"/><rect x="2" y="2" width="56" height="56" fill="none" stroke="#5b4626" stroke-width="1"/>';
  var S = 'fill="none" stroke="#d6c4a0" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"';
  var B = 'fill="#8a6a34"';
  var ICONS = {
    scout: '<path d="M30 10 C20 12 15 22 16 34 L14 50 H46 L44 34 C45 22 40 12 30 10 Z" fill="#3e3a30"/><path d="M30 10 C20 12 15 22 16 34 L14 50 H46 L44 34 C45 22 40 12 30 10 Z" ' + S + '/><path d="M23 30 C25 24 35 24 37 30 C35 36 25 36 23 30 Z" fill="#120a0e"/><circle cx="27" cy="30" r="1.4" fill="#d6c4a0"/><circle cx="33" cy="30" r="1.4" fill="#d6c4a0"/>',
    spear: '<path d="M30 52 V14" ' + S + '/><path d="M30 6 L35 16 L30 20 L25 16 Z" ' + B + ' stroke="#d6c4a0" stroke-width="1.5"/><path d="M14 30 C14 24 22 22 22 22 V44 C18 44 14 40 14 30 Z" fill="#5a2338" stroke="#b8954f" stroke-width="1.5"/>',
    legion: '<path d="M16 38 C14 22 22 14 30 14 C38 14 46 22 44 38 Z" ' + B + ' stroke="#d6c4a0" stroke-width="1.8"/><path d="M20 10 C26 4 34 4 40 10 L36 16 H24 Z" fill="#6a2840" stroke="#d6c4a0" stroke-width="1.4"/><path d="M18 36 L22 50 H26 L26 38 M42 36 L38 50 H34 L34 38" ' + S + '/><path d="M16 30 H44" stroke="#3c2c16" stroke-width="2"/>',
    archer: '<path d="M20 8 C40 18 40 42 20 52" ' + S + '/><path d="M20 8 V52" stroke="#b8954f" stroke-width="1.2"/><path d="M14 30 H50" ' + S + '/><path d="M50 30 L44 26 M50 30 L44 34" ' + S + '/><path d="M14 30 L10 26 M14 30 L10 34" stroke="#b8954f" stroke-width="2"/>',
    cavalry: '<path d="M18 52 C18 40 20 30 26 22 L24 12 L30 18 C38 16 46 22 48 30 L50 38 C50 42 46 44 44 40 L40 34 C36 38 34 44 36 52 Z" fill="#4a3a2a" stroke="#d6c4a0" stroke-width="2" stroke-linejoin="round"/><circle cx="36" cy="26" r="1.8" fill="#d6c4a0"/><path d="M26 22 C22 28 20 34 20 40" fill="none" stroke="#6a2840" stroke-width="3"/>',
    ballista: '<path d="M10 40 H50 M16 40 L22 50 M44 40 L38 50" ' + S + '/><path d="M14 22 C24 30 36 30 46 22" ' + S + '/><path d="M14 22 L30 34 L46 22" stroke="#b8954f" stroke-width="1.2" fill="none"/><path d="M30 34 V12 M30 10 L27 15 H33 Z" ' + S + '/><rect x="26" y="34" width="8" height="6" ' + B + '/>',
    ram: '<rect x="8" y="22" width="40" height="12" rx="4" fill="#5a4630" stroke="#d6c4a0" stroke-width="2"/><path d="M48 20 C56 20 56 36 48 36 Z" ' + B + ' stroke="#d6c4a0" stroke-width="1.6"/><circle cx="18" cy="44" r="6" ' + S + '/><circle cx="38" cy="44" r="6" ' + S + '/><path d="M12 22 L20 12 H36 L44 22" ' + S + '/>',
    caesar: null, chief: null
  };

  A.cardIcon = function (key) {
    if (key === 'caesar') return A.bust(0);
    if (key === 'chief') return A.bust(1);
    return '<svg viewBox="0 0 60 60" aria-hidden="true">' + ICON_BG + ICONS[key] + '</svg>';
  };

  A.shopItem = function (kind) {
    var defs = '<defs><linearGradient id="gB2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b48d4e"/><stop offset=".5" stop-color="#7a5a2c"/><stop offset="1" stop-color="#3c2c16"/></linearGradient></defs>';
    if (kind === 'armor') {
      return '<svg viewBox="0 0 120 120" aria-hidden="true">' + defs +
        '<path d="M30 22 C40 16 50 20 60 20 C70 20 80 16 90 22 L102 40 L92 50 V96 C80 104 40 104 28 96 V50 L18 40 Z" fill="url(#gB2)" stroke="#d6b778" stroke-width="1.5"/>' +
        '<path d="M44 46 C50 42 56 42 60 48 C64 42 70 42 76 46 M42 64 C50 60 56 60 60 66 C64 60 70 60 78 64" fill="none" stroke="#3a2a14" stroke-width="2.5"/>' +
        '<path d="M28 96 L26 112 M40 100 L38 114 M52 102 V116 M68 102 V116 M80 100 L82 114 M92 96 L94 112" stroke="#6a2840" stroke-width="6"/></svg>';
    }
    if (kind === 'standard') {
      return '<svg viewBox="0 0 120 120" aria-hidden="true">' +
        '<path d="M60 4 V118" stroke="#8a6a34" stroke-width="4"/><path d="M36 16 H84" stroke="#8a6a34" stroke-width="4"/>' +
        '<path d="M38 18 H82 V86 L60 76 L38 86 Z" fill="#3e1c38" stroke="#c2a45f" stroke-width="1.5"/>' +
        laurel([48, 66], [44, 40], [58, 32], 6, 7, '#6f6431', '#c2a45f') + laurel([72, 66], [76, 40], [62, 32], 6, 7, '#6f6431', '#c2a45f') +
        '<text x="60" y="60" text-anchor="middle" font-family="Georgia,serif" font-size="18" fill="#d8c9a8">G</text></svg>';
    }
    return '<svg viewBox="0 0 120 120" aria-hidden="true">' +
      '<ellipse cx="60" cy="60" rx="44" ry="54" fill="none" stroke="#8a6a34" stroke-width="8"/>' +
      '<ellipse cx="60" cy="60" rx="44" ry="54" fill="none" stroke="#d6b778" stroke-width="1"/>' +
      '<ellipse cx="60" cy="60" rx="38" ry="48" fill="#22131d"/>' +
      laurel([22, 96], [10, 40], [52, 8], 9, 8, '#6f6431', '#c2a45f') + laurel([98, 96], [110, 40], [68, 8], 9, 8, '#6f6431', '#c2a45f') +
      '<path d="M34 104 C38 88 48 82 60 82 C72 82 82 88 86 104 Z" fill="#6d604f"/>' +
      '<path d="M46 60 C46 46 52 38 60 38 C68 38 74 46 74 58 C76 62 76 64 74 65 C73 74 68 80 60 80 C52 80 46 72 46 60 Z" fill="#8f8270"/></svg>';
  };
})(globalThis.GJ = globalThis.GJ || {});
