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
      (s.D.produk || []).forEach(function (p) {
        var k = p.produk_id || p.sku;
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

  /* ---------- 1. PINDAH RAK ---------- */
  function pindahRak(rakId) {
    var n = levelCount(rakId);
    form('Pindah barang', 'Level &amp; kotak asal dipertahankan. Kurang dari rak asal lalu tambah ke rak tujuan dalam satu langkah — tidak mungkin selisih.',
      [
        { id: 's3dPR', label: 'Barang', html: '<select id="s3dPR">' + opsiProduk(rakId, 'rak') + '</select>' },
        { id: 's3dPQ', label: 'Jumlah', html: '<input id="s3dPQ" type="number" inputmode="numeric" min="1" step="1" value="1">' },
        { id: 's3dPD', label: 'Ke rak', html: '<select id="s3dPD">' + opsiRak(rakId) + '</select>' }
      ],
      function (v) {
        var q = Number(v.s3dPQ) || 0;
        if (!v.s3dPR) return { ok: false, pesan: 'Pilih barang dulu' };
        if (!v.s3dPD) return { ok: false, pesan: 'Pilih rak tujuan' };
        if (!q || q < 1) return { ok: false, pesan: 'Jumlah harus lebih dari 0' };
        var r = G().pindahRak(v.s3dPR, rakId, v.s3dPD, q, 'Dari 3D');
        return r && r.ok ? { pesan: r.qty + ' pcs ' + r.dari + ' → ' + r.ke } : r;
      }, 'Pindahkan');
  }

  /* ---------- 2. PINDAH LEVEL ---------- */
  function pindahLevel(rakId) {
    var n = levelCount(rakId);
    form('Pindah level dalam rak', 'Barang tetap di rak yang sama, hanya level yang berubah.',
      [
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
    /* samakan pilihan level dengan level tempat barang benar-benar ada */
    setTimeout(function () {
      var sel = document.getElementById('s3dL1'); if (!sel) return;
      var f = document.getElementById('s3dLF');
      var samakan = function () {
        var lv = levelProduk(rakId, sel.value);
        var t = document.getElementById('s3dLT');
        /* "Dari level" = HANYA level tempat barang benar-benar ada (allow-list).
           Kalau semua level ditampilkan, user bisa pilih level yang kosong lalu
           GK.pindahLevel gagal — perlu 2 ketuk untuk hal yang harusnya 1. */
        var asal = lv.map(String);
        if (f) f.innerHTML = asal.length
          ? asal.map(function (v) { return '<option value="' + v + '">L' + v + '</option>'; }).join('')
          : '<option value="">— tidak ada —</option>';
        var dipakai = f && f.value ? [Number(f.value)] : asal.map(Number);
        if (t) t.innerHTML = opsiLevel(levelCount(rakId), dipakai);
      };
      if (sel.addEventListener) sel.addEventListener('change', samakan);
      if (f && f.addEventListener) f.addEventListener('change', function () {
        var t2 = document.getElementById('s3dLT');
        if (t2) t2.innerHTML = opsiLevel(levelCount(rakId), f.value ? [Number(f.value)] : []);
      });
      samakan();
    }, 60);
  }

  /* ---------- 3. MASUK ---------- */
  function masuk(rakId) {
    var n = levelCount(rakId);
    form('Barang masuk', 'Menambah stok ke level yang dipilih.',
      [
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
  }

  /* ---------- 4. KELUAR ---------- */
  function keluar(rakId) {
    form('Barang keluar', 'Level & kotak asal ikut berkurang, dicatat sebagai mutasi keluar.',
      [
        { id: 's3dXP', label: 'Barang', html: '<select id="s3dXP">' + opsiProduk(rakId, 'rak') + '</select>' },
        { id: 's3dXQ', label: 'Jumlah', html: '<input id="s3dXQ" type="number" inputmode="numeric" min="1" step="1" value="1">' }
      ],
      function (v) {
        var q = Number(v.s3dXQ) || 0;
        if (!v.s3dXP) return { ok: false, pesan: 'Pilih barang dulu' };
        if (!q || q < 1) return { ok: false, pesan: 'Jumlah harus lebih dari 0' };
        var s = S();
        if (G().izin && !G().izin('ubah', s.D.lokasi && s.D.lokasi.id))
          return { ok: false, pesan: 'Tidak berhak mengubah lokasi ini' };
        if (qtyDiRak(rakId, v.s3dXP) < q) return { ok: false, pesan: 'Stok tidak cukup' };
        var r = G().mutasiTambah(v.s3dXP, rakId, G().TIPE.KELUAR, q, '', 'Dari 3D');
        return r && r.ok === false ? r : { pesan: q + ' pcs keluar dari rak' };
      }, 'Kurangi');
    /* batasi jumlah maksimal = sisa di rak, diperbarui saat barang diganti */
    setTimeout(function () {
      var sel = document.getElementById('s3dXP'), q = document.getElementById('s3dXQ');
      if (!sel || !sel.addEventListener) return;
      var set = function () { if (q) q.max = Math.max(1, qtyDiRak(rakId, sel.value)); };
      sel.addEventListener('change', set); set();
    }, 60);
  }

  /* ---------- 5. OPNAME (+1 fisik) ---------- */
  function opname(rakId) {
    var list = G().opnameList() || [];
    var aktif = list.filter(function (o) { return o.status === 'jalan' || o.status === 'berjalan' || o.status === 'aktif'; })[0];
    if (!aktif) {
      /* modal app tidak bisa tombol inline-HTML onclick → pakai id + handler */
      window.modal('Opname belum jalan',
        '<div class="s3d-hint">Belum ada sesi opname yang sedang berjalan.</div>' +
        '<div style="display:flex;gap:8px;margin-top:10px">' +
        '<button type="button" class="btn-outline" style="flex:1" id="s3dBatal">Tutup</button>' +
        '<button type="button" class="btn-primary" style="flex:1" id="s3dOpsi">Buka menu Opname</button></div>');
      setTimeout(function () {
        var b = document.getElementById('s3dBatal'), o = document.getElementById('s3dOpsi');
        if (b) b.onclick = function () { window.tutupModal(); };
        if (o) o.onclick = function () { window.tutupModal(); if (typeof window.pindahPage === 'function') window.pindahPage('opname'); };
      }, 40);
      return;
    }
    /* opname: +1 per ketuk, langsung tercatat — jadioperates via GK */
    var daftar = (S().D.isi[rakId] || {});
    var sudah = G().opnameItem(aktif.id).filter(function (x) { return x.rak_id === rakId; });
    var html = '<div class="s3d-hint">Sesi: <b>' + esc(aktif.nama || 'berjalan') + '</b> · ketuk <b>+1</b> untuk menambah hitungan fisik satu per satu.</div>';
    var seen = {};
    Object.keys(daftar).forEach(function (lv) {
      daftar[lv].forEach(function (p) {
        var k = p.produk_id || p.sku;
        if (seen[k]) return; seen[k] = 1;
        var it = sudah.filter(function (x) { return x.produk_id === k; })[0];
        html += '<div class="s3d-om"><span>' + esc(p.sku + ' · ' + p.nama) + '</span>' +
          '<b>' + (it ? it.qty_fisik : 0) + '/' + num(qtyDiRak(rakId, k)) + '</b>' +
          '<button type="button" class="btn-primary s3dPlus1" data-pid="' + esc(k) + '">+1</button></div>';
      });
    });
    html += '<div style="display:flex;gap:8px;margin-top:10px">' +
      '<button type="button" class="btn-outline" style="flex:1" id="s3dBatal">Tutup</button>' +
      '<button type="button" class="btn-primary" style="flex:1" id="s3dOpsi">Buka menu Opname</button></div>';
    if (!Object.keys(seen).length)
      html = '<div class="s3d-hint">Rak ini kosong — tidak ada barang untuk diopname.</div>' + html;
    window.modal('Opname · ' + (aktif.nama || 'berjalan'), html);
    setTimeout(function () {
      var b = document.getElementById('s3dBatal'), o = document.getElementById('s3dOpsi');
      if (b) b.onclick = function () { window.tutupModal(); };
      if (o) o.onclick = function () { window.tutupModal(); if (typeof window.pindahPage === 'function') window.pindahPage('opname'); };
      Array.prototype.forEach.call(document.querySelectorAll('.s3dPlus1'), function (btn) {
        btn.onclick = function () {
          var pid = btn.getAttribute('data-pid');
          G().opnameItemTambahSatu(aktif.id, pid, rakId, qtyDiRak(rakId, pid), 'Dari 3D');
          window.tutupModal();
          toast('✅ +1 dicatat');
          if (window.Scene3D && window.Scene3D.perbarui) window.Scene3D.perbarui();
        };
      });
    }, 40);
  }

  /* ---------- 6. NAVIGASI ---------- */
  function navKe(hal) {
    window.tutupModal();
    if (typeof window.pindahPage === 'function') window.pindahPage(hal);
    return 'tutup';
  }

  var PETA = {
    'pindah': pindahRak, 'level': pindahLevel, 'masuk': masuk,
    'keluar': keluar, 'opname': opname,
    'peta': function () { return navKe('peta'); },
    'form-pindah': function () { return navKe('pindah'); },
    'form-opname': function () { return navKe('opname'); }
  };

  window.Scene3DOps = {
    buka: function (aksi, rakId) {
      var f = PETA[aksi];
      if (!f) return false;
      if (typeof window.modal !== 'function' || !adaGK()) return false;
      f(rakId);
      return true;
    }
  };
})();
