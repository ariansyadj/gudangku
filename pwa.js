/* ============================================================
   pwa.js — pendaftaran service worker & tombol "Pasang Aplikasi"
   ------------------------------------------------------------
   HANYA jalan di https:// atau localhost. Dari file:// (dibuka
   langsung lewat Files) tidak ada service worker — aplikasi tetap
   berfungsi normal, hanya tidak bisa di-install dan tidak ter-cache.
   ============================================================ */
(function () {
  'use strict';

  var evtPasang = null;          /* event beforeinstallprompt yang disimpan */
  var sudahInstall = false;

  /* Service worker butuh origin yang aman (https / localhost). */
  var bisaSW = ('serviceWorker' in navigator) &&
    (location.protocol === 'https:' ||
     location.hostname === 'localhost' ||
     location.hostname === '127.0.0.1');

  function terpasangSekarang() {
    return window.navigator.standalone === true ||
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  }

  function daftarkanSW() {
    if (!bisaSW) return;
    try {
      navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () {
        /* gagal = aplikasi tetap jalan normal, tidak perlu mengganggu user */
      });
    } catch (e) { /* browser lama */ }
  }

  /* ---------- tombol Pasang ---------- */
  var ID_TOMBOL = 'btnPasang';

  function buatTombol() {
    if (document.getElementById(ID_TOMBOL)) return;
    var b = document.createElement('button');
    b.id = ID_TOMBOL;
    b.type = 'button';
    b.textContent = '📲 Pasang di HP';
    b.style.cssText =
      'position:fixed;right:10px;bottom:64px;z-index:61;display:none;' +
      'padding:10px 14px;border-radius:999px;border:1px solid #1e293b;' +
      'background:#0f172a;color:#e2e8f0;font:inherit;font-size:13px;font-weight:600;' +
      'box-shadow:0 4px 14px rgba(0,0,0,.35);cursor:pointer';
    b.onclick = function () {
      if (evtPasang) {
        evtPasang.prompt();
        evtPasang.userChoice.then(function () { evtPasang = null; });
        return;
      }
      /* iOS tidak punya beforeinstallprompt → kasih petunjuk manual */
      if (typeof window.toast === 'function') {
        window.toast('Ketuk ⬆︎ Bagikan → "Add to Home Screen"');
      }
    };
    document.body.appendChild(b);
  }

  function tampilkan() {
    var b = document.getElementById(ID_TOMBOL);
    if (b && !terpasangSekarang()) b.style.display = '';
  }
  function sembunyikan() {
    var b = document.getElementById(ID_TOMBOL);
    if (b) b.style.display = 'none';
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    evtPasang = e;
    tampilkan();
  });
  window.addEventListener('appinstalled', function () {
    evtPasang = null;
    sudahInstall = true;
    sembunyikan();
    if (typeof window.toast === 'function') window.toast('✅ GudangKu terpasang di HP');
  });

  /* iOS / peramban yang tidak mendukung prompt */
  function cekManual() {
    if (sudahInstall || terpasangSekarang()) return;
    var ua = navigator.userAgent || '';
    var ios = /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var sudahSaja = false;
    try { sudahSaja = localStorage.getItem('gk_pwa_disembunyikan') === '1'; } catch (e) { }
    if (ios && !sudahSaja) setTimeout(tampilkan, 1500);
  }

  function boot() {
    daftarkanSW();
    buatTombol();
    cekManual();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.GKPWA = {
    bisaServiceWorker: bool(bisaSW),
    terpasang: terpasangSekarang,
    pasang: function () {
      var b = document.getElementById(ID_TOMBOL);
      if (b) b.click();
    }
  };

  function bool(x) { return !!x; }
})();