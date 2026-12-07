/* GADJEROS — малювання поля на Canvas поверх фону battle_bg. Без тіней і розмиття; фон кешується. */
(function (G) {
  'use strict';
  var R = G.RULES, C = G.CARDS, F = G.FIELD;
  var SIDE = [
    { ring: '#e6dcc6', bar: '#d8c9a8', shot: 'rgba(240,230,205,.95)' },
    { ring: '#a8445f', bar: '#b04a68', shot: 'rgba(200,90,120,.95)' }
  ];
  // Яку частину картки брати в маркер: частка висоти, де починається квадрат (обличчя / головна деталь).
  var FOCUS = { scout: 0.06, spear: 0.07, legion: 0.06, archer: 0.08, cavalry: 0.04, ballista: 0.18, ram: 0.24, caesar: 0.05 };

  var images = {};
  function img(key, src) {
    if (!images[key]) { var i = new Image(); i.decoding = 'async'; i.src = src; images[key] = i; }
    return images[key];
  }
  G.cardSrc = function (key) {
    var n = G.DECKS.player.indexOf(key);
    return n < 0 ? null : 'assets/cards/card_0' + (n + 1) + '_' + key + '.webp';
  };

  function Renderer(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.bg = document.createElement('canvas');
    this.bgImg = img('bg', 'assets/ui/battle_bg.webp');
    var self = this;
    this.bgImg.addEventListener('load', function () { self.drawBg(); });
    Object.keys(C).forEach(function (k) {
      var src = G.cardSrc(k);
      if (src) img(k, src);
      else img(k, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
        G.art.chiefIcon().replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" ')));
    });
  }

  Renderer.prototype.resize = function () {
    var r = this.c.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height); this.dpr = dpr;
    this.c.width = Math.round(this.w * dpr); this.c.height = Math.round(this.h * dpr);
    this.unitR = Math.max(9, this.h * 0.058);
    this.drawBg();
  };

  Renderer.prototype.X = function (fx) { return fx * this.w; };
  Renderer.prototype.Y = function (fy) { return fy * this.h; };

  // Дотик → доріжка й позиція на ній.
  Renderer.prototype.toField = function (clientX, clientY) {
    var r = this.c.getBoundingClientRect();
    var fx = (clientX - r.left) / this.w, fy = (clientY - r.top) / this.h;
    var lane = fy < (F.lanes[0][1][1] + F.lanes[1][1][1]) / 2 - 0.03 ? 0 : 1;
    return { x: G.laneX(lane, fx), lane: lane, own: fx >= 0 && fx < F.ownMax };
  };

  Renderer.prototype.drawBg = function () {
    var b = this.bg, g;
    b.width = this.c.width; b.height = this.c.height;
    g = b.getContext('2d');
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = '#2c2418'; g.fillRect(0, 0, this.w, this.h);
    if (this.bgImg.complete && this.bgImg.naturalWidth) g.drawImage(this.bgImg, 0, 0, this.w, this.h);
  };

  Renderer.prototype.bar = function (g, x, y, w, f, side, label) {
    g.fillStyle = 'rgba(18,9,16,.9)'; g.fillRect(x - w / 2 - 1, y - 4, w + 2, 8);
    g.fillStyle = SIDE[side].bar;
    g.fillRect(x - w / 2, y - 3, Math.max(0, w * f), 6);
    if (label != null) {
      g.font = '600 11px -apple-system, Segoe UI, Roboto, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
      g.fillStyle = 'rgba(18,9,16,.9)'; var tw = g.measureText(label).width;
      g.fillRect(x - tw / 2 - 4, y - 18, tw + 8, 14);
      g.fillStyle = '#e6dcc6'; g.fillText(label, x, y - 5);
    }
  };

  // Вежі намальовані на фоні: гра додає лише здоров'я, позначку сторони й руїни.
  Renderer.prototype.tower = function (g, t) {
    var p = F.lanes[t.lane][t.side === 0 ? 0 : 2];
    var x = this.X(p[0]), y = this.Y(p[1]), s = this.unitR * 1.6;
    if (t.hp <= 0) {
      g.fillStyle = 'rgba(20,14,12,.75)';
      g.beginPath(); g.arc(x, y + s * 0.5, s * 1.3, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#a8445f'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x - s * .6, y); g.lineTo(x + s * .6, y + s); g.moveTo(x + s * .6, y); g.lineTo(x - s * .6, y + s); g.stroke();
      return;
    }
    if (t.hit > 0) { g.fillStyle = 'rgba(255,230,200,.25)'; g.beginPath(); g.arc(x, y + s * .4, s * 1.2, 0, Math.PI * 2); g.fill(); }
    // смужка здоров'я: у верхніх веж — під вежею, у нижніх — над нею
    var by = t.lane === 0 ? y + s * 2.4 : y - s * 1.7, bw = s * 2.6;
    var bx = Math.max(bw / 2 + 3, Math.min(this.w - bw / 2 - 3, x));
    this.bar(g, bx, by, bw, t.hp / t.maxHp, t.side, Math.ceil(t.hp));
  };

  Renderer.prototype.unit = function (g, u, s) {
    var c = C[u.key], col = SIDE[u.side];
    var r = this.unitR * (u.commander ? 1.25 : 1);
    var p = G.unitPoint(u);
    var lunge = u.swing > 0 && !c.ranged ? (u.side === 0 ? 1 : -1) * r * 0.25 : 0;
    var x = this.X(p.fx) + lunge, y = this.Y(p.fy);
    g.fillStyle = '#1a0f17';
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    var im = images[u.key];
    if (im && im.complete && im.naturalWidth) {
      var iw = im.naturalWidth, ih = im.naturalHeight, side = iw * 0.8, sy = ih * (FOCUS[u.key] != null ? FOCUS[u.key] : 0);
      g.save(); g.beginPath(); g.arc(x, y, r - 1.5, 0, Math.PI * 2); g.clip();
      if (G.cardSrc(u.key)) g.drawImage(im, iw * 0.1, sy, side, side, x - r, y - r, r * 2, r * 2);
      else g.drawImage(im, x - r, y - r, r * 2, r * 2);
      g.restore();
    }
    g.lineWidth = u.commander ? 3 : 2.5;
    g.strokeStyle = u.hit > 0 ? '#ffd0c0' : (u.commander ? '#c9a85c' : col.ring);
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
    if (u.side === 1 && !u.commander) { g.strokeStyle = 'rgba(18,9,16,.8)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, r + 1.8, 0, Math.PI * 2); g.stroke(); }
    if (u.commander && G.shieldLeft(s, u.key) > 0) {
      g.setLineDash([4, 3]); g.strokeStyle = u.blocked > 0 ? '#f0dca0' : 'rgba(220,190,110,.95)'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(x, y, r + 5, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    }
    this.bar(g, x, y - r - 6, r * 2, u.hp / u.maxHp, u.side);
  };

  Renderer.prototype.draw = function (s, sel) {
    var g = this.ctx;
    this.state = s;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.bg, 0, 0);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (sel != null) {
      var x1 = this.X(F.ownMax);
      g.fillStyle = 'rgba(240,230,205,.14)'; g.fillRect(0, 0, x1, this.h);
      g.setLineDash([6, 5]); g.strokeStyle = 'rgba(220,190,110,.9)'; g.lineWidth = 1.5;
      g.strokeRect(1, 1, x1 - 2, this.h - 2); g.setLineDash([]);
    }
    var i;
    for (i = 0; i < s.towers.length; i++) this.tower(g, s.towers[i]);
    for (i = 0; i < s.units.length; i++) if (!s.units[i].commander) this.unit(g, s.units[i], s);
    for (i = 0; i < s.units.length; i++) if (s.units[i].commander) this.unit(g, s.units[i], s);
    for (i = 0; i < s.fx.length; i++) {
      var f = s.fx[i], k = 1 - f.t / (f.tower ? 0.2 : 0.25);
      var a = G.lanePoint(f.lane, f.x1), b = G.lanePoint(f.lane, f.x2);
      var px = this.X(a.fx + (b.fx - a.fx) * k), py = this.Y(a.fy + (b.fy - a.fy) * k) - (f.tower ? this.unitR * 0.8 : 0);
      var dx = (b.fx - a.fx) * this.w, dy = (b.fy - a.fy) * this.h, len = Math.max(1, Math.hypot(dx, dy));
      g.strokeStyle = SIDE[f.side].shot; g.lineWidth = 2;
      g.beginPath(); g.moveTo(px - dx / len * 9, py - dy / len * 9); g.lineTo(px, py); g.stroke();
    }
  };

  G.Renderer = Renderer;
})(globalThis.GJ = globalThis.GJ || {});
