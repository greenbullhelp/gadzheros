/* GADJEROS — малювання поля на Canvas. Без тіней і розмиття; фон малюється один раз. */
(function (G) {
  'use strict';
  var R = G.RULES, C = G.CARDS;
  var SIDE = [
    { ring: '#d8c9a8', fill: '#2c2a22', flag: '#d8c9a8', shot: 'rgba(230,220,198,.85)' },
    { ring: '#9b4562', fill: '#2a141f', flag: '#7a2e4a', shot: 'rgba(186,98,128,.9)' }
  ];

  var icons = {};
  function icon(key) {
    if (!icons[key]) {
      var img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
        G.art.cardIcon(key).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" '));
      icons[key] = img;
    }
    return icons[key];
  }

  function Renderer(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.bg = document.createElement('canvas');
    Object.keys(C).forEach(icon);
  }

  Renderer.prototype.resize = function () {
    var r = this.c.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height); this.dpr = dpr;
    this.c.width = Math.round(this.w * dpr); this.c.height = Math.round(this.h * dpr);
    this.wall = Math.max(10, this.h * 0.07);
    this.pad = Math.max(8, this.w * 0.015);
    this.cw = (this.w - this.pad * 2) / R.fieldLen;
    this.laneY = [this.h * 0.31, this.h * 0.71];
    this.unitR = Math.max(9, Math.min(this.cw * 0.42, this.h * 0.085));
    this.drawBg();
  };

  Renderer.prototype.px = function (x) { return this.pad + x * this.cw; };

  Renderer.prototype.toField = function (clientX, clientY) {
    var r = this.c.getBoundingClientRect();
    var x = (clientX - r.left - this.pad) / this.cw, y = clientY - r.top;
    return { x: x, lane: y < this.h / 2 ? 0 : 1, own: x >= 0 && x < R.river - 0.5 };
  };

  Renderer.prototype.drawBg = function () {
    var b = this.bg, w = this.w, h = this.h, dpr = this.dpr;
    b.width = this.c.width; b.height = this.c.height;
    var g = b.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // земля
    var grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#3a3424'); grd.addColorStop(.5, '#443c29'); grd.addColorStop(1, '#353020');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    // дрібна фактура (детермінована)
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    g.fillStyle = 'rgba(20,16,10,.25)';
    for (var i = 0; i < 260; i++) g.fillRect(rnd() * w, rnd() * h, 2, 1);
    g.fillStyle = 'rgba(120,110,70,.12)';
    for (i = 0; i < 160; i++) g.fillRect(rnd() * w, rnd() * h, 3, 1);
    // доріжки
    var self = this;
    this.laneY.forEach(function (y) {
      g.fillStyle = 'rgba(92,76,52,.75)';
      g.fillRect(self.px(0.6), y - self.unitR * 1.25, self.px(R.fieldLen - 0.6) - self.px(0.6), self.unitR * 2.5);
      g.strokeStyle = 'rgba(30,22,14,.5)'; g.lineWidth = 1;
      g.strokeRect(self.px(0.6) + .5, y - self.unitR * 1.25 + .5, self.px(R.fieldLen - 0.6) - self.px(0.6), self.unitR * 2.5);
    });
    // річка й мости
    var rx = this.px(R.river), rw = this.cw * 0.9;
    g.fillStyle = '#28302a'; g.fillRect(rx - rw / 2, 0, rw, h);
    g.fillStyle = 'rgba(160,170,150,.12)';
    for (i = 0; i < 18; i++) g.fillRect(rx - rw / 3 + (i % 3) * rw / 4, (i / 18) * h + 4, rw / 5, 1);
    this.laneY.forEach(function (y) {
      var bh = self.unitR * 2.8;
      g.fillStyle = '#5e4a30'; g.fillRect(rx - rw / 2 - 4, y - bh / 2, rw + 8, bh);
      g.strokeStyle = '#2e2214'; g.lineWidth = 1;
      for (var k = 1; k < 6; k++) { g.beginPath(); g.moveTo(rx - rw / 2 - 4, y - bh / 2 + k * bh / 6); g.lineTo(rx + rw / 2 + 4, y - bh / 2 + k * bh / 6); g.stroke(); }
      g.strokeStyle = 'rgba(201,168,92,.5)'; g.strokeRect(rx - rw / 2 - 4 + .5, y - bh / 2 + .5, rw + 7, bh - 1);
    });
    // кам'яні стіни зверху й знизу
    [0, h - this.wall].forEach(function (y0) {
      g.fillStyle = '#3a312d'; g.fillRect(0, y0, w, self.wall);
      g.strokeStyle = '#1d1715'; g.lineWidth = 1.5;
      var bw = self.wall * 2.2, rows = 2, rh = self.wall / rows;
      for (var r = 0; r < rows; r++) {
        g.beginPath(); g.moveTo(0, y0 + r * rh + .5); g.lineTo(w, y0 + r * rh + .5); g.stroke();
        for (var x = (r % 2) * bw / 2; x < w; x += bw) { g.beginPath(); g.moveTo(x + .5, y0 + r * rh); g.lineTo(x + .5, y0 + (r + 1) * rh); g.stroke(); }
      }
      g.fillStyle = 'rgba(201,168,92,.35)';
      g.fillRect(0, y0 === 0 ? self.wall - 1 : y0, w, 1);
    });
  };

  Renderer.prototype.tower = function (g, t, time) {
    var x = this.px(t.x), y = this.laneY[t.lane], s = this.unitR * 1.7, col = SIDE[t.side];
    if (t.hp <= 0) {
      g.fillStyle = '#2a2420';
      g.beginPath(); g.moveTo(x - s, y + s * .8); g.lineTo(x - s * .4, y); g.lineTo(x + s * .2, y + s * .3); g.lineTo(x + s, y + s * .8); g.fill();
      return;
    }
    g.fillStyle = t.hit > 0 ? '#6a5a50' : '#4e443e';
    g.fillRect(x - s, y - s, s * 2, s * 2);
    g.fillStyle = '#3a312d';
    for (var k = 0; k < 3; k++) g.fillRect(x - s + k * s * 0.8, y - s - s * .28, s * .45, s * .3);
    g.strokeStyle = '#1d1715'; g.lineWidth = 1.5;
    g.strokeRect(x - s + .5, y - s + .5, s * 2 - 1, s * 2 - 1);
    g.beginPath(); g.moveTo(x - s, y); g.lineTo(x + s, y); g.moveTo(x, y - s); g.lineTo(x, y); g.stroke();
    // прапор
    g.fillStyle = col.flag;
    g.fillRect(x - s * .25, y - s * .7, s * .5, s * .9);
    g.strokeStyle = 'rgba(201,168,92,.8)'; g.lineWidth = 1;
    g.strokeRect(x - s * .25 + .5, y - s * .7 + .5, s * .5 - 1, s * .9 - 1);
    this.bar(g, x, y - s - s * .55, s * 2, t.hp / t.maxHp, t.side, Math.ceil(t.hp));
  };

  Renderer.prototype.bar = function (g, x, y, w, f, side, label) {
    g.fillStyle = '#120910'; g.fillRect(x - w / 2, y - 3, w, 6);
    g.fillStyle = side === 0 ? '#c7b58e' : '#9b4562';
    g.fillRect(x - w / 2 + 1, y - 2, Math.max(0, (w - 2) * f), 4);
    if (label != null) {
      g.fillStyle = '#e6dcc6'; g.font = '11px -apple-system, Segoe UI, Roboto, sans-serif'; g.textAlign = 'center';
      g.fillText(label, x, y - 6);
    }
  };

  Renderer.prototype.unit = function (g, u, time) {
    var c = C[u.key], col = SIDE[u.side];
    var r = this.unitR * (u.commander ? 1.3 : 1);
    var lunge = u.swing > 0 && !c.ranged ? (u.side === 0 ? 1 : -1) * r * 0.25 : 0;
    var x = this.px(u.x) + lunge, y = this.laneY[u.lane] + u.offset * this.unitR * 0.55;
    g.fillStyle = col.fill;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    var img = icons[u.key];
    if (img && img.complete && img.naturalWidth) {
      g.save(); g.beginPath(); g.arc(x, y, r - 2, 0, Math.PI * 2); g.clip();
      g.drawImage(img, x - r, y - r, r * 2, r * 2);
      g.restore();
    }
    g.lineWidth = u.commander ? 2.5 : 2;
    g.strokeStyle = u.hit > 0 ? '#e0a0a0' : (u.commander ? '#c9a85c' : col.ring);
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
    if (u.commander) {
      var left = G.shieldLeft(this.state, u.key);
      if (left > 0) {
        g.setLineDash([4, 3]); g.strokeStyle = u.blocked > 0 ? '#f0dca0' : 'rgba(201,168,92,.9)'; g.lineWidth = 1.5;
        g.beginPath(); g.arc(x, y, r + 5, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
      }
    }
    this.bar(g, x, y - r - 6, r * 2, u.hp / u.maxHp, u.side);
  };

  Renderer.prototype.draw = function (s, sel) {
    var g = this.ctx, dpr = this.dpr;
    this.state = s;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.bg, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (sel != null) {
      var x0 = this.px(0.6), x1 = this.px(R.river - 0.5);
      g.fillStyle = 'rgba(216,201,168,.10)';
      g.fillRect(x0, this.wall, x1 - x0, this.h - this.wall * 2);
      g.setLineDash([6, 5]); g.strokeStyle = 'rgba(201,168,92,.7)'; g.lineWidth = 1;
      g.strokeRect(x0 + .5, this.wall + .5, x1 - x0 - 1, this.h - this.wall * 2 - 1); g.setLineDash([]);
    }
    for (var i = 0; i < s.towers.length; i++) this.tower(g, s.towers[i], s.time);
    // спершу звичайні юніти, полководці зверху
    for (i = 0; i < s.units.length; i++) if (!s.units[i].commander) this.unit(g, s.units[i], s.time);
    for (i = 0; i < s.units.length; i++) if (s.units[i].commander) this.unit(g, s.units[i], s.time);
    // постріли
    for (i = 0; i < s.fx.length; i++) {
      var f = s.fx[i], p = 1 - f.t / (f.tower ? 0.2 : 0.25);
      var fx = this.px(f.x1 + (f.x2 - f.x1) * p), fy = this.laneY[f.lane] - (f.tower ? this.unitR : 0);
      g.strokeStyle = SIDE[f.side].shot; g.lineWidth = 2;
      g.beginPath(); g.moveTo(fx - (f.side === 0 ? 8 : -8), fy); g.lineTo(fx, fy); g.stroke();
    }
  };

  G.Renderer = Renderer;
})(globalThis.GJ = globalThis.GJ || {});
