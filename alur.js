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
  var SCAN_TARGET = {
    home: '#scanCepat', scan: '#scanUtama', masuk: '#mskProduk',
    keluar: '#keluarProduk', pindah: '#pdScanRak', transfer: '#trfScan',
    opname: '#opnameScanBarang', peta: '#petakanScan', produk: '#pkCari'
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
    dock.classList.toggle('ada-tujuan', !!document.querySelector(SCAN_TARGET[halamanAktif()] || ''));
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
  function kirimScan(teks) {
    var t = String(teks || '').trim();
    if (!t) return;
    var target = document.querySelector(SCAN_TARGET[halamanAktif()] || '');
    if (target) {
      target.value = t;
      target.dispatchEvent(new Event('input'));
      var btn = target.parentNode && target.parentNode.querySelector('.btn-scan, button');
      if (btn) btn.click();
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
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
  }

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
  function isiLevel(rakId, level) {
    var g = G(); if (!g || !rakId || !level) return 0;
    var per = (g.posisiDiRak ? g.posisiDiRak(rakId) : []).filter(function (p) { return Number(p.level) === Number(level); });
    return per.reduce(function (s, p) { return s + (Number(p.qty) || 0); }, 0);
  }
  function levelPenuh(rakId, level) { return isiLevel(rakId, level) >= KAPASITAS_LEVEL; }
  function pasangPemantau() {
    var PASANGAN = [{ rak: '#mskRak', level: '#mskLevel' }, { rak: '#lvRak', level: '#lvTujuan' }];
    setInterval(function () {
      PASANGAN.forEach(function (p) {
        var r = document.querySelector(p.rak), l = document.querySelector(p.level);
        if (!r || !l || !r.value || !l.value) return;
        var q = isiLevel(r.value, l.value);
        var host = l.parentNode;
        if (!host) return;
        var tag = host.querySelector('.s3d-kap');
        if (!tag) { tag = document.createElement('div'); tag.className = 's3d-kap'; host.appendChild(tag); }
        tag.textContent = 'L' + l.value + ' terisi ' + q + '/' + KAPASITAS_LEVEL + (q >= KAPASITAS_LEVEL ? ' — PENUH' : '');
        tag.className = 's3d-kap' + (q >= KAPASITAS_LEVEL ? ' penuh' : '');
      });
    }, 1200);
  }

  /* ============================================================
     BOOT
     ============================================================ */
  function boot() {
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
    jumlahUndo: function () { return undoStack.length; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();