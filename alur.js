/* ============================================================
   alur.js — ALUR KERJA GUDANGKU
   ------------------------------------------------------------
   1. DOCK SCAN GLOBAL — satu kolom scan untuk semua halaman.
      Scanner Bluetooth = keyboard-wedge (ketik + Enter). Kalau tiap
      halaman punya input sendiri, petugas harus mengulang ketik untuk
      tiap form. Satu dock global + fokus otomatis tiap pindah halaman.
   2. UNDO — pembatalan aksi terakhir (pindah/masuk/keluar).
      Salah scan saat gudang ramai itu fatal tanpa cara balik.
   3. RIWAYAT PER BARANG — mutasi satu barang, sekali lihat.
   4. KAPASITAS LEVEL — penanda level yang sudah penuh supaya "Masuk"
      ditolak lebih awal dengan pesan jelas.
   Semua menulis lewat GK.* — tidak ada jalur data kedua.
   ============================================================ */
(function () {
  'use strict';

  var undoStack = [];

  function G() { if (typeof GK !== 'undefined' && GK) return GK; return window.GK || null; }
  function esc(x) { return String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function toast(p) { if (typeof window.toast === 'function') window.toast(p); }
  function modal(j, h) { if (typeof window.modal === 'function') window.modal(j, h); }
  function konfirmasi(p, j, ya, l) { if (typeof window.konfirmasi === 'function') window.konfirmasi(p, j, ya, l); }

  /* ============================================================
     1. DOCK SCAN GLOBAL
     ============================================================ */
  /* WAJIB cek id NYATA di index.html — dulu dipakai '#mskProduk',
     '#trfScan', '#petakanScan' yang tidak pernah ada → dock tidak pernah
     mengarah ke halaman itu. */
  var SCAN_TARGET = {
    home: '#scanCepat', scan: '#scanUtama',
    masuk: '#masukScanRak', keluar: '#keluarScanRak',
    pindah: '#pdScanRak', opname: '#opnameScanBarang',
    peta: '#pkScanRak', '3d': '#s3dCari'
  };
  function pasangDock() {
    if (document.getElementById('scanDock')) return;
    var d = document.createElement('div');
    d.id = 'scanDock';
    d.className = 'scan-dock tampil';
    d.innerHTML =
      '<button type="button" class="scan-dock-btn" id="scanDockBtn" aria-label="Proses scan">⌕</button>' +
      '<input type="text" id="scanDockInput" class="scan-dock-input" autocomplete="off" placeholder="Scan / ketik di sini…">' +
      '<button type="button" class="btn-mini" id="scanDockUndo" title="Batalkan aksi terakhir (Ctrl+Z)">↺ Undo</button>';
    document.body.appendChild(d);
    var inp = document.getElementById('scanDockInput');
    document.getElementById('scanDockBtn').onclick = function () { kirimScan(inp.value); inp.value = ''; };
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); kirimScan(inp.value); inp.value = ''; }
    });
    document.getElementById('scanDockUndo').onclick = function () { undo(); };
  }
  function halamanAktif() {
    var p = document.querySelector('.page.active');
    return p ? String(p.id || '').replace('page-', '') : 'home';
  }
  function fokuskanDock() {
    var dock = document.getElementById('scanDock');
    if (!dock) return;
    dock.classList.add('tampil');
    var sel = SCAN_TARGET[halamanAktif()] || '';
    /* WAJIB cek element-nya benar-benar TERLIHAT. Kolom scan opname ada di
       DOM sejak awal tapi panel hitungnya masih display:none → kalau hanya
       "ada di DOM", dock terlihat siap menerima scan padahal tidak ada yang
       akan terjadi. Itu sebabnya scan di opname terasa "sama saja dengan
       menu awal". */
    var el = sel ? document.querySelector(sel) : null;
    var kelihatan = !!el && (el.offsetWidth > 0 || el.offsetHeight > 0);
    dock.classList.toggle('ada-tujuan', kelihatan);
  }
  /* Enter dari scanner diarahkan ke dock, lalu dock meneruskan ke halaman aktif */
  function pasangEnterGlobal() {
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var t = e.target;
      if (!t || t.tagName !== 'INPUT') return;
      if (t.id === 'scanDockInput') return;                 /* sudah ditangani dock */
      var dockInp = document.getElementById('scanDockInput');
      if (!dockInp) return;
      /* kalau input halaman punya aksi sendiri (tombol scan / form), biarkan;
         kalau tidak, teruskan ke dock */
      var adaTombol = t.parentNode && t.parentNode.querySelector('.btn-scan, button');
      if (adaTombol) return;
      kirimScan(t.value);
      t.value = '';
    }, true);
  }
  /* SKU/barcode/nama → produk, lalu fokuskan 3D ke rak-nya */
  function fokuskanDariSKU(teks) {
    var g = G(); if (!g) return;
    var ket = String(teks || '').trim().toLowerCase();
    if (!ket) return;
    var prod = (g.produkList() || []).filter(function (p) {
      return String(p.sku || '').toLowerCase() === ket || String(p.barcode || '') === teks ||
        String(p.nama || '').toLowerCase().indexOf(ket) >= 0;
    })[0];
    if (prod) fokuskanRak(prod.id);
  }

  function kirimScan(teks) {
    var t = String(teks || '').trim();
    if (!t) return;
    var hal = halamanAktif();
    /* Di halaman Opname: kalau belum ada layar hitung terbuka, buka dulu
       sesi yang sedang berjalan. Tanpa ini scan masuk ke input yang tidak
       terlihat (panel masih display:none) dan staff merasa seperti
       scan di menu awal — tidak ada yang terjadi. */
    if (hal === 'opname' && typeof window.siapkanOpnameUntukScan === 'function') {
      window.siapkanOpnameUntukScan();
    }
    var sel = SCAN_TARGET[hal] || '';
    var target = sel ? document.querySelector(sel) : null;
    if (target) {
      target.value = t;
      target.dispatchEvent(new Event('input'));
      /* PENTING: pilih SATU cara. Klik tombol DAN Enter sekaligus memanggil
         handler yang sama dua kali → satu scan terhitung 2x.
         Klik HANYA tombol .btn-scan — jangan tombol lain (mis. #s3dClear
         "BERSIH" yang justru menghapus isi kolom), dan jangan Enter kalau
         inputnya sudah bereaksi pada event 'input'. */
      var btn = target.parentNode && target.parentNode.querySelector('.btn-scan');
      if (btn) btn.click();
      else target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      /* Di halaman 3D, scan juga harus memindahkan kamera ke rak barang itu. */
      if (hal === '3d') fokuskanDariSKU(t);
      return;
    }
    /* fallback: cari produk di seluruh data lalu buka halaman Cari */
    var g = G(); if (!g) return;
    var ket = t.toLowerCase();
    var prod = (g.produkList() || []).filter(function (p) {
      return String(p.sku || '').toLowerCase() === ket || String(p.barcode || '') === t ||
        String(p.nama || '').toLowerCase().indexOf(ket) >= 0;
    })[0];
    if (!prod) { toast('⚠️ "' + t + '" tidak dikenali di halaman ini'); return; }
    if (typeof window.pindahPage === 'function') window.pindahPage('scan');
    var el = document.getElementById('scanUtama');
    if (el) {
      el.value = t;
      el.dispatchEvent(new Event('input'));
      var b = document.getElementById('btnScanUtama');
      if (b) b.click();
    }
    fokuskanRak(prod.id);
  }

  /* Saran #8: hasil scan langsung membawa 3D ke rak barang itu.
     Hanya kalau halaman 3D sedang aktif — kalau tidak, cukup simpan
     "rak terakhir hasil scan" supaya 3D bisa langsung ke sana saat dibuka. */
  var RAK_TERAKHIR = null;
  function fokuskanRak(produkId) {
    var g = G(); if (!g) return;
    /* PREFERRED: rak di lokasi yang sedang aktif. Satu produk bisa ada di
       beberapa cabang; tanpa prioritas ini kamera melompat ke cabang lain. */
    var rakIds = [], dipunyai = {};
    (g.posisiProduk ? g.posisiProduk(produkId) : []).forEach(function (p) {
      if (!dipunyai[p.rak_id]) { dipunyai[p.rak_id] = 1; rakIds.push(p.rak_id); }
    });
    if (!rakIds.length) return;
    var diLokasiIni = rakIds.filter(function (rid) {
      var l = g.lokasiDariRak ? g.lokasiDariRak(rid) : null;
      return !l || l === g.getLokasiAktif();
    });
    var id = (diLokasiIni[0] || rakIds[0]);
    if (window.Scene3D && Scene3D._S && Scene3D._S.rak && !Scene3D._S.rak[id]) {
      /* rak itu di luar scene yang tampil — cari yang memang sedang ada */
      var ada = rakIds.filter(function (rid) { return !!Scene3D._S.rak[rid]; });
      if (!ada.length) return;
      id = ada[0];
    }
    RAK_TERAKHIR = id;
    if (!(document.querySelector('#page-3d.active') && window.Scene3D && Scene3D.fokus)) return;
    var terapkan = function () {
      if (!document.querySelector('#page-3d.active')) return;
      Scene3D.fokus(id);
      toast('🎯 3D: ' + (g.rakLengkap ? g.rakLengkap(id).label : id));
    };
    terapkan();
    /* Scene3D baru selesai build setelah logo/gambar dimuat; build() memanggil
       showRak(null) yang ME-NULL-KAN pilihan. Jadi terapkan sekali lagi
       setelah scene stabil. */
    setTimeout(terapkan, 350);
    setTimeout(terapkan, 900);
  }
  function rakTerakhir() { return RAK_TERAKHIR; }

  /* ============================================================
     2. UNDO
     ============================================================ */
  var BATAS_UNDO = 25;
  function catatUndo(label, fn) {
    undoStack.push({ label: label, undo: fn });
    while (undoStack.length > BATAS_UNDO) undoStack.shift();
    badgeUndo();
  }
  function badgeUndo() {
    var b = document.getElementById('scanDockUndo');
    if (!b) return;
    var n = undoStack.length;
    b.textContent = n ? '↺ Undo (' + n + ')' : '↺ Undo';
  }
  function undo() {
    if (!undoStack.length) { toast('Tidak ada aksi untuk dibatalkan'); return; }
    var a = undoStack[undoStack.length - 1];
    konfirmasi('Batalkan aksi terakhir?\n\n' + a.label, 'Batalkan Aksi', function () {
      try {
        a.undo();
        undoStack.pop();
        badgeUndo();
        toast('↺ Dibatalkan: ' + a.label);
        if (typeof window.renderBeranda === 'function') window.renderBeranda();
      } catch (e) { toast('⚠️ ' + (e && e.message ? e.message : 'Gagal membatalkan')); }
    }, 'Batalkan');
  }
  /* pembalik untuk mutasi tunggal (keluar/masuk). Pindah rak dibatalkan lewat
     menu Pindah karena store tidak punya jalur reverse. */
  function undoMutasi(produk_id, rak_id, tipe, qty, level, slot) {
    var g = G(); if (!g) return;
    if (tipe === 'Masuk') g.kurangStok(produk_id, rak_id, qty, level, slot);
    else if (tipe === 'Keluar' || tipe === 'Rusak' || tipe === 'Servis') g.tambahStok(produk_id, rak_id, level || 1, qty, slot);
    else throw new Error('"' + tipe + '" dibatalkan lewat menunya sendiri');
    g.mutasiTambah(produk_id, rak_id, 'Koreksi', 0, 'Undo', 'Pembatalan ' + tipe, level);
  }

  /* ============================================================
     3. RIWAYAT PER BARANG
     ============================================================ */
  function riwayatBarang(produkId) {
    var g = G(); if (!g) return;
    var prod = (g.produkList() || []).filter(function (p) { return p.id === produkId; })[0];
    var mut = (g.mutasiList(500) || []).filter(function (m) { return m.produk_id === produkId; }).slice(0, 20);
    var html = '<div class="s3d-hint">' + esc(prod ? prod.sku + ' · ' + prod.nama : String(produkId)) + '</div>';
    if (!mut.length) html += '<div class="hint">Belum ada riwayat mutasi untuk barang ini.</div>';
    else {
      html += '<div class="list" style="max-height:46vh;overflow:auto">' + mut.map(function (m) {
        var c = (m.tipe === 'Masuk') ? '#15803d' : (m.tipe === 'Pindah Rak') ? '#1b4b8f' : '#b91c1c';
        return '<div class="item"><div class="item-top">' +
          '<span class="item-judul" style="color:' + c + '">' + esc(m.tipe) + ' · ' + m.qty + ' pcs</span>' +
          '<span class="badge">' + esc(String(m.waktu || '').slice(0, 10)) + '</span></div>' +
          '<div class="item-sub">' + esc(m.dari_label || '') + (m.ke_label ? ' → ' + esc(m.ke_label) : '') + '</div>' +
          (m.alasan ? '<div class="item-sub">catatan: ' + esc(m.alasan) + '</div>' : '') + '</div>';
      }).join('') + '</div>';
    }
    modal('Riwayat Barang', html);
  }

  /* ============================================================
     4. KAPASITAS LEVEL
     ============================================================ */
  var KAPASITAS_LEVEL = 120;
  /* Baca dari store (Pengaturan) kalau tersedia; 0 = batas dimatikan. */
  function refreshKapasitas() {
    var g = G();
    KAPASITAS_LEVEL = g && g.kapasitasLevel ? g.kapasitasLevel() : 120;
    return KAPASITAS_LEVEL;
  }
  function isiLevel(rakId, level) {
    var g = G(); if (!g || !rakId || !level) return 0;
    var per = (g.posisiDiRak ? g.posisiDiRak(rakId) : []).filter(function (p) { return Number(p.level) === Number(level); });
    return per.reduce(function (s, p) { return s + (Number(p.qty) || 0); }, 0);
  }
  /* 0 = batas dimatikan → level tidak pernah dianggap penuh */
  function levelPenuh(rakId, level) {
    if (!KAPASITAS_LEVEL) return false;
    return isiLevel(rakId, level) >= KAPASITAS_LEVEL;
  }
  function pasangPemantau() {
    var PASANGAN = [
    { rak: '#masukRak', level: '#masukLevel' },
    { rak: '#lvRak', level: '#lvTujuan' },
    { rak: '#keluarRak', level: null }
  ];
    setInterval(function () {
      PASANGAN.forEach(function (p) {
        var r = document.querySelector(p.rak), l = document.querySelector(p.level);
        if (!r || !l || !r.value || !l.value) return;
        var q = isiLevel(r.value, l.value);
        var host = l.parentNode;
        if (!host) return;
        var tag = host.querySelector('.s3d-kap');
        if (!tag) { tag = document.createElement('div'); tag.className = 's3d-kap'; host.appendChild(tag); }
        var penuh = !!KAPASITAS_LEVEL && q >= KAPASITAS_LEVEL;
        tag.textContent = KAPASITAS_LEVEL
          ? 'L' + l.value + ' terisi ' + q + '/' + KAPASITAS_LEVEL + (penuh ? ' — PENUH' : '')
          : 'L' + l.value + ' terisi ' + q;
        tag.className = 's3d-kap' + (penuh ? ' penuh' : '');
      });
    }, 1200);
  }

  /* ============================================================
     BOOT
     ============================================================ */
  function boot() {
    refreshKapasitas();
    pasangDock();
    pasangEnterGlobal();
    fokuskanDock();
    pasangPemantau();
    if (typeof window.pindahPage === 'function') {
      var asli = window.pindahPage;
      window.pindahPage = function () {
        var r = asli.apply(this, arguments);
        setTimeout(fokuskanDock, 30);
        return r;
      };
    }
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'z') { e.preventDefault(); undo(); }
    });
    badgeUndo();
  }

  window.GKAlur = {
    catatUndo: catatUndo, undo: undo, undoMutasi: undoMutasi,
    riwayatBarang: riwayatBarang,
    isiLevel: isiLevel, levelPenuh: levelPenuh, KAPASITAS_LEVEL: KAPASITAS_LEVEL,
    kirimScan: kirimScan, pasang: boot,
    rakTerakhir: rakTerakhir, fokuskanRak: fokuskanRak,
    pingKapasitas: function () { refreshKapasitas(); return KAPASITAS_LEVEL; },
    kapasitas: function () { return KAPASITAS_LEVEL; },
    jumlahUndo: function () { return undoStack.length; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();