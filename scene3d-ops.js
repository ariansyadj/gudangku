/* ============================================================
   OPERASI 3D
   Semua tulisan HANYA lewat fungsi GK.* — tidak ada jalur kedua,
   jadi hak akses (GK.izin), log, dan mutasi tetap jalan seperti di menu.
   ============================================================ */
(function () {
  'use strict';

  var S = (window.Scene3D && window.Scene3D._S) || null;
  function G() { return window.GK; }

  /* ---------- util ---------- */
  function esc(x) { return String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function toast(p) { if (typeof window.toast === 'function') window.toast(p); }

  /* modal bantuan milik scene3d (bukan modal app) supaya tidak bentrok */
  function modal(judul, html, aksi) {
    var b = document.getElementById('s3dModal');
    if (!b) return false;
    document.getElementById('s3dModalJudul').innerHTML = judul;
    document.getElementById('s3dModalBody').innerHTML = html;
    b.classList.add('buka');
    b._aksi = aksi || null;
    return true;
  }
  function tutup() { var b = document.getElementById('s3dModal'); if (b) b.classList.remove('buka'); }

  /* daftar rak tujuan (selalu menyingkirkan rak asal) */
  function opsiRak(asalId) {
    var html = '';
    var rak = (S.D && S.D.rak) || [];
    rak.forEach(function (r) {
      if (r.id === asalId) return;
      html += '<option value="' + esc(r.id) + '">' + esc(r.kode + ' · ' + (r.label || '')) + '</option>';
    });
    return html || '<option value="">— tidak ada rak lain —</option>';
  }
  /* daftar produk yang ada di rak ini */
  function opsiProduk(rakId, rakSaja) {
    var html = '', per = (S.D.isi[rakId] || {});
    var seen = {};
    if (rakSaja) {
      Object.keys(per).forEach(function (lv) {
        per[lv].forEach(function (p) {
          var k = p.produk_id || p.sku;
          if (seen[k]) return;
          seen[k] = 1;
          var tot = 0;
          Object.keys(per).forEach(function (l2) { per[l2].forEach(function (q) { if ((q.produk_id || q.sku) === k) tot += q.qty; }); });
          html += '<option value="' + esc(k) + '">' + esc(p.sku + ' · ' + p.nama) + ' (' + tot + ' pcs)</option>';
        });
      });
    } else {
      (S.D.produk || []).forEach(function (p) {
        var k = p.produk_id || p.sku;
        if (seen[k]) return; seen[k] = 1;
        html += '<option value="' + esc(k) + '">' + esc(p.sku + ' · ' + p.nama) + '</option>';
      });
    }
    return html || '<option value="">— belum ada barang —</option>';
  }
  /* level tempat barang berada */
  function levelProduk(rakId, pid) {
    var per = (S.D.isi[rakId] || {}), lv = [];
    Object.keys(per).forEach(function (l) {
      if (per[l].some(function (p) { return (p.produk_id || p.sku) === pid; })) lv.push(Number(l));
    });
    return lv.sort(function (a, b) { return a - b; });
  }
  function opsiLevel(rakId, pid, tanpa) {
    var lv = levelProduk(rakId, pid), html = '';
    lv.forEach(function (n) {
      if (tanpa && tanpa.indexOf(n) >= 0) return;
      html += '<option value="' + n + '">L' + n + '</option>';
    });
    return html || '<option value="">— tidak ada —</option>';
  }
  function qtyTersedia(rakId, pid) {
    var per = (S.D.isi[rakId] || {}), tot = 0;
    Object.keys(per).forEach(function (l) {
      per[l].forEach(function (p) { if ((p.produk_id || p.sku) === pid) tot += p.qty; });
    });
    return tot;
  }

  /* ---------- busur umum: pilih barang + jumlah ---------- */
  function formPilihBarang(rakId, judul, duaLevel) {
    modal(judul,
      '<label>Barang</label><select id="s3dMP">'+opsiProduk(rakId, true)+'</select>' +
      '<label>Jumlah</label><input id="s3dMQ" type="number" inputmode="numeric" min="1" value="1">' +
      (duaLevel ? '<label id="s3dML2Wrap" style="display:none">Ke level</label><select id="s3dML2" style="display:none"></select>' : ''),
      function (btn) {
        var pid = document.getElementById('s3dMP').value;
        var q = Number(document.getElementById('s3dMQ').value) || 1;
        var l2 = document.getElementById('s3dML2') ? document.getElementById('s3dML2').value : '';
        if (!pid) { toast('⚠️ Pilih barang dulu'); return false; }
        return jalankan(btn, function () { return duaLevel(pid, q, l2); });
      });
  }

  /* ---------- pembungkus: konfirmasi -> jalankan -> segarkan ---------- */
  function jalankan(tombol, fn) {
    var label = tombol && tombol.getAttribute ? tombol.getAttribute('data-label') : 'Lakukan';
    var go = function () {
      var h = fn();
      if (h && h.ok === false) { toast('⚠️ ' + (h.pesan || 'Gagal')); return; }
      tutup();
      toast('✅ ' + (h && h.pesan ? h.pesan : label));
      if (window.Scene3D && window.Scene3D.perbarui) window.Scene3D.perbarui();
    };
    if (typeof window.konfirmasi === 'function') window.konfirmasi(label + '?', 'Konfirmasi', go);
    else go();
  }

  /* ---------- 1. PINDAH RAK ---------- */
  function pindahRak(rakId) {
    modal('Pindah barang ke rak lain',
      '<label>Barang</label><select id="s3dPR">'+opsiProduk(rakId, true)+'</select>' +
      '<label>Jumlah</label><input id="s3dPQ" type="number" inputmode="numeric" min="1" value="1">' +
      '<label>Ke rak</label><select id="s3dPD">'+opsiRak(rakId)+'</select>' +
      '<p class="hint">Level & kotak asal dipertahankan. Kurang dari rak asal lalu tambah ke rak tujuan dalam satu langkah.</p>',
      function () {
        var pid = document.getElementById('s3dPR').value;
        var q = Number(document.getElementById('s3dPQ').value) || 0;
        var dst = document.getElementById('s3dPD').value;
        if (!pid) { toast('⚠️ Pilih barang dulu'); return; }
        if (!dst) { toast('⚠️ Rak tujuan belum dipilih'); return; }
        jalankan(null, function () {
          var r = G().pindahRak(pid, rakId, dst, q, 'Dari 3D');
          return r && r.ok ? { pesan: (r.qty + ' pcs → ' + r.ke) } : r;
        });
      });
  }

  /* ---------- 2. PINDAH LEVEL (dalam rak yang sama) ---------- */
  function pindahLevel(rakId) {
    modal('Pindah level dalam rak',
      '<label>Barang</label><select id="s3dL1">'+opsiProduk(rakId, true)+'</select>' +
      '<label>Jumlah</label><input id="s3dLQ" type="number" inputmode="numeric" min="1" value="1">' +
      '<label>Dari level</label><select id="s3dLF"></select>' +
      '<label>Ke level</label><select id="s3dLT"></select>',
      function () {
        var pid = document.getElementById('s3dL1').value;
        var q = Number(document.getElementById('s3dLQ').value) || 0;
        var f = document.getElementById('s3dLF').value, t = document.getElementById('s3dLT').value;
        if (!pid) { toast('⚠️ Pilih barang dulu'); return; }
        if (!f || !t || f === t) { toast('⚠️ Level asal dan tujuan harus berbeda'); return; }
        jalankan(null, function () {
          var r = G().pindahLevel(pid, rakId, Number(f), Number(t), q, 'Dari 3D');
          return r && r.ok ? { pesan: (r.qty + ' pcs: L' + f + ' → L' + t) } : r;
        });
      });
  }

  /* ---------- 3. MASUK ---------- */
  function masuk(rakId) {
    modal('Barang masuk ke rak',
      '<label>Barang</label><select id="s3dIP">'+opsiProduk(rakId, false)+'</select>' +
      '<label>Jumlah</label><input id="s3dIQ" type="number" inputmode="numeric" min="1" value="1">' +
      '<label>Level</label><select id="s3dIL"></select>',
      function () {
        var pid = document.getElementById('s3dIP').value;
        var q = Number(document.getElementById('s3dIQ').value) || 0;
        var lv = Number(document.getElementById('s3dIL').value) || 1;
        if (!pid) { toast('⚠️ Pilih barang dulu'); return; }
        if (!q) { toast('⚠️ Jumlah harus lebih dari 0'); return; }
        jalankan(null, function () {
          var okA = G().izin ? G().izin('ubah', S.D.lokasi && S.D.lokasi.id) : true;
          if (!okA) return { ok: false, pesan: 'Tidak berhak mengubah lokasi ini' };
          G().mutasiTambah(pid, rakId, G().TIPE ? G().TIPE.MASUK : 'Masuk', q, '', 'Dari 3D', lv, '');
          return { pesan: (q + ' pcs masuk ke L' + lv) };
        });
      });
    isiLevelKosong(rakId);
  }
  function isiLevelKosong(rakId) {
    var sel = document.getElementById('s3dIL');
    if (!sel || !S.D) return;
    var n = (S.D.rak.filter(function (r) { return r.id === rakId; })[0] || {}).level_count || 1;
    var h = ''; for (var i = 1; i <= n; i++) h += '<option value="' + i + '">L' + i + '</option>';
    sel.innerHTML = h;
  }

  /* ---------- 4. KELUAR ---------- */
  function keluar(rakId) {
    modal('Barang keluar dari rak',
      '<label>Barang</label><select id="s3dXP">'+opsiProduk(rakId, true)+'</select>' +
      '<label>Jumlah</label><input id="s3dXQ" type="number" inputmode="numeric" min="1" value="1">' +
      '<label>Sisa di rak</label><b id="s3dXS">—</b>' +
      '<p class="hint">Level & kotak asal ikut berkurang. Dicatat sebagai mutasi keluar.</p>',
      function () {
        var pid = document.getElementById('s3dXP').value;
        var q = Number(document.getElementById('s3dXQ').value) || 0;
        if (!pid) { toast('⚠️ Pilih barang dulu'); return; }
        jalankan(null, function () {
          var okA = G().izin ? G().izin('ubah', S.D.lokasi && S.D.lokasi.id) : true;
          if (!okA) return { ok: false, pesan: 'Tidak berhak mengubah lokasi ini' };
          G().mutasiTambah(pid, rakId, G().TIPE ? G().TIPE.KELUAR : 'Keluar', q, '', 'Dari 3D');
          return { pesan: (q + ' pcs keluar dari rak') };
        });
      });
    var xp = document.getElementById('s3dXP'), xs = document.getElementById('s3dXS');
    if (xp && xs) {
      var tampil = function () { xs.textContent = qtyTersedia(rakId, xp.value) + ' pcs'; };
      if (xp.addEventListener) xp.addEventListener('change', tampil);
      tampil();
    }
  }

  /* ---------- 5. OPNAME ---------- */
  function opname(rakId) {
    var list = G().opnameList() || [];
    var aktif = list.filter(function (o) { return o.status === 'jalan' || o.status === 'berjalan'; })[0];
    if (!aktif) {
      modal('Opname belum jalan',
        '<p>Belum ada sesi opname yang sedang berjalan. Mulai dulu di menu <b>Opname</b>, lalu buka lagi rak ini.</p>' +
        '<button type="button" data-aksi="nav-opname">Buka menu Opname</button>',
        function (btn) {
          if (btn && btn.getAttribute && btn.getAttribute('data-aksi') === 'nav-opname') {
            tutup(); if (typeof pindahPage === 'function') pindahPage('opname');
          }
        });
      return;
    }
    modal('Opname · ' + (aktif.nama || 'sesi berjalan'),
      '<p class="hint">Ketuk +1 untuk menambah hitungan fisik satu per satu. Stok sistem ikut ditampilkan.</p>' +
      '<label>Barang</label><select id="s3dOP">'+opsiProduk(rakId, true)+'</select>',
      function (btn) {
        if (btn && btn.classList && btn.classList.contains('s3dPlus1')) {
          var pid = document.getElementById('s3dOP').value;
          if (!pid) { toast('⚠️ Pilih barang dulu'); return; }
          var sys = qtyTersedia(rakId, pid);
          G().opnameItemTambahSatu(aktif.id, pid, rakId, sys, 'Dari 3D');
          toast('✅ +1 dicatat');
          if (window.Scene3D && window.Scene3D.perbarui) window.Scene3D.perbarui();
          return;
        }
        tutup();
        if (typeof pindahPage === 'function') pindahPage('opname');
      }) &&
      tambahTombolPlus1();
  }
  function tambahTombolPlus1() {
    var f = document.getElementById('s3dModalFoot');
    if (!f || f.querySelector('.s3dPlus1')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 's3dPlus1 utama'; b.textContent = '+1 fisik';
    f.appendChild(b);
  }

  /* ---------- 6. NAVIGASI KE MENU ---------- */
  function navPeta(rakId) { tutup(); if (typeof pindahPage === 'function') pindahPage('peta'); }

  var PETA = {
    'pindah': pindahRak, 'level': pindahLevel, 'masuk': masuk,
    'keluar': keluar, 'opname': opname, 'peta': navPeta
  };

  window.Scene3DOps = { buka: function (aksi, rakId) { if (PETA[aksi]) PETA[aksi](rakId); }, tutup: tutup };
})();
