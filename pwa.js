/* ============================================================
   pwa.js — pendaftaran service worker
   ------------------------------------------------------------
   HANYA jalan di https:// atau localhost. Dari file:// (dibuka
   langsung lewat Files) tidak ada service worker — aplikasi tetap
   berfungsi normal, hanya tidak bisa di-install dan tidak ter-cache.
   ============================================================ */
(function () {
  'use strict';

  var bisaSW = ('serviceWorker' in navigator) &&
    (location.protocol === 'https:' ||
     location.hostname === 'localhost' ||
     location.hostname === '127.0.0.1');

  function daftarkanSW() {
    if (!bisaSW) return;
    try {
      navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () {
        /* gagal = aplikasi tetap jalan normal, tidak perlu mengganggu user */
      });
    } catch (e) { /* browser lama */ }
  }

  function terpasangSekarang() {
    return window.navigator.standalone === true ||
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  }

  window.addEventListener('appinstalled', function () {
    if (typeof window.toast === 'function') window.toast('✅ GudangKu terpasang di HP');
  });

  function boot() { daftarkanSW(); }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.GKPWA = {
    bisaServiceWorker: !!bisaSW,
    terpasang: terpasangSekarang
  };
})();
