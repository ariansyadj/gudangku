/* ============================================================
   sw.js — service worker GudangKu by iNOX
   ------------------------------------------------------------
   TUJUAN: aplikasi harus tetap bisa dibuka & dipakai penuh saat
   gudang tidak ada internet — termasuk halaman 3D.
   Strategi:
     · app shell (index/css/js/icon) -> cache dulu, lalu sajikan dari cache
     · three.min.js & OrbitControls -> wajib cache (besar, rarely berubah)
     · navigasi (NAVIGASI) -> selalu coba jaringan, jatuh ke cache saat offline
     · lain-lain (peta font, dll) -> stale-while-revalidate
   CATATAN: service worker HANYA jalan di https:// atau localhost.
   Dari file:// ( dibuka langsung dari Files ) ia tidak aktif — aplikasinya
   tetap jalan normal, hanya tidak bisa di-install & tidak ter-cache otomatis.
   ============================================================ */
const VERSI = 'gk-v104';
const INTI = 'gk-inti-' + VERSI;
const BESAR = 'gk-besar-' + VERSI;

const SHELL = [
  './',
  './index.html',
  './style.css',
  './scene3d.css',
  './store.js',
  './supa.js',
  './app.js',
  './alur.js',
  './scene3d.js',
  './scene3d-ops.js',
  './qr.js',
  './suara.js',
  './barcode.js',
  './xlsx.js',
  './xlsx-baca.js',
  './manifest.json',
  './ikon/icon-192.png',
  './ikon/icon-512.png',
  './ikon/icon-maskable-512.png',
  './ikon/apple-touch-icon.png'
];
/* berkas besar:Three.js ~600 KB. Kalau gagal di-cache, halaman 3D rusak
   saat offline — jadi dipisah supaya bisa dicek terpisah. */
const BESARAN = [
  './lib/three.min.js',
  './lib/OrbitControls.js',
  './gambar/logo-inox-data.js'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(INTI).then(function (c) {
      /* addAll gagal seluruhnya kalau satu file 404 — pakai add satu per satu
         supaya satu file bermasalah tidak membatalkan semuanya */
      return Promise.all(SHELL.map(function (u) {
        return c.add(new Request(u, { cache: 'reload' })).catch(function () { });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (kunci) {
      return Promise.all(kunci.map(function (k) {
        if (k.indexOf('gk-') === 0 && k !== INTI && k !== BESAR) return caches.delete(k);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function dariCache(req) {
  return caches.match(req, { ignoreSearch: true }).then(function (hit) {
    return hit || fetch(req).then(function (res) {
      if (res && res.status === 200 && res.type === 'basic') {
        const salinan = res.clone();
        caches.open(INTI).then(function (c) { c.put(req, salinan); });
      }
      return res;
    });
  });
}

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;      /* jangan sentuh luar situs */

  /* Halaman: coba jaringan dulu, jatuh ke cache. Ini membuat data/opname
     terbaru tetap muncul begitu ada internet, tapi tetap terbuka offline. */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function (res) {
        const salinan = res.clone();
        caches.open(INTI).then(function (c) { c.put('./index.html', salinan); });
        return res;
      }).catch(function () {
        return caches.match('./index.html', { ignoreSearch: true })
          || caches.match('./').then(function (r) { return r; })
          || Response.error();
      })
    );
    return;
  }

  /* Three.js & logo: offline TIDAK BOLEH gagal */
  if (BESARAN.some(function (u) { return url.pathname.indexOf(u.replace('./', '')) !== -1; })) {
    e.respondWith(
      caches.open(BESAR).then(function (c) {
        return c.match(req, { ignoreSearch: true }).then(function (hit) {
          if (hit) return hit;
          return fetch(req).then(function (res) {
            if (res && res.status === 200) c.put(req, res.clone());
            return res;
          });
        });
      })
    );
    return;
  }

  /* sisanya: sajikan dari cache, perbarui di belakang (stale-while-revalidate) */
  e.respondWith(dariCache(req));
});