/* ============================================================
   scene3d-ops.js — OPERASI LANGSUNG DARI TAMPILAN 3D
   ------------------------------------------------------------
   Aturan(main):
   1. Semua tulisan HANYA lewat GK.* — tidak ada jalur kedua,
      jadi hak akses, log, mutasi, dan opname tetap konsisten dgn menu.
   2. Memakai modal()/konfirmasi() milik app — tidak inventing UI baru.
   3. window.confirm() TIDAK dipakai (tidak jalan di iOS WebView).
   4. Setelah berhasil → Scene3D.perbarui() supaya 3D ikut berubah.
   ============================================================ */
(function () {
  'use strict';

  var S = function () { return (window.Scene3D && window.Scene3D._S) || null; };
  /* JEB AKAN: store.js memakai `const GK = (() => {...})()` di tingkat skrip →
     itu hanya binding leksikal GLOBAL, BUKAN properti window. Jadi `window.GK`
     bisa undefined padahal `GK` plainly ada. Resolve lewat typeof, bukan window.
     (nama helper sengaja BUKAN GK, supaya tidak menimpa binding itu) */
  function G() {
    if (typeof GK !== 'undefined' && GK) return GK;      /* eslint-disable-line no-undef */
    return window.GK || null;
  }
  function adaGK() { return !!G(); }
  function esc(x) { return String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function toast(p) { if (typeof window.toast === 'function') window.toast(p); }
  function num(n) { return String(n == null ? 0 : n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }

  function rakInfo(rakId) {
    var s = S(); if (!s || !s.D) return null;
    return s.D.rak.filter(function (r) { return r.id === rakId; })[0] || null;
  }
  function levelCount(rakId) { var r = rakInfo(rakId); return r ? (r.level_count || 1) : 1; }

  /* daftar <option> produk. mode 'rak' = hanya yang ada di rak ini */
  function opsiProduk(rakId, mode) {
    var s = S(), out = '', seen = {};
    if (mode === 'rak') {
      var per = (s.D.isi[rakId] || {});
      Object.keys(per).forEach(function (lv) {
        per[lv].forEach(function (p) {
          var k = p.produk_id || p.sku;
          if (seen[k]) return;
          seen[k] = 1;
          out += '<option value="' + esc(k) + '">' + esc(p.sku + ' · ' + p.nama) + ' (' + num(qtyDiRak(rakId, k)) + ' pcs)</option>';
        });
      });
    } else {
      /* CATATAN: S.D.produk (dari scene3d.bangunData) memakai field `id`,
         BUKAN `produk_id`. Kalau salah, value dropdown kosong dan user
         selalu kena pesan "Pilih barang dulu" walau dropdown berisi. */
      (s.D.produk || []).forEach(function (p) {
        var k = p.id || p.produk_id || p.sku;
        if (seen[k]) return; seen[k] = 1;
        out += '<option value="' + esc(k) + '">' + esc(p.sku + ' · ' + p.nama) + '</option>';
      });
    }
    return out || '<option value="">— belum ada barang —</option>';
  }
  /* total qty satu produk di seluruh level rak tsb */
  function qtyDiRak(rakId, pid) {
    var s = S(), per = (s.D.isi[rakId] || {}), tot = 0;
    Object.keys(per).forEach(function (lv) {
      per[lv].forEach(function (p) { if ((p.produk_id || p.sku) === pid) tot += p.qty; });
    });
    return tot;
  }
  /* qty sistem untuk satu (rak, produk, level, kotak) — sama dengan menu */
  function qtyPosisi(rakId, pid, lv, sl) {
    var per = (S().D.isi[rakId] || {});
    var arr = per[lv] || [];
    var t = 0;
    arr.forEach(function (p) { if (p.produk_id === pid && (p.slot || '') === (sl || '')) t += Number(p.qty) || 0; });
    return t;
  }

  /* level tempat produk berada (unique, urut) */
  function levelProduk(rakId, pid) {
    var s = S(), per = (s.D.isi[rakId] || {}), out = [];
    Object.keys(per).forEach(function (lv) {
      if (per[lv].some(function (p) { return (p.produk_id || p.sku) === pid; })) out.push(Number(lv));
    });
    return out.sort(function (a, b) { return a - b; });
  }
  function opsiLevel(n, tanpa) {
    var out = '';
    for (var i = 1; i <= n; i++) {
      if (tanpa && tanpa.indexOf(i) >= 0) continue;
      out += '<option value="' + i + '">L' + i + '</option>';
    }
    return out || '<option value="">— tidak ada —</option>';
  }
  function opsiRak(asalId) {
    var s = S(), out = '';
    (s.D.rak || []).forEach(function (r) {
      if (r.id === asalId) return;
      out += '<option value="' + esc(r.id) + '">' + esc(r.kode + ' · ' + (r.label || '')) + '</option>';
    });
    return out || '<option value="">— tidak ada rak lain —</option>';
  }

  /* ---------- kaki modal: satu form generik ---------- */
  /* rows: [{id,label,html}]  jalankan: fn(values) -> {ok,pesan} | null (stay) */
  function form(judul, sub, rows, jalankan, labelYa) {
    var html = (sub ? '<div class="s3d-hint">' + sub + '</div>' : '');
    rows.forEach(function (r) {
      html += '<div class="s3d-f"><label>' + esc(r.label) + '</label>' + r.html + '</div>';
    });
    html += '<div class="s3d-f"><div style="display:flex;gap:8px;margin-top:6px">' +
      '<button type="button" class="btn-outline" style="flex:1" id="s3dBatal">Batal</button>' +
      '<button type="button" class="btn-primary" style="flex:1" id="s3dYa">' + esc(labelYa || 'Simpan') + '</button>' +
      '</div></div>';
    window.modal(judul, html);
    setTimeout(function () {
      var y = document.getElementById('s3dYa'), b = document.getElementById('s3dBatal');
      if (b) b.onclick = function () { window.tutupModal(); };
      if (y) y.onclick = function () {
        var v = {};
        rows.forEach(function (r) { var el = document.getElementById(r.id); v[r.id] = el ? el.value : ''; });
        var h = jalankan(v);
        if (h === 'tutup') { window.tutupModal(); return; }
        if (h && h.ok === false) { toast('⚠️ ' + (h.pesan || 'Gagal')); return; }   /* stay + pesan */
        window.tutupModal();
        toast('✅ ' + (h && h.pesan ? h.pesan : 'Tersimpan'));
        if (window.Scene3D && window.Scene3D.perbarui) window.Scene3D.perbarui();
      };
      if (rows[0] && rows[0].id && rows[0].focus !== false) {
        var f = document.getElementById(rows[0].id);
        if (f && f.focus) try { f.focus(); } catch (e) { }
      }
    }, 40);
  }

  /* ---------- pilihan yang diketuk user di 3D ----------
     Kalau user mengetuk barang lalu level, form operasi harus terisi sesuai
     itu — tidak boleh user pilih ulang dari daftar. Kalau belum ada yang
     diketuk,-user bisa scan barcode/SKU dari kolom scan di dalam form. */
  var PILIH = null;
  function setPilihan(p) { PILIH = p || null; }
  function barisScan(placeholder) {
    return '<div class="s3d-f"><label>Scan / ketik SKU</label>' +
      '<input id="s3dScan" type="text" inputmode="search" autocomplete="off" placeholder="' +
      esc(placeholder || 'scan barcode atau ketik SKU…') + '"></div>';
  }
  /* Pasang handler scan. Delegasi di #modalBody (bukan addEventListener per
     elemen) supaya tetap bekerja walau form digambar ulang — dan tetap hidup
     walau listener hilang saat innerHTML diganti. */
  var scanDelegasiPasang = false;
  /* ============================================================
     PENCARIAN BARANG \u2014 berlaku di SEMUA form 3D: Pindah, Pindah Level,
     Masuk, Keluar, Retur (dan Opname lewat form yang sama).
     Dulu hanya cocok SKU atau barcode PERSIS, jadi mengetik NAMA produk
     sering tidak ketemu padahal produknya ada di rak itu juga.
     Urutan kecocokan (skor tinggi lebih dulu):
       100 SKU persis > 95 barcode persis > 80 nama diawali
        70 SKU diawali > 60 varian diawali > 50 muncul di field mana pun
     Dropdown "Barang" juga ikut DISARING, jadi hasilnya bisa dipilih
     tanpa scroll panjang. */
  function cariProduk(teks) {
    var semua = (G().produkList ? G().produkList() : []) || [];
    var k = String(teks == null ? '' : teks).trim().toLowerCase();
    if (!k) return [];
    var hasil = [];
    semua.forEach(function (x) {
      var sku = String(x.sku || '').toLowerCase();
      var nama = String(x.nama || '').toLowerCase();
      var varian = String(x.varian || '').toLowerCase();
      var kat = String(x.kategori || '').toLowerCase();
      var gabung = [sku, nama, varian, kat].join(' · ');
      var skor = 0;
      if (sku === k) skor = 100;
      else if (String(x.barcode || '') === String(teks).trim()) skor = 95;
      else if (nama.indexOf(k) === 0) skor = 80;
      else if (sku.indexOf(k) === 0) skor = 70;
      else if (varian.indexOf(k) === 0) skor = 60;
      else if (gabung.indexOf(k) >= 0) skor = 50;
      if (skor) hasil.push({ p: x, s: skor });
    });
    hasil.sort(function (a, b) { return b.s - a.s; });
    return hasil.map(function (h) { return h.p; });
  }

  /* Saring <option> dropdown Barang, dan KEMBALIKAN pilihan sebelumnya kalau
     produk itu masih ada di daftar baru. */
  function saringOpsiBarang(selId, daftar, maks) {
    var sel = document.getElementById(selId);
    if (!sel) return null;
    var sebelumnya = sel.value;
    var banyak = Math.min(daftar.length, maks || 60);
    var html = '';
    for (var i = 0; i < banyak; i++) {
      var x = daftar[i];
      html += '<option value="' + esc(x.id) + '">' +
        esc([x.sku, x.nama, x.varian].filter(Boolean).join(' · ')) + '</option>';
    }
    if (!daftar.length) html = '<option value="">— tidak ada produk cocok —</option>';
    sel.innerHTML = html;
    if (sebelumnya && Array.prototype.some.call(sel.options,
        function (o) { return o.value === String(sebelumnya); })) sel.value = String(sebelumnya);
    return daftar.length === 1 ? daftar[0] : null;
  }

  function pasangScan(rakId, pilihkan, selBarang) {
    SCAN.rak = rakId; SCAN.pilih = pilihkan;
    SCAN.selBarang = selBarang || SCAN.selBarang;
    if (scanDelegasiPasang) return;
    scanDelegasiPasang = true;
    var w = document.getElementById('modalBody');
    if (!w || !w.addEventListener) { scanDelegasiPasang = false; return; }
    var jalankanScan = function () { SCAN.jalankan(); };
    w.addEventListener('change', function (e) {
      if (e.target && e.target.id === 's3dScan') jalankanScan();
    });
    w.addEventListener('input', function (e) {
      if (e.target && e.target.id === 's3dScan') jalankanScan();
    });
    w.addEventListener('keydown', function (e) {
      if (e.target && e.target.id === 's3dScan' && e.key === 'Enter') { e.preventDefault(); jalankanScan(); }
    });
  }
  var SCAN = { rak: null, pilih: null, selBarang: null, jalankan: function () {
    var el = document.getElementById('s3dScan');
    if (!el) return;
    var ketik = String(el.value || '').trim();
    if (!ketik) return;
    /* Cari by SKU / barcode / NAMA / VARIAN / KATEGORI — bukan cuma SKU. */
    var daftar = cariProduk(ketik);
    if (!daftar.length && G().produkByBarcode) {
      var byBar = G().produkByBarcode(ketik);
      if (byBar) daftar = [byBar];
    }
    /* Saring dropdown Barang. Kalau hasilnya tepat satu, langsung pilih
       supaya tidak perlu ketuk lagi. */
    var tunggal = null;
    if (SCAN.selBarang) tunggal = saringOpsiBarang(SCAN.selBarang, daftar);
    var prod = tunggal || daftar[0];
    if (!prod) {
      if (SCAN.selBarang) saringOpsiBarang(SCAN.selBarang, []);
      toast('⚠️ "' + ketik + '" tidak cocok SKU, barcode, maupun nama produk');
      return;
    }
    if (daftar.length > 1) toast(daftar.length + ' produk cocok — pilih dari daftar Barang');
    /* Level tempat produk itu berada (terendah yang terisi), supaya kolom
       Level Asal langsung terisi sesuai kenyataan rak. */
    var Lv = null;
    var per = (S().D.isi[SCAN.rak] || {});
    var id = prod.id || prod.sku;
    Object.keys(per).forEach(function (lv) {
      if (per[lv].some(function (p) { return (p.produk_id || p.sku) === id; })) {
        if (Lv === null || Number(lv) < Number(Lv)) Lv = Number(lv);
      }
    });
    SCAN.pilih && SCAN.pilih(id, Lv);
  } };

  function pasangScanLegacy(rakId, pilihkan) {
    setTimeout(function () {
      var el = document.getElementById('s3dScan');
      if (!el || !el.addEventListener) return;
      var jalankan = function () {
        var q = String(el.value || '').trim().toLowerCase();
        if (q.length < 1) return;
        var prod = (G().produkList ? G().produkList() : []).filter(function (x) {
          return String(x.sku || '').toLowerCase() === q || String(x.barcode || '') === q ||
            String(x.nama || '').toLowerCase().indexOf(q) >= 0;
        })[0];
        if (!prod && G().produkByBarcode) prod = G().produkByBarcode(el.value.trim());
        if (!prod) { toast('⚠️ SKU tidak ditemukan'); return; }
        var per = (S().D.isi[rakId] || {});
        var lv = 0, sl = '';
        for (var i = 1; i <= 99; i++) {
          var arr = per[i] || [];
          for (var j = 0; j < arr.length; j++) {
            if (arr[j].produk_id === prod.id) { lv = i; sl = arr[j].slot || ''; break; }
          }
          if (lv) break;
        }
        setPilihan({ pid: prod.id, level: lv, slot: sl });
        toast('✅ Dipilih: ' + prod.sku + (lv ? ' (L' + lv + ')' : ' (belum ada di rak ini)'));
        pilihkan(prod.id, lv, sl);
      };
      el.addEventListener('change', jalankan);
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); jalankan(); } });
    }, 45);
  }
  /* pasang pilihan otomatis untuk sebuah select */
  /* Bangun ulang <option> sebuah select Level TETAP MEMULIHKAN pilihan yang
     sedang aktif kalau level itu masih ada. Tanpa ini, setiap building ulang
     (ganti barang, hasil scan, timer) memaksa balik ke level PERTAMA \u2014 user
     sudah pilih L2 tapi sistem tetap memakai L1.
     Dipakai di semua form 3D: Pindah, Pindah Level, Masuk, Keluar, Retur. */
  function isiOpsiLevel(sel, html) {
    if (!sel) return;
    var sebelumnya = sel.value;
    sel.innerHTML = html;
    if (sebelumnya && Array.prototype.some.call(sel.options || [],
        function (o) { return o.value === String(sebelumnya); })) sel.value = String(sebelumnya);
  }

  function pasangOpsi(id, pid) {
    setTimeout(function () {
      var el = document.getElementById(id);
      if (!el || !pid) return;
      var ok = Array.prototype.some.call(el.options || [], function (o) { return o.value === String(pid); });
      if (ok) { el.value = String(pid); if (el.dispatchEvent) el.dispatchEvent(new Event('change')); }
    }, 45);
  }

  /* ---------- 1. PINDAH RAK ---------- */
  /* total qty satu produk di SATU level (termasuk yang di kotak).
     Dipakai Keluar & Pindah: tanpa ini, "stok tidak cukup" dibandingkan
     dengan total rak — user bisa輸入 melebihi L2 dan sisanya diambil L1. */
  function qtyDiLevel(rakId, pid, lv) {
    var arr = (S().D.isi[rakId] || {})[lv] || [];
    return arr.filter(function (p) { return (p.produk_id || p.sku) === pid; })
      .reduce(function (t, p) { return t + (Number(p.qty) || 0); }, 0);
  }
  /* Level TUJUAN di rak tujuan. Opsi pertama = "sama dengan level asal"
     supaya perilaku lama (level asal dipertahankan) tetap jadi bawaan. */
  function opsiLevelTujuan(rakAsal) {
    var tujuan = (S().D.rak || []).filter(function (r) { return r.id !== rakAsal; })[0];
    var n = tujuan ? (tujuan.level_count || 1) : 1;
    var out = '<option value="">Sama dengan level asal</option>';
    for (var i = 1; i <= n; i++) out += '<option value="' + i + '">Level ' + i + '</option>';
    return out;
  }

  /* <option> level yang benar-benar berisi produk ini di rak tsb */
  function opsiLevelIsi(rakId, pid) {
    if (!pid) return '<option value="">— pilih barang dulu —</option>';
    var lv = levelProduk(rakId, pid);
    if (!lv.length) return '<option value="">— barang ini tidak ada di rak ini —</option>';
    return lv.map(function (n) {
      return '<option value="' + n + '">L' + n + ' · ' + qtyDiLevel(rakId, pid, n) + ' pcs</option>';
    }).join('');
  }

  /* ---------- 1. PINDAH RAK ---------- */
  function pindahRak(rakId, pil) {
    setPilihan(pil);
    var awal = (pil && pil.pid) || (S().pilih && S().pilih.pid) || '';
    form('Pindah barang', 'Level &amp; kotak asal dipertahankan — barang pindah ke level yang sama di rak tujuan. ' +
      'Pilih level asal: barang yang sama bisa ada di beberapa level.',
      [
        { id: 's3dScan', label: 'Scan / ketik SKU atau nama produk', html: '<input id="s3dScan" type="text" autocomplete="off" placeholder="scan / ketik SKU, barcode, atau NAMA PRODUK…">' },
        { id: 's3dPR', label: 'Barang', html: '<select id="s3dPR">' + opsiProduk(rakId, 'rak') + '</select>' },
        { id: 's3dPQ', label: 'Jumlah', html: '<input id="s3dPQ" type="number" inputmode="numeric" min="1" step="1" value="1">' },
        { id: 's3dPL', label: 'Dari level (wajib)', html: '<select id="s3dPL">' + opsiLevelIsi(rakId, awal) + '</select>' },
        { id: 's3dPD', label: 'Ke rak', html: '<select id="s3dPD">' + opsiRak(rakId) + '</select>' },
        { id: 's3dPT', label: 'Ke level', html: '<select id="s3dPT">' + opsiLevelTujuan(rakId, awal) + '</select>' }
      ],
      function (v) {
        var q = Number(v.s3dPQ) || 0;
        if (!v.s3dPR) return { ok: false, pesan: 'Pilih barang dulu' };
        if (!v.s3dPD) return { ok: false, pesan: 'Pilih rak tujuan' };
        if (!q || q < 1) return { ok: false, pesan: 'Jumlah harus lebih dari 0' };
        var lv = Number(v.s3dPL);
        if (!lv) return { ok: false, pesan: 'Pilih level asal dulu' };
        var sisa = qtyDiLevel(rakId, v.s3dPR, lv);
        if (!sisa) return { ok: false, pesan: 'Barang ini tidak ada di L' + lv };
        if (q > sisa) return { ok: false, pesan: 'Stok di L' + lv + ' hanya ' + sisa + ' pcs' };
        var lvT = (v.s3dPT === '' || v.s3dPT === undefined) ? '' : Number(v.s3dPT);
        var r = G().pindahRak(v.s3dPR, rakId, v.s3dPD, q, 'Dari 3D', lv, lvT);
        if (!r || !r.ok) return r;
        return { pesan: r.qty + ' pcs L' + lv + ' ' + r.dari + ' → ' + r.ke + ' L' + (lvT || lv) };
      }, 'Pindahkan');
    /* jumlah dibatasi sisa di level yang dipilih */
    setTimeout(function () {
      var b = document.getElementById('s3dPR'), q = document.getElementById('s3dPQ'), lv = document.getElementById('s3dPL');
      if (!b || !b.addEventListener) return;
      var set = function () {
        var n = Number(lv && lv.value) || 0;
        var s = n ? qtyDiLevel(rakId, b.value, n) : 0;
        if (q) { q.max = Math.max(1, s); q.value = Math.min(Number(q.value) || 1, Math.max(1, s)); }
      };
      b.addEventListener('change', function () { isiOpsiLevel(lv, opsiLevelIsi(rakId, b.value)); set(); });
      if (lv && lv.addEventListener) lv.addEventListener('change', set);
      /* rak tujuan berubah -> level tujuan ikut dibangun ulang (tiap rak beda tinggi) */
      var d = document.getElementById('s3dPD'), lt = document.getElementById('s3dPT');
      if (d && lt && d.addEventListener) d.addEventListener('change', function () {
        lt.innerHTML = opsiLevelTujuan(d.value);
      });
      set();
    }, 60);
    pasangScan(rakId, function (pid) { pasangOpsi('s3dPR', pid); }, 's3dPR');
    if (pil && pil.pid) pasangOpsi('s3dPR', pil.pid);
  }

  /* ---------- 2. PINDAH LEVEL ---------- */
  function pindahLevel(rakId, pil) {
    setPilihan(pil);
    form('Pindah level dalam rak', 'Barang tetap di rak yang sama, hanya level yang berubah. Level asal terisi dari yang diketuk.',
      [
        { id: 's3dScan', label: 'Scan / ketik SKU atau nama produk', html: '<input id="s3dScan" type="text" autocomplete="off" placeholder="scan / ketik SKU, barcode, atau NAMA PRODUK…">' },
        { id: 's3dL1', label: 'Barang', html: '<select id="s3dL1">' + opsiProduk(rakId, 'rak') + '</select>', focus: false },
        { id: 's3dLF', label: 'Dari level', html: '<select id="s3dLF"></select>', focus: false },
        { id: 's3dLT', label: 'Ke level', html: '<select id="s3dLT"></select>', focus: false },
        { id: 's3dLQ', label: 'Jumlah', html: '<input id="s3dLQ" type="number" inputmode="numeric" min="1" step="1" value="1">' }
      ],
      function (v) {
        var q = Number(v.s3dLQ) || 0;
        if (!v.s3dL1) return { ok: false, pesan: 'Pilih barang dulu' };
        if (!v.s3dLF || !v.s3dLT || v.s3dLF === v.s3dLT) return { ok: false, pesan: 'Level asal dan tujuan harus berbeda' };
        if (!q || q < 1) return { ok: false, pesan: 'Jumlah harus lebih dari 0' };
        var ada = levelProduk(rakId, v.s3dL1).indexOf(Number(v.s3dLF)) >= 0;
        if (!ada) return { ok: false, pesan: 'Barang ini tidak ada di level asal itu' };
        if (qtyDiRak(rakId, v.s3dL1) < q) return { ok: false, pesan: 'Stok tidak cukup' };
        var r = G().pindahLevel(v.s3dL1, rakId, Number(v.s3dLF), Number(v.s3dLT), q, 'Dari 3D');
        return r && r.ok ? { pesan: r.qty + ' pcs: L' + v.s3dLF + ' → L' + v.s3dLT } : r;
      }, 'Pindahkan');
    pasangScan(rakId, function (pid, lv) { pasangOpsi('s3dL1', pid); setTimeout(function () { samakanLevel(rakId); }, 50); }, 's3dL1');
    if (pil && pil.pid) { setTimeout(function () { pasangOpsi('s3dL1', pil.pid); }, 45); setTimeout(function () { samakanLevel(rakId); }, 70); }
    /* samakan pilihan level dengan level tempat barang benar-benar ada */
    setTimeout(function () { samakanLevel(rakId); }, 50);
  }

  /* Samakan "Dari level" dan "Ke level" dengan level tempat barang benar-benar ada.

     ⚠️ Dulu fungsi ini dipanggil 3× (mount, hasil scan, dan pil.pid) dan
     SETIAP call membangun ulang <select> dari nol — sehingga pilihan user yang
     sudah terisi loncat balik ke level pertama. Gejalanya persis seperti laporan
     user: "Level Asal sudah terisi di kolom kok sistem tetap pilih level dulu".
     Dua perbaikan, keduanya wajib:
     · lewat isiOpsiLevel() — pilihan yang masih valid dipulihkan, tidak
       dipaksa ke option pertama.
     · listener dipasang SEKALI per elemen. Dulu tiap call menambah listener
       baru, jadi satu ketukan memicu handler berkali-kali. */
  function samakanLevel(rakId) {
    setTimeout(function () {
      var sel = document.getElementById('s3dL1'); if (!sel) return;
      var f = document.getElementById('s3dLF');
      var t = document.getElementById('s3dLT');
      var samakan = function () {
        var lv = levelProduk(rakId, sel.value);
        /* "Dari level" = HANYA level tempat barang benar-benar ada (allow-list).
           Kalau semua level ditampilkan, user bisa pilih level yang kosong lalu
           GK.pindahLevel gagal — perlu 2 ketuk untuk hal yang harusnya 1. */
        var asal = lv.map(String);
        if (f) isiOpsiLevel(f, asal.length
          ? asal.map(function (v) { return '<option value="' + v + '">L' + v + '</option>'; }).join('')
          : '<option value="">— tidak ada —</option>');
        var dipakai = f && f.value ? [Number(f.value)] : asal.map(Number);
        if (t) isiOpsiLevel(t, opsiLevel(levelCount(rakId), dipakai));
      };
      if (sel.addEventListener && !sel.__s3dSamakan) {
        sel.addEventListener('change', samakan); sel.__s3dSamakan = 1;
      }
      if (f && f.addEventListener && !f.__s3dSamakan) {
        f.addEventListener('change', function () {
          var t2 = document.getElementById('s3dLT');
          if (t2) isiOpsiLevel(t2, opsiLevel(levelCount(rakId), f.value ? [Number(f.value)] : []));
        });
        f.__s3dSamakan = 1;
      }
      samakan();
    }, 20);
  }

  /* ---------- 3. MASUK ---------- */
  function masuk(rakId, pil) {
    setPilihan(pil);
    var n = levelCount(rakId);
    form('Barang masuk', 'Menambah stok ke level yang dipilih.',
      [
        { id: 's3dScan', label: 'Scan / ketik SKU atau nama produk', html: '<input id="s3dScan" type="text" autocomplete="off" placeholder="scan / ketik SKU, barcode, atau NAMA PRODUK…">' },
        { id: 's3dIP', label: 'Barang', html: '<select id="s3dIP">' + opsiProduk(rakId, 'semua') + '</select>' },
        { id: 's3dIQ', label: 'Jumlah', html: '<input id="s3dIQ" type="number" inputmode="numeric" min="1" step="1" value="1">' },
        { id: 's3dIL', label: 'Level', html: '<select id="s3dIL">' + opsiLevel(n) + '</select>' }
      ],
      function (v) {
        var q = Number(v.s3dIQ) || 0;
        if (!v.s3dIP) return { ok: false, pesan: 'Pilih barang dulu' };
        if (!q || q < 1) return { ok: false, pesan: 'Jumlah harus lebih dari 0' };
        var s = S();
        if (G().izin && !G().izin('ubah', s.D.lokasi && s.D.lokasi.id))
          return { ok: false, pesan: 'Tidak berhak mengubah lokasi ini' };
        G().mutasiTambahMasuk(v.s3dIP, rakId, Number(v.s3dIL) || 1, q, 'Dari 3D');
        return { pesan: q + ' pcs masuk ke L' + (v.s3dIL || 1) };
      }, 'Tambah');
    pasangScan(rakId, function (pid, lv) { pasangOpsi('s3dIP', pid); if (lv) pasangOpsi('s3dIL', lv); }, 's3dIP');
    if (pil && pil.pid) pasangOpsi('s3dIP', pil.pid);
    if (pil && pil.level) pasangOpsi('s3dIL', pil.level);
  }

  /* ---------- 4. KELUAR ---------- */
  function keluar(rakId, pil) {
    setPilihan(pil);
    /* Level WAJIB dipilih. Barang yang sama bisa ada di L1 dan L2; tanpa
       pilihan, store ambil dari level terendah — orang tidak bisa bilang
       "yang keluar yang dari L2". */
    /* JANGAN beri nama 'form' — itu nama helper modul, dipanggil di bawah;
       variabel lokal bernama sama akan menyembunyikannya -> rekursi tak terbatas. */
    var bukaFormKeluar = function () {
      /* modal belum ada saat form dibangun — ambil produk dari pilihan aktif */
      var awal = (pil && pil.pid) || (S().pilih && S().pilih.pid) || '';
      var baris = {
        id: 's3dXLv', label: 'Level asal (wajib)',
        html: selectLevelKeluar3D(rakId, awal)
      };
      form('Barang keluar', 'Level &amp; kotak asal ikut berkurang, dicatat sebagai mutasi keluar.',
        [
          { id: 's3dScan', label: 'Scan / ketik SKU atau nama produk', html: '<input id="s3dScan" type="text" autocomplete="off" placeholder="scan / ketik SKU, barcode, atau NAMA PRODUK…">' },
          { id: 's3dXP', label: 'Barang', html: '<select id="s3dXP">' + opsiProduk(rakId, 'rak') + '</select>' },
          baris,
          { id: 's3dXQ', label: 'Jumlah', html: '<input id="s3dXQ" type="number" inputmode="numeric" min="1" step="1" value="1">' }
        ],
        function (v) {
          var q = Number(v.s3dXQ) || 0;
          if (!v.s3dXP) return { ok: false, pesan: 'Pilih barang dulu' };
          if (!q || q < 1) return { ok: false, pesan: 'Jumlah harus lebih dari 0' };
          var lvNum = Number(v.s3dXLv);
          if (!lvNum) return { ok: false, pesan: 'Pilih level asal dulu' };
          var s = S();
          if (G().izin && !G().izin('ubah', s.D.lokasi && s.D.lokasi.id))
            return { ok: false, pesan: 'Tidak berhak mengubah lokasi ini' };
          var sisa = qtyDiLevel(rakId, v.s3dXP, lvNum);
          if (!sisa) return { ok: false, pesan: 'Barang ini tidak ada di L' + lvNum };
          if (q > sisa) return { ok: false, pesan: 'Stok di L' + lvNum + ' hanya ' + sisa + ' pcs' };
          var r = G().mutasiTambah(v.s3dXP, rakId, G().TIPE.KELUAR, q, '', 'Dari 3D', lvNum);
          return r && r.ok === false ? r : { pesan: q + ' pcs keluar dari L' + lvNum };
        }, 'Kurangi');
      setTimeout(function () {
        var sel = document.getElementById('s3dXP'), q = document.getElementById('s3dXQ');
        var lvSel = document.getElementById('s3dXLv');
        if (!sel || !sel.addEventListener) return;
        var set = function () {
          var lv = Number(lvSel && lvSel.value) || 0;
          var sisa = lv ? qtyDiLevel(rakId, sel.value, lv) : 0;
          if (q) { q.max = Math.max(1, sisa); q.value = Math.min(Number(q.value) || 1, Math.max(1, sisa)); }
        };
        sel.addEventListener('change', function () {
          isiOpsiLevel(lvSel, opsiLevelKeluar3D(rakId, sel.value));
          set();
        });
        if (lvSel) lvSel.addEventListener('change', set);
        set();
      }, 60);
    };
    bukaFormKeluar();
    pasangScan(rakId, function (pid) { pasangOpsi('s3dXP', pid); }, 's3dXP');
    if (pil && pil.pid) pasangOpsi('s3dXP', pil.pid);
  }

  /* <select id="s3dXLv"> untuk modal Keluar 3D — hanya level yang berisi barang tsb */
  function selectLevelKeluar3D(rakId, pid, idSel) {
    var id = idSel || 's3dXLv';
    return '<select id="' + id + '">' + opsiLevelKeluar3D(rakId, pid) + '</select>';
  }

  /* <option> level untuk modal Keluar 3D — hanya level yang berisi barang tsb */
  function opsiLevelKeluar3D(rakId, pid) {
    if (!pid) return '<option value="">— pilih barang dulu —</option>';
    var per = (S().D.isi[rakId] || {});
    var lv = levelProduk(rakId, pid);
    if (!lv.length) return '<option value="">— barang ini tidak ada di rak ini —</option>';
    return lv.map(function (n) {
      var q = (per[n] || []).filter(function (p) { return p.produk_id === pid; })
        .reduce(function (t, p) { return t + (Number(p.qty) || 0); }, 0);
      return '<option value="' + n + '">L' + n + ' · ' + q + ' pcs</option>';
    }).join('');
  }

  /* ---------- 5. OPNAME ----------
     Alur 3D = PEMILIH RAK. Layar hitung lengkap tetap milik menu.
     · ketuk rak di 3D -> "✓ Opname" -> mulai/pakai sesi bercakupan rak itu
     · +1 di 3D untuk hitung cepat, data IDENTIK dengan yang dilihat menu
     · tombol "Layar Hitung" membuka menu Opname yang sudah terarah ke rak tsb
     CATATAN: status sesi di store adalah 'Berjalan' (kapital B). */
  function sesiOpname() {
    return sesiOpnameSemua()[0] || null;
  }
  /* Semua sesi yang masih berjalan. Kalau ada >1, user harus memilih:
     kalau tidak, 3D diam-diam memakai sesi TERBARU padahal dia sedang
     menghitung di sesi lain → warna kubus tidak cocok dengan layar Hitung. */
  function sesiOpnameSemua() {
    return (G().opnameList() || []).filter(function (o) { return o.status === 'Berjalan'; });
  }
  /* Apakah sesi mencakup rak ini? Sesi "Semua" (tanpa cakupan_id) mencakup
     semua. Dipakai agar ketuk rak lain di 3D tidak menulis ke sesi
     bercakupan (penjaga store tetap jadi palang terakhir). */
  function sesiCakupRak(sesi, rakId) {
    if (!sesi || !sesi.cakupan_id) return true;
    var raks = G().rakListLokasi ? G().rakListLokasi(sesi.lokasi_id) : [];
    var isRak = false, i;
    for (i = 0; i < raks.length; i++) if (raks[i].id === sesi.cakupan_id) isRak = true;
    if (isRak) return rakId === sesi.cakupan_id;
    var r = null;
    for (i = 0; i < raks.length; i++) if (raks[i].id === rakId) r = raks[i];
    return !!r && r.zona_id === sesi.cakupan_id;
  }
  function pilihSesiOpname(rakId, sesi) {
    window.modal('Pilih Sesi Opname · ' + (rakInfo(rakId) || {}).kode,
      '<div class="s3d-hint">Ada <b>' + sesi.length + '</b> sesi berjalan. Pilih yang sedang dihitung — ' +
      'warna kubus dan angka di 3D mengikuti sesi yang dipilih.</div>' +
      sesi.map(function (o) {
        var n = (G().opnameItem(o.id) || []).filter(function (x) { return x.rak_id === rakId; }).length;
        return '<button type="button" class="btn-outline" style="display:block;width:100%;text-align:left;margin-bottom:7px" ' +
          'data-ses="' + esc(o.id) + '">' + esc(o.kode) + ' · ' + esc(o.cakupan || 'Semua') +
          ' <small>(' + n + ' item di rak ini)</small></button>';
      }).join('') + '<button type="button" class="btn-mini" id="s3dBatal">Batal</button>');
    setTimeout(function () {
      Array.prototype.forEach.call(document.querySelectorAll('[data-ses]'), function (b) {
        b.onclick = function () {
          var s = sesi.filter(function (x) { return x.id === b.getAttribute('data-ses'); })[0];
          if (s) tampilOpname(rakId, s);
        };
      });
      var t = document.getElementById('s3dBatal');
      if (t) t.onclick = function () { window.tutupModal(); };
    }, 40);
  }
  function tombolTiga(ketiga) {
    return '<div style="display:flex;gap:8px;margin-top:10px">' +
      '<button type="button" class="btn-outline" style="flex:1" id="s3dBatal">Tutup</button>' +
      '<button type="button" class="btn-outline" style="flex:1" id="s3dOpsi">Menu Opname</button>' +
      '<button type="button" class="btn-primary" style="flex:' + (ketiga ? '2' : '0') + '" id="s3dUtama">' + (ketiga || '') + '</button></div>';
  }
  function pasangTiga(aksiUtama) {
    setTimeout(function () {
      var b = document.getElementById('s3dBatal');
      var o = document.getElementById('s3dOpsi');
      var u = document.getElementById('s3dUtama');
      if (b) b.onclick = function () { window.tutupModal(); };
      if (o) o.onclick = function () { window.tutupModal(); if (typeof window.pindahPage === 'function') window.pindahPage('opname'); };
      if (u && aksiUtama) u.onclick = aksiUtama;
    }, 40);
  }

  function opname(rakId, pil) {
    setPilihan(pil);
    var r = rakInfo(rakId);
    var label = r ? (r.kode + ' · ' + (r.label || '')) : rakId;
    var semua = sesiOpnameSemua();
    var cocok = semua.filter(function (s) { return sesiCakupRak(s, rakId); });
    var aktif = cocok[0] || null;

    /* --- lebih dari satu sesi berjalan: minta pilih dulu --- */
    if (semua.length > 1) { pilihSesiOpname(rakId, semua); return; }

    /* --- belum ada sesi YANG MENCAKUP rak ini: tawarkan mulai sesi baru --- */
    if (!aktif) {
      var zona = (S().D.zona || []).filter(function (z) {
        return (S().D.rak || []).some(function (x) { return x.id === rakId && x.zona_id === z.id; });
      })[0];
      var notice = semua.length
        ? '<div class="s3d-hint">Sesi berjalan (<b>' + esc(semua[0].kode) + ' · ' + esc(semua[0].cakupan || 'Semua') + '</b>) ' +
          'tidak mencakup rak ini — mulai sesi baru atau selesaikan dulu.</div>' : '';
      window.modal('Mulai Opname — ' + label,
        notice +
        '<div class="s3d-hint">Belum ada sesi opname berjalan. Sesi bisa difokuskan ke satu rak ' +
        'atau satu zona (lebih cepat untuk opname sebagian gudang), dan tetap bisa dilanjutkan di menu Opname.</div>' +
        '<div style="font-size:13px;margin:0 0 6px">Cakupan:</div>' +
        '<div style="display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap">' +
        (zona ? '<button type="button" class="btn-mini" data-cak="zona" data-zona="' + esc(zona.id) + '">' +
          'Zona ' + esc(zona.kode) + '</button>' : '') +
        '<button type="button" class="btn-mini" data-cak="rak" data-zona="">Rak ini saja</button>' +
        '<button type="button" class="btn-mini" data-cak="semua" data-zona="">Semua lokasi</button>' +
        '</div>' + tombolTiga('Mulai Sesi'));
      var pilih = { cakupan: 'rak', zona: '' };
      var mulai = function () {
        var lok = (S().D.lokasi || {}).id || G().getLokasiAktif();
        var o, ket;
        if (pilih.cakupan === 'zona' && pilih.zona) {
          var z = (S().D.zona || []).filter(function (x) { return x.id === pilih.zona; })[0];
          ket = 'Zona ' + (z ? z.kode + ' · ' + z.nama : pilih.zona);
          o = window.Scene3D && Scene3D.opnameZona ? Scene3D.opnameZona(pilih.zona)
            : G().opnameMulai(lok, ket, 'Mulai dari 3D', pilih.zona);
        } else if (pilih.cakupan === 'semua') {
          ket = 'Semua'; o = G().opnameMulai(lok, ket, 'Mulai dari 3D', '');
        } else {
          ket = 'Rak ' + label; o = G().opnameMulai(lok, ket, 'Mulai dari 3D', rakId);
        }
        toast('✅ Sesi ' + o.kode + ' — ' + ket);
        setTimeout(function () { tampilOpname(rakId, o); }, 40);
      };
      setTimeout(function () {
        Array.prototype.forEach.call(document.querySelectorAll('[data-cak]'), function (b) {
          b.onclick = function () {
            pilih.cakupan = b.getAttribute('data-cak');
            pilih.zona = b.getAttribute('data-zona') || '';
            Array.prototype.forEach.call(document.querySelectorAll('[data-cak]'), function (x) { x.classList.toggle('aktif', x === b); });
            var u = document.getElementById('s3dUtama');
            if (u) u.textContent = 'Mulai: ' + (pilih.cakupan === 'zona' ? 'Zona' : pilih.cakupan === 'semua' ? 'Semua' : 'Rak ini');
          };
          if (b.getAttribute('data-cak') === 'rak') b.classList.add('aktif');
        });
      }, 45);
      pasangTiga(mulai);
      return;
    }
    tampilOpname(rakId, aktif);
  }

  /* ---------- MODE OPNAME ----------
     Dua metode, sama persis dengan menu Opname:
       1. 📷 Scan SKU — tiap scan +1 otomatis
       2. ⌨️ Manual — ketik jumlah fisik per baris
     Semua pencatatan lewat window.opnameTambah / opnameSet (inti yang
     sama dengan menu), jadi angka 3D dan menu tidak mungkin beda. */
  function modeOm() { return OM_MODE; }
  var OM_MODE = 'tambah';
  var OM_LEVEL = '';     /* '' = semua level; angka = hanya level itu */

  /* level yang dihitung di modal ini — WAJIB sinkron dengan menu, jadi
     pakai helper yang sama (mencari #opnameLevel / #s3dOmLevel). */
  function levelOm() {
    var el = document.getElementById('s3dOmLevel');
    var v = el ? el.value : OM_LEVEL;
    return (v === '' || v === null || v === undefined) ? '' : Number(v);
  }

  function tampilOpname(rakId, sesi) {
    var per = (S().D.isi[rakId] || {});
    var semuaItem = G().opnameItem(sesi.id).filter(function (x) { return x.rak_id === rakId; });
    var r = rakInfo(rakId);
    var label = r ? (r.kode + ' · ' + (r.label || '')) : rakId;
    var ada = false, cocok = 0, selisih = 0;
    var mode = modeOm();
    var lvPilih = levelOm();

    var html = '<div class="s3d-hint">Sesi <b>' + esc(sesi.kode) + '</b> · rak <b>' + esc(label) + '</b> · ' +
      'dihitung <b>per level</b>, sama persis dengan layar Hitung di menu.</div>';

    /* pemilih metode */
    html += '<div class="mode-pilih" style="margin-bottom:8px">' +
      '<label class="mode-item"><input type="radio" name="modeOm3d" value="tambah"' + (mode === 'tambah' ? ' checked' : '') + '>' +
      '<span>📷 <b>Scan SKU</b><br><small>tiap scan +1</small></span></label>' +
      '<label class="mode-item"><input type="radio" name="modeOm3d" value="manual"' + (mode === 'manual' ? ' checked' : '') + '>' +
      '<span>⌨️ <b>Manual</b><br><small>ketik jumlah</small></span></label></div>';

    /* kolom scan (hanya mode scan) */
    if (mode === 'tambah') {
      html += '<div class="scan-box" style="margin-bottom:10px">' +
        '<input type="text" id="s3dOmScan" class="scan-input" placeholder="Scan SKU / barcode…" autocomplete="off">' +
        '<button type="button" class="btn-scan" id="s3dOmScanBtn">+1</button></div>' +
        '<div class="s3d-hint">Tembak barcode satu per satu. Kalau satu barang ada di beberapa level, ' +
        'otomatis masuk ke level yang belum penuh.</div>';
    }

    /* sesi per level → kunci ke level sesi (tulis level lain ditolak store) */
    var lvSesi = Number(sesi.cakupan_level) || 0;
    if (lvSesi) lvPilih = lvSesi;
    /* pemilih level — sama seperti menu, jadi angka di 3D dan menu sinkron */
    var lvOpsi = lvSesi ? '' : '<option value="">Semua level (otomatis)</option>';
    for (var iL = 1; iL <= levelCount(rakId); iL++) {
      if (lvSesi && iL !== lvSesi) continue;
      lvOpsi += '<option value="' + iL + '"' + (lvPilih === iL ? ' selected' : '') + '>Level ' + iL + '</option>';
    }
    html += '<div class="s3d-f"><label>Level yang dihitung' + (lvSesi ? ' (dikunci sesi)' : '') + '</label>' +
      '<select id="s3dOmLevel"' + (lvSesi ? ' disabled' : '') + '>' + lvOpsi + '</select>' +
      '<div class="s3d-hint" style="margin:6px 0 0">' + (lvPilih === ''
        ? 'Kosongkan untuk semua level — scan otomatis ke level yang belum penuh.'
        : 'Hanya <b>L' + lvPilih + '</b> yang dihitung. Barang di level lain tidak ikut tersentuh.') +
      '</div></div>';

    /* PENTING: satu baris per (level, kotak) berisi produk — bukan per produk.
       Ini yang dipakai menu (GK.posisiDiRak); kalau 3D menjumlahkan semua
       level, angka "cocok/selisih" akan berbeda dari menu. */
    var lvs = Object.keys(per).map(Number).sort(function (a, b) { return a - b; });
    if (lvPilih !== '') lvs = lvs.filter(function (x) { return x === lvPilih; });
    lvs.forEach(function (lv) {
      var isi = per[lv] || [];
      if (!isi.length) return;
      ada = true;
      var totalLv = isi.reduce(function (s, p) { return s + (Number(p.qty) || 0); }, 0);
      var sudahLv = semuaItem.filter(function (x) { return (Number(x.level) || 0) === lv; }).length;
      html += '<div class="s3d-omlv' + (sudahLv >= isi.length ? ' lengkap' : '') + '">' +
        '<b>L' + lv + '</b> · ' + isi.length + ' item · ' + num(totalLv) + ' pcs ' +
        '<span class="s3d-omlv-st">' + sudahLv + '/' + isi.length + '</span></div>';
      isi.forEach(function (p) {
        var sl = p.slot || '';
        var it = semuaItem.filter(function (x) {
          return x.produk_id === p.produk_id && (Number(x.level) || 0) === lv && (x.slot || '') === sl;
        })[0];
        var sistem = Number(p.qty) || 0;
        var fisik = it ? Number(it.qty_fisik) : null;
        var cls = '';
        if (fisik !== null) { if (fisik === sistem) { cls = ' ok'; cocok++; } else { cls = ' salah'; selisih++; } }
        html += '<div class="s3d-om' + cls + '"><span><em>' + (sl ? '📦' + esc(sl) : 'L' + lv) + '</em> ' +
          esc(p.sku) + '</span>';
        if (mode === 'manual') {
          html += '<input type="number" inputmode="numeric" class="s3dOmInput" placeholder="fisik" ' +
            'value="' + (fisik === null ? '' : fisik) + '" ' +
            'data-pid="' + esc(p.produk_id) + '" data-lv="' + lv + '" data-sl="' + esc(sl) + '">';
        } else {
          html += '<b>' + (fisik === null ? '<i>belum</i>' : fisik + '/' + num(sistem)) + '</b>';
        }
        html += '<button type="button" class="btn-primary s3dPlus1" data-pid="' + esc(p.produk_id) + '" data-lv="' + lv + '" data-sl="' + esc(sl) + '" title="+1">+1</button>' +
          '<button type="button" class="btn-outline s3dReset1" data-pid="' + esc(p.produk_id) + '" data-lv="' + lv + '" data-sl="' + esc(sl) + '" title="Hitung ulang">↺</button></div>';
      });
    });
    if (!ada) html += '<div class="s3d-hint">Rak ini kosong — tidak ada barang untuk dihitung.</div>';
    html += '<div class="s3d-omstat">Sudah cocok <b>' + cocok + '</b> · selisih <b>' + selisih + '</b></div>';
    html += tombolTiga('Layar Hitung');
    window.modal('Opname · ' + label, html);
    pasangTiga(function () {
      window.tutupModal();
      if (typeof window.bukaHitungRak === 'function') window.bukaHitungRak(sesi.id, rakId);
      else if (typeof window.pindahPage === 'function') window.pindahPage('opname');
    });

    /*_MODE_3D_*/ setTimeout(function () {
      /* ganti metode → gambar ulang isi modal */
      Array.prototype.forEach.call(document.querySelectorAll('input[name="modeOm3d"]'), function (r) {
        r.onchange = function () { OM_MODE = r.value; tampilOpname(rakId, sesi); };
      });
      /* ganti level → simpan, lalu gambar ulang (daftar ikut terfilter) */
      var slev = document.getElementById('s3dOmLevel');
      if (slev) {
        slev.onchange = function () { OM_LEVEL = slev.value; tampilOpname(rakId, sesi); };
      }

      /* — metode SCAN: kolom scan di modal ini — */
      var si = document.getElementById('s3dOmScan'), sb = document.getElementById('s3dOmScanBtn');
      var jalankanScan = function () {
        var t = si.value.trim();
        if (!t) { toast('Scan SKU / barcode dulu'); return; }
        var prod = G().produkByBarcode ? G().produkByBarcode(t) : null;
        if (!prod) {
          var h = G().produkCari(t);
          prod = h.filter(function (p) {
            return (G().posisiProduk(p.id) || []).some(function (x) { return x.rak_id === rakId; });
          })[0] || h[0];
        }
        if (!prod) { toast('⚠️ "' + t + '" tidak dikenali'); si.value = ''; return; }
        /* cek KEHADIRAN DI LEVEL, bukan posisi Persis — barang bisa ada
           di kotak (slot) pada level itu, dan tetap harus dihitung. */
        var lvKunci = levelOm();
        if (lvKunci !== '' && levelProduk(rakId, prod.id).indexOf(lvKunci) < 0) {
          var ada = levelProduk(rakId, prod.id);
          toast('⚠️ ' + (prod.varian || prod.nama) + ' tidak ada di L' + lvKunci +
            (ada.length ? ' — ada di L' + ada.join(', L') : ''));
          si.value = '';
          return;
        }
        var res = window.opnameTambah
          ? window.opnameTambah(rakId, prod.id, lvKunci === '' ? null : lvKunci, '', sesi.id)
          : null;
        if (!res) { const rr = G().opnameItemTambahSatu(sesi.id, prod.id, rakId, qtyDiRak(rakId, prod.id), 'Dari 3D'); if (rr && rr.ok === false) G().toast(rr.pesan); }
        else if (res.ditolak) { /* pesan sudah tampil dari penjaga cakupan */ }
        else if (!res.adaDiRak) {
          /* barang tidak terdaftar di rak ini — tetap dicatat sebagai kejujuran */
          toast('⚠️ ' + prod.nama + ' tidak terdaftar di rak ini');
        }
        else toast('✅ +1 dicatat · ' + (res.pos ? 'L' + res.pos.level : ''));
        si.value = '';
        if (window.Scene3D && window.Scene3D.perbarui) window.Scene3D.perbarui();
        /* jangan tutup modal — scan berikutnya langsung bisa */
        setTimeout(function () { tampilOpname(rakId, sesi); si.focus(); }, 20);
      };
      if (si) {
        si.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); jalankanScan(); } };
        si.focus();
      }
      if (sb) sb.onclick = jalankanScan;

      /* — metode MANUAL: input jumlah fisik — */
      Array.prototype.forEach.call(document.querySelectorAll('.s3dOmInput'), function (inp) {
        var simpan = function () {
          if (inp.value === '') return;
          var pid = inp.getAttribute('data-pid');
          var lv = Number(inp.getAttribute('data-lv')) || 0, sl = inp.getAttribute('data-sl') || '';
          var sistem = qtyPosisi(rakId, pid, lv, sl);
          var rs = window.opnameSet ? window.opnameSet(rakId, pid, lv, sl, Number(inp.value), sesi.id)
            : G().opnameItemSet(sesi.id, pid, rakId, sistem, Number(inp.value), '', lv, sl);
          if (rs && rs.ditolak !== undefined && (rs.ditolak || rs.ok === false)) { setTimeout(function () { tampilOpname(rakId, sesi); }, 20); return; }
          var beda = Number(inp.value) - sistem;
          toast(beda === 0 ? '✅ Cocok' : '⚠️ Selisih ' + (beda > 0 ? '+' : '') + beda);
          if (window.Scene3D && window.Scene3D.perbarui) window.Scene3D.perbarui();
          setTimeout(function () { tampilOpname(rakId, sesi); }, 20);
        };
        inp.onblur = simpan;
        inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); simpan(); } };
      });

      /* +1 per baris (berlaku di kedua metode) */
      Array.prototype.forEach.call(document.querySelectorAll('.s3dPlus1'), function (btn) {
        btn.onclick = function () {
          var pid = btn.getAttribute('data-pid');
          var lv = Number(btn.getAttribute('data-lv')) || 0, sl = btn.getAttribute('data-sl') || '';
          var sistem = qtyPosisi(rakId, pid, lv, sl);
          if (window.opnameTambah) window.opnameTambah(rakId, pid, lv, sl, sesi.id);
          else { const rr = G().opnameItemTambahSatu(sesi.id, pid, rakId, sistem, 'Dari 3D', lv, sl); if (rr && rr.ok === false) G().toast(rr.pesan); }
          if (window.Scene3D && window.Scene3D.perbarui) window.Scene3D.perbarui();
          setTimeout(function () { tampilOpname(rakId, sesi); }, 20);
        };
      });
      Array.prototype.forEach.call(document.querySelectorAll('.s3dReset1'), function (btn) {
        btn.onclick = function () {
          var pid = btn.getAttribute('data-pid');
          var lv = Number(btn.getAttribute('data-lv')) || 0, sl = btn.getAttribute('data-sl') || '';
          var rh = G().opnameItemHapus(G().opnameItem(sesi.id).filter(function (x) {
            return x.produk_id === pid && x.rak_id === rakId &&
              (Number(x.level) || 0) === lv && (x.slot || '') === sl;
          }).map(function (x) { return x.id; }));
          toast(rh && rh.ditolak ? '⚠️ Di luar cakupan sesi — tidak dihapus' : '↺ Dihitung ulang');
          if (window.Scene3D && window.Scene3D.perbarui) window.Scene3D.perbarui();
          setTimeout(function () { tampilOpname(rakId, sesi); }, 20);
        };
      });
    }, 45);
  }

  /* ---------- 6. NAVIGASI ---------- */
  function navKe(hal) {
    window.tutupModal();
    if (typeof window.pindahPage === 'function') window.pindahPage(hal);
    return 'tutup';
  }

  /* ---------- RETUR (rak karantina) ----------
     Hanya rak NORMAL yang boleh jadi rak asal retur; barang retur sendiri
     tinggal di karantina sampai dicek. Simpan lewat GK.returMasuk supaya
     kartu_retur + mutasi + notifikasi tercatat sama seperti menu Retur. */
  function retur(rakId, pil) {
    setPilihan(pil);
    var karantina = G().rakReturList(S().D.lokasi && S().D.lokasi.id) || [];
    if (!karantina.length) {
      toast('\u26a0\ufe0f Belum ada rak karantina di lokasi ini \u2014 tandai satu rak di Master Rak \u2192 tab Rak');
      return navKe('retur');
    }
    var bukaFormRetur = function () {
      var awal = (pil && pil.pid) || (S().pilih && S().pilih.pid) || '';
      var baris = {
        id: 's3dRLv', label: 'Level asal (wajib)',
        html: selectLevelKeluar3D(rakId, awal, 's3dRLv')
      };
      form('Catat retur masuk',
        'Barang pindah ke rak karantina dan menunggu cek (Layak / Cacat / Tolak).',
        [
          { id: 's3dRScan', label: 'Scan / ketik SKU atau nama produk', html: '<input id="s3dRScan" type="text" autocomplete="off" placeholder="scan barcode atau ketik SKU\u2026">' },
          { id: 's3dRP', label: 'Barang', html: '<select id="s3dRP">' + opsiProduk(rakId, 'rak') + '</select>' },
          { id: 's3dRK', label: 'Ke rak karantina', html: '<select id="s3dRK">' +
            karantina.map(function (r) { return '<option value="' + r.rak.id + '">' + esc(G().rakLengkap(r.rak.id).label) + '</option>'; }).join('') + '</select>' },
          baris,
          { id: 's3dRQ', label: 'Jumlah', html: '<input id="s3dRQ" type="number" inputmode="numeric" min="1" step="1" value="1">' },
          { id: 's3dRC', label: 'Catatan', html: '<input id="s3dRC" type="text" placeholder="mis. retur pelanggan">' }
        ],
        function (v) {
          var q = Number(v.s3dRQ) || 0;
          if (!v.s3dRP) return { ok: false, pesan: 'Pilih barang dulu' };
          if (!q || q < 1) return { ok: false, pesan: 'Jumlah harus lebih dari 0' };
          var lvNum = Number(v.s3dRLv);
          if (!lvNum) return { ok: false, pesan: 'Pilih level asal dulu' };
          var s = S();
          if (G().izin && !G().izin('ubah', s.D.lokasi && s.D.lokasi.id))
            return { ok: false, pesan: 'Tidak berhak mengubah lokasi ini' };
          if (G().rakPeran(rakId) === 'retur')
            return { ok: false, pesan: 'Rak ini sudah rak karantina \u2014 barang di dalamnya tidak bisa dicatat retur lagi' };
          var r = G().returMasuk(v.s3dRP, rakId, v.s3dRK, q, v.s3dRC, lvNum);
          if (!r.ok) return { ok: false, pesan: r.pesan };
          return { ok: true, pesan: r.retur.kode + ' dicatat \u2014 menunggu cek', tutup: true };
        }, 'Catat Retur');
      setTimeout(function () {
        var pr = document.getElementById('s3dRP');
        if (pr && pr.addEventListener && !pr.__s3dFilter) {
          pr.addEventListener('change', function () {
            isiOpsiLevel(document.getElementById('s3dRLv'), opsiLevelKeluar3D(rakId, pr.value));
          });
          pr.__s3dFilter = 1;
        }
      }, 60);
    };
    bukaFormRetur();
    pasangScan(rakId, function (pid) { pasangOpsi('s3dRP', pid); }, 's3dRP');
    if (pil && pil.pid) pasangOpsi('s3dRP', pil.pid);
  }

  /* Peta aksi. Kunci di sini HARUS sama persis dengan nilai data-aksi di
     tombol panel rak scene3d.js. Dulu tombol memakai "nav-pindah" sedangkan
     Peta hanya punya "pindah" → klik tombol diam-diam tidak melakukan apa pun. */
  var PETA = {
    /* operasi tulis (form di 3D) */
    'pindah': pindahRak, 'level': pindahLevel, 'masuk': masuk,
    'keluar': keluar, 'opname': opname, 'retur': retur,
    /* lompat ke menu (dipakai tombol lain yang memang navigasi) */
    'nav-peta': function () { return navKe('peta'); },
    'nav-opname': function () { return navKe('opname'); },
    'nav-level': function () { return navKe('pindah'); },
    /* alias lama */
    'peta': function () { return navKe('peta'); },
    'form-pindah': function () { return navKe('pindah'); },
    'form-opname': function () { return navKe('opname'); }
  };

  window.Scene3DOps = {
    buka: function (aksi, rakId, pilihan) {
      var f = PETA[aksi];
      if (!f) { toast('⚠️ Aksi "' + aksi + '" tidak dikenal'); return false; }
      if (typeof window.modal !== 'function' || !adaGK()) { toast('⚠️ 3D belum siap'); return false; }
      f(rakId, pilihan || null);
      return true;
    },
    /* pilihan terakhir (dipakai uji & debugging) */
    pilihan: function () { return PILIH; },
    /* daftar aksi yang tersedia — dipakai uji & tombol baru */
    aksi: Object.keys(PETA),
    /* hook uji — fungsi internal yang tidak punya jalan lain dipanggil dari UI */
    _ujiSamakanLevel: samakanLevel,
    _ujiCariProduk: cariProduk,
    _ujiSaringOpsiBarang: saringOpsiBarang,
    _ujiIsiOpsiLevel: isiOpsiLevel
  };
})();
