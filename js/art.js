/* GADJEROS — дрібна графіка в SVG: лавр, портрети, предмети магазину, значок звуку. Фони й картки — файли в assets/. */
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

  // Значок вождя варварів для маркера на полі (у нього поки немає картки з артом).
  A.chiefIcon = function () { return A.bust(1); };

  A.speaker = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>' +
    '<path class="wave" d="M16 8.5c1.2 1 1.8 2.2 1.8 3.5s-.6 2.5-1.8 3.5M18.5 6c2 1.6 3 3.6 3 6s-1 4.4-3 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' +
    '<path class="cross" d="M16.5 9.5l5 5m0-5l-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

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
