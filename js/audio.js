/* GADJEROS — музика. Старт після першого дотику (вимога браузерів), кнопка звуку на кожному екрані.
   Якщо файлу немає, гра працює далі без звуку. */
(function (G) {
  'use strict';
  var TRACKS = { menu: 'assets/audio/menu_theme.mp3', battle: 'assets/audio/battle_theme.mp3' };
  var KEY = 'gadjeros.muted';
  var players = {}, broken = {}, current = null, unlocked = false, muted = false, hidden = false;

  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) { /* приватний режим */ }

  function player(name) {
    if (!players[name]) {
      var a = new Audio();
      a.loop = true;
      a.preload = 'none';
      a.addEventListener('error', function () { broken[name] = true; });
      a.src = TRACKS[name];
      players[name] = a;
    }
    return players[name];
  }

  function sync() {
    Object.keys(players).forEach(function (n) {
      if (n !== current || muted || hidden || !unlocked) players[n].pause();
    });
    if (!current || muted || hidden || !unlocked || broken[current]) return;
    var a = player(current);
    if (a.paused) {
      var p = a.play();
      if (p && p.catch) p.catch(function () { /* немає файлу або браузер ще не дозволив */ });
    }
  }

  function paint() {
    var btns = document.querySelectorAll('.mute');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('off', muted);
      btns[i].setAttribute('aria-pressed', muted ? 'true' : 'false');
      btns[i].setAttribute('aria-label', muted ? 'Увімкнути звук' : 'Вимкнути звук');
    }
  }

  G.music = {
    // Яку музику грати: 'menu' (головний екран і магазин) чи 'battle'.
    use: function (name) {
      if (name === current) { sync(); return; }
      var prev = current;
      current = name;
      if (prev && players[prev]) { players[prev].pause(); if (prev === 'battle') players[prev].currentTime = 0; }
      sync();
    },
    toggle: function () {
      muted = !muted;
      try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) { /* приватний режим */ }
      paint(); sync();
    },
    state: function () {
      var a = current && players[current];
      return { current: current, unlocked: unlocked, muted: muted, playing: !!(a && !a.paused), broken: !!broken[current] };
    },
    init: function () {
      function unlock() {
        if (unlocked) return;
        unlocked = true;
        sync();
      }
      document.addEventListener('pointerdown', unlock, true);
      document.addEventListener('keydown', unlock, true);
      document.addEventListener('visibilitychange', function () { hidden = document.hidden; sync(); });
      document.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('.mute')) { unlocked = true; G.music.toggle(); }
      });
      paint();
    }
  };
})(globalThis.GJ = globalThis.GJ || {});
