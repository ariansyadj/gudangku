/* UJI BATAS KUBUS PER LEVEL (scene3d.js) — bug "layang hanya lantai".
   Jalankan: node test-batas-kubus.js

   Yang dijaga:
   · rak dengan 9+ produk per level TIDAK melempar exception
   · seluruh rak tetap tergambar (bukan cuma lantai)
   · jumlah kubus tidak melebihi MAKS (8)
   · qty total kotak "lainnya" = jumlah sisa (tidak ada barang hilang)
   · 7 dan 8 produk (tepat di bawah batas) tetap normal, tanpa kotak gabungan

   Kenapa butuh test sendiri: `build()` adalah satu fungsi besar. Kalau satu
   rak melempar exception, seluruh rak SESUDAHNYA tidak digambar — user cuma
   melihat lantai. Gejalanya jauh dari penyebabnya, jadi harus diuji langsung. */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const DIR = __dirname;
const LOG = [];
const errs = [];
function ok(c, m) { LOG.push((c ? '  OK  ' : ' FAIL ') + m); if (!c) errs.push(m); return c; }

/* ---- Fungsi murni yang diuji: logika gabungan kotak, disalin PERSIS dari
   scene3d.js lalu dibaca balik dari sumber untuk memastikan menguji kode yang benar-benar berjalan. */
const src = fs.readFileSync(path.join(DIR, 'scene3d.js'), 'utf8');

/* Potong blok gabungan-kotak dari scene3d.js lalu jalankan apa adanya.
   Ini penting: kalau saya tulis ulang rumusnya sendiri, test bisa hijau
   padahal kodenya berubah lagi. */
function potongBlokGabung() {
  /* Bentuk blok berubah sejak detail-on-demand: `var MAKS = 8;` menjadi
     `var MAKS = detailRak(r.id) ? 999999 : MAKS_RINGKAS;`. Cari keduanya,
     kalau tidak ketemu test akan salah gagal bukan menguji apa pun. */
  /* Mencoba semua bentuk yang pernah dipakai. Kalau tidak ketemu, test
     harus GAGAL dengan pesan jelas — bukan melempar exception yang membuat
     file mati sebelum assertion lain tercetak (mutation check hanya melihat
     '0 FAIL' lalu mengira tesnya lolos). */
  let awal = -1;
  ['var MAKS = (detailRak(', 'var MAKS = detailRak(', 'var MAKS = 8;', 'var MAKS = ']
    .some(function (pat) { awal = src.indexOf(pat); return awal >= 0; });
  if (awal < 0) throw new Error('blok MAKS tidak ditemukan sama sekali di scene3d.js — tes ini tidak bisa menguji apa pun');
  /* Dua bentuk yang mungkin muncul di sini:
     - versi benar  : berakhir dengan `gl = sisakan;` lalu penutup blok if
     - versi bermasalah (splice): tidak punya baris itu sama sekali
     Keduanya harus bisa dipotong, kalau tidak test hanya bisa lulus pada
     satu bentuk dan gagal dengan TypeError — bukan karena logikanya salah. */
  const adaSisakan = src.indexOf('gl = sisakan;', awal);
  if (adaSisakan > 0) {
    const tutup = src.indexOf('\n        }', adaSisakan);
    if (tutup < 0) throw new Error('penutup blok MAKS tidak ditemukan');
    return src.slice(awal, tutup + '\n        }'.length);
  }
  /* bentuk splice: dari `var MAKS` sampai baris penutup blok */
  const tutup = src.indexOf('\n        }', awal);
  if (tutup < 0) throw new Error('penutup blok MAKS tidak ditemukan');
  return src.slice(awal, tutup + '\n        }'.length);
}
const blok = potongBlokGabung();

/* Jalankan blok itu untuk berbagai jumlah produk.
   Exception TANGKAP di sini dan dikembalikan sebagai { galat }, bukan
   dilempar keluar. Kalau dibiarkan lepas, satu TypeError menghentikan seluruh
   file test sebelum assertion lain dicetak — persis masalah yang membuat bug
   ini tak terlihat dulu. */
/* Mode RINGKAS (rak jauh). Mode detail sudah meng-set MAKS jauh lebih besar
   sehingga blok ini tidak dijalankan sama sekali — lihat 5b. */
/* Mode RINGKAS (rak jauh) & mode detail. Level yang dibuka oleh pencarian
   juga ikut membuka rak — makanya blok MAKS memanggil dua fungsi. */
function gabung(jumlahProduk, detail) {
  const gl = [];
  for (let i = 1; i <= jumlahProduk; i++) gl.push({ pid: 'P' + i, sku: 'SKU-' + i, qty: 10 + i });
  const fakeR = { id: 'RAK1' };
  try {
    const fn = new Function('gl', 'r', 'detailRak', 'levelDibuka', 'lv', 'MAKS_RINGKAS',
      blok + '\nreturn gl;');
    return { gl: fn(gl, fakeR, () => !!detail, () => false, 1, 8), galat: null };
  } catch (e) {
    return { gl: null, galat: e };
  }
}

console.log('=== batas kubus per level ===');

/* 1. JUMLAH KUBUS: tidak boleh melebihi MAKS, untuk berapapun */
[1, 2, 7, 8, 9, 10, 12, 20, 50, 100].forEach(n => {
  const r = gabung(n);
  ok(!r.galat, n + ' produk → tidak melempar exception' + (r.galat ? ' → ' + r.galat.message : ''));
  if (!r.galat) {
    ok(r.gl.length <= 8, n + ' produk → kubus ' + r.gl.length + ' ≤ 8');
    ok(r.gl.length >= 1, n + ' produk → minimal 1 kubus (ada ' + r.gl.length + ')');
  }
});

/* 2. QTY TIDAK HILANG — ini yang paling penting: barang tidak boleh hilang
   hanya karena exceeds batas. Total qty harus sama sebelum & sesudah. */
[9, 10, 12, 20, 50, 100].forEach(n => {
  let sebelum = 0;
  for (let i = 1; i <= n; i++) sebelum += 10 + i;
  const r = gabung(n);
  if (r.galat) { ok(false, n + ' produk → tidak bisa dihitung qty (' + r.galat.message + ')'); return; }
  const sesudah = r.gl.reduce((s, x) => s + Number(x.qty || 0), 0);
  ok(sesudah === sebelum, n + ' produk → total qty ' + sesudah + ' = ' + sebelum + ' (tidak ada barang hilang)');
});

/* 3. KOTAK "LAINNYA" benar: PID khusus, qty = sisa, gabung = jumlah produk digabung */
const r20 = gabung(20);
const kotakGabung = r20.gl ? r20.gl.find(x => x.pid === '__gabung__') : null;
ok(!!kotakGabung, 'ada kotak "Lainnya" saat produk melebihi batas');
if (kotakGabung) {
  /* 20 produk, 7 sisakan, jadi 20-7 = 13 produk digabung */
  ok(kotakGabung.gabung === 13, 'kotak Lainnya menggabungkan 13 produk (dapat ' + kotakGabung.gabung + ')');
  const sisaQty = 20 - 7;
  let harapan = 0;
  for (let i = 8; i <= 20; i++) harapan += 10 + i;
  ok(kotakGabung.qty === harapan, 'qty kotak Lainnya ' + kotakGabung.qty + ' = jumlah sisa ' + harapan);
  ok(/^Lainnya \(13 produk\)$/.test(kotakGabung.nama), 'nama kotak: "' + kotakGabung.nama + '"');
  ok(!!kotakGabung.gabungLabel, 'kotak Lainnya menyimpan label produk yang digabung');
}

/* 4. TEPAT DI BAWAH BATAS: 7 dan 8 produk TIDAK boleh dapat kotak Lainnya */
[7, 8].forEach(n => {
  const r = gabung(n);
  if (r.galat) { ok(false, n + ' produk → tidak bisa dihitung (' + r.galat.message + ')'); return; }
  ok(!r.gl.some(x => x.pid === '__gabung__'),
    n + ' produk → tidak ada kotak Lainnya (semua tampil sendiri)');
  ok(r.gl.length === n, n + ' produk → ' + r.gl.length + ' kubus, satu per produk');
});

/* 5. Kontrak batas: rak jauh = 8, rak detail = tanpa batas */
ok(/var MAKS = \(detailRak\(r\.id\) \|\| levelDibuka\(r\.id, lv\)\) \? \d+ : MAKS_RINGKAS;/.test(src),
  'batas MAKS ditentukan mode detail (rak jauh = MAKS_RINGKAS)');
ok(/var MAKS_RINGKAS = 8;/.test(src), 'MAKS_RINGKAS = 8 untuk rak jauh');

/* 5b. MODE DETAIL: rak terpilih/fokus menampilkan SEMUA produk, tanpa kotak Lainnya */
const detail = gabung(60, true);
ok(!detail.galat, 'mode detail 60 produk: tidak melempar exception' +
  (detail.galat ? ' → ' + detail.galat.message : ''));
if (!detail.galat) {
  ok(detail.gl.length === 60, 'mode detail: 60 produk = 60 kubus, semua tampil sendiri');
  ok(!detail.gl.some(x => x.pid === '__gabung__'),
    'mode detail: tidak ada kotak "Lainnya" — semua barang benar-benar terlihat');
  const total = detail.gl.reduce((s, x) => s + Number(x.qty || 0), 0);
  let harapan = 0; for (let i = 1; i <= 60; i++) harapan += 10 + i;
  ok(total === harapan, 'mode detail: total qty ' + total + ' = ' + harapan);
}

/* 6. build() dibungkus try/catch — kalau rak error, rak lain tetap hidup */
ok(/try \{\s*\n\s*build\(\);/.test(src),
  'build() dibungkus try/catch di bangunUlang()');
ok(/Ada rak yang gagal digambar/.test(src),
  'galat build ditampilkan sebagai pesan, bukan diam-diam');

/* 7. Tidak ada lagi PENGGUNAAN kode gl[MAKS-1].
      Komentar penjelasan bug sengaja menyebut pola lamanya, jadi teks mentah
      TIDAK bisa dipakai — harus buang komentar dulu. Fungsi buangKomentar di
      bawah menyatukan seluruh isi komentar, bukan cuma baris mulainya. */
function buangKomentar(t) {
  let out = '', i = 0, n = t.length;
  while (i < n) {
    if (t[i] === '/' && t[i + 1] === '*') {
      const a = t.indexOf('*/', i + 2);
      i = a < 0 ? n : a + 2;                 /* lompati seluruh isi komentar */
      out += ' ';
    } else if (t[i] === '/' && t[i + 1] === '/') {
      while (i < n && t[i] !== '\n') i++;
      out += ' ';
    } else if (t[i] === '"' || t[i] === "'" || t[i] === '`') {
      const q = t[i]; out += t[i]; i++;
      while (i < n && t[i] !== q) { out += t[i] === '\n' ? '\n' : ' '; i++; }
      if (i < n) { out += q; i++; }
    } else { out += t[i]; i++; }
  }
  return out;
}
const kodeMurni = buangKomentar(src);
ok(!/gl\[\s*MAKS\s*-\s*1\s*\]/.test(kodeMurni),
  'tidak ada lagi akses gl[MAKS-1] langsung (off-by-one yang jadi undefined)');
ok(!/\.splice\(\s*MAKS/.test(kodeMurni),
  'tidak lagi pakai splice(MAKS-1) yang menghapus kotak terakhir sendiri');

console.log(LOG.join('\n'));
if (errs.length) { console.log('\n❌ GAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\n✅ SEMUA UJI LULUS');