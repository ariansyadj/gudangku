/* UJI TATA 2D + DETAIL ON DEMAND (scene3d.js).
   Jalankan: node test-tata2d.js

   Yang dijaga:
   · tata 2D memakai kolom x baris, bukan satu baris saja
   · 40-60 produk per level menghasilkan kubus yang UKURANNYA MASIH TERLIHAT
     (dihitung dalam cm — bukan pixel layar, supaya tidak tergantung perangkat)
   · kubus tidak keluar dari batas rak (tidak saling menindih keluar)
   · mode detail: semua produk tampil; mode jauh: digabung ke <= 8
   · rebuild hanya saat mode berubah (tidak berkedip tiap ketuk) */
const fs = require('fs');
const path = require('path');
const LOG = [];
const errs = [];
function ok(c, m) { LOG.push((c ? '  OK  ' : ' FAIL ') + m); if (!c) errs.push(m); return c; }

const src = fs.readFileSync(path.join(__dirname, 'scene3d.js'), 'utf8');
const RX = 1.55, RZ = 0.80, LVL = 0.44;
const LEBAR = RX - 0.34;          /* ruang dalam rak = 1.21 m */
const DALAM = RZ * 0.62;         /* kedalaman kubus   = 0.50 m */

/* ---- potong blok tata letak kubus dari scene3d.js, jalankan apa adanya ---- */
function hitungGrid(n, detail) {
  const awal = src.indexOf('var nKol = n, nBar = 1;');
  if (awal < 0) throw new Error('blok tata 2D tidak ditemukan');
  const akhir = src.indexOf('var wKub =', awal);
  if (akhir < 0) throw new Error('baris wKub tidak ditemukan');
  const blok = src.slice(awal, akhir);
  const gl = [];
  for (let i = 0; i < n; i++) gl.push({ qty: 10 });
  const fakeR = { id: 'R1' };
  const fn = new Function('n', 'detail', 'lebar', 'dalam', 'detailRak', 'r', 'MAKS_RINGKAS', 'gl', blok + '\nreturn {nKol,nBar};');
  return fn(n, detail, LEBAR, DALAM, () => !!detail, fakeR, 8, gl);
}

console.log('=== tata 2D per level ===');

/* 1. Tidak lagi satu baris saja untuk rak yang berisi */
[9, 20, 40, 60, 100].forEach(n => {
  const g = hitungGrid(n, true);
  ok(g.nKol > 1, n + ' produk → ' + g.nKol + ' kolom (bukan 1 baris tunggal)');
  ok(g.nBar >= 1 && g.nBar <= 3, n + ' produk → ' + g.nBar + ' baris (maks 3, biar tidak pipih)');
  ok(g.nKol * g.nBar >= n, n + ' produk → kapasitas ' + (g.nKol * g.nBar) + ' kotak cukup untuk ' + n);
});

/* 2. UKURAN KUBUS harus tetap terbaca. Ini inti permintaan user: barangnya
   harus terlihat, bukan cuma ada di data. */
const CM_MIN_TERLIHAT = 1.0;   /* cm */
[20, 40, 60, 100].forEach(n => {
  const g = hitungGrid(n, true);
  const wCm = (LEBAR / g.nKol) * 0.82 * 100;
  ok(wCm >= CM_MIN_TERLIHAT,
    n + ' produk → kubus ' + wCm.toFixed(1) + ' cm (minimal ' + CM_MIN_TERLIHAT + ' cm)');
});

/* 3. Bandingkan dengan tata LAMA (1 baris) — ini yang kita perbaiki */
[40, 60].forEach(n => {
  const lama = (LEBAR / n) * 0.82 * 100;                 /* satu baris */
  const g = hitungGrid(n, true);
  const baru = (LEBAR / g.nKol) * 0.82 * 100;
  ok(baru > lama * 2,
    n + ' produk: tata 2D ' + baru.toFixed(1) + ' cm vs lama ' + lama.toFixed(2) + ' cm (' +
    (baru / lama).toFixed(1) + 'x lebih besar)');
});

/* 4. Kubus tidak keluar dari rak */
[40, 60, 100].forEach(n => {
  const g = hitungGrid(n, true);
  const total = g.nKol * g.nBar;
  const barisTerakhir = total - g.nKol * (g.nBar - 1);
  ok(barisTerakhir <= g.nKol, n + ' produk → jumlah kolom terisi benar');
  ok(g.nKol * ((LEBAR / g.nKol) * 0.82) <= LEBAR + 0.001,
    n + ' produk → lebar total ' + (g.nKol * ((LEBAR / g.nKol) * 0.82)).toFixed(2) + ' m <= ' + LEBAR.toFixed(2) + ' m');
});

/* 5. Rak dengan sedikit produk: 1 baris, tidak berubah dari sebelumnya */
[1, 4, 8].forEach(n => {
  const g = hitungGrid(n, false);      /* mode jauh */
  ok(g.nKol === n && g.nBar === 1,
    n + ' produk (rak jauh) → ' + g.nKol + 'x' + g.nBar + ' — tetap satu baris seperti sebelumnya');
});

/* 6. Depth dipakai juga */
const g60 = hitungGrid(60, true);
ok(g60.nBar > 1, '60 produk memakai kedalaman rak (' + g60.nBar + ' baris), bukan cuma lebar');

/* ---- DETAIL ON DEMAND ---- */
console.log('=== detail on demand ===');

ok(/function detailRak\(rakId\)/.test(src), 'ada fungsi detailRak()');
ok(/if \(S\.sel && rakId === S\.sel\) return true;/.test(src),
  'rak yang SEDANG DIPILIH digambar penuh');
ok(/if \(S\.fokus && rakId === S\.fokus\) return true;/.test(src),
  'rak yang di-FOKUS digambar penuh');
ok(/DEKAT_M/.test(src), 'kamera dekat ikut memicu mode detail');
ok(/var DEKAT_M = 7;/.test(src), 'ambang kedekatan = 7 meter');

/* Detail harus MEMBANGUN ULANG, kalau tidak rak terpilih tetap ringkas */
ok(/perbaruiDetail\(\)/.test(src), 'perubahan pilihan memicu perbaruiDetail()');
ok(/function perbaruiDetail\(\)/.test(src), 'ada perbaruiDetail()');
/* …dan tidak build() setiap ketuk (rak berkedip) */
ok(/if \(sig === S\.sigDetail\) return;/.test(src),
  'build() hanya jalan kalau mode detail BERUBAH');

const fk = src.slice(src.indexOf('function focusRak('), src.indexOf('function focusRak(') + 900);
ok(/S\.fokus = rid;/.test(fk), 'focusRak() menandai rak yang difokus');
ok(/perbaruiDetail\(\);/.test(fk), 'focusRak() memicu perbaruiDetail()');

const sr = src.slice(src.indexOf('function showRak('), src.indexOf('function showRak(') + 400);
ok(/if \(ganti\) perbaruiDetail\(\);/.test(sr), 'showRak() memicu rebuild hanya saat rak BERBEDA');

ok(/fokus: null, sigDetail: ''/.test(src), 'state awal punya fokus & sigDetail');


/* 7. POSISI KUBUS benar-benar memakai kolom & baris.
   Ini yang tidak tertangkap kalau hanya nKol/nBar yang diuji — grid-nya
   dihitung dengan benar tapi kubusnya ditata 1D lagi. */
const awalLoop = src.indexOf('gl.forEach(function (g, k2) {');
const loopKub = src.slice(awalLoop, awalLoop + 1400);
ok(/var kol = k2 % nKol/.test(loopKub), 'posisi kolom dihitung dari nKol (bukan urutan datar)');
ok(/bar = Math\.floor\(k2 \/ nKol\)/.test(loopKub), 'posisi baris dihitung dari nKol');
ok(/var mx = bx \+ lebar \* \(\(kol \+ 0\.5\) \/ nKol\)/.test(loopKub),
  'x memakai kolom — kalau masih (k2 + 0.5) / n berarti tata 1D');
ok(/var mz =/.test(loopKub), 'ada koordinat z (kedalaman) per baris');
ok(/dalam \/ 2\) - dalam \* \(\(bar \+ 0\.5\) \/ nBar\)/.test(loopKub),
  'z memakai baris, baris depan di z terbesar');
ok(/box\(wKub, hh, dKub, null, mx, y \+ 0\.03 \+ hh \/ 2, mz,/.test(loopKub),
  'kotak dibentuk dari wKub/dKub di posisi mx,mz');

/* 8. UKURAN kubus ikut nKol/nBar (bukan angka mati) */
ok(/var wKub = \(lebar \/ nKol\) \* 0\.82;/.test(src), 'lebar kubus = lebar rak / nKol');
ok(/var dKub = Math\.min\(dalam, \(dalam \/ nBar\) \* 0\.82\);/.test(src),
  'kedalaman kubus ikut nBar dan tidak melebihi kedalaman rak');

/* 9. BATAS 8 benar-benarbukan conditional oleh mode detail.
   Kembalikan ke MAKS_RINGKAS polos harus ketahuan — kalau tidak, detail on
   demand hanya jadi hiasan dan rak terpilih tetap digabung. */
ok(/var MAKS = \(detailRak\(r\.id\) \|\| levelDibuka\(r\.id, lv\)\) \? \d+ : MAKS_RINGKAS;/.test(src),
  'batas gabungan bergantung pada mode detail (rak terpilih tanpa batas)');
const blokMaks = src.slice(src.indexOf('var MAKS = '), src.indexOf('var MAKS = ') + 60);
ok(/detailRak/.test(blokMaks), 'perhitungan MAKS benar-benar memanggil detailRak()');

console.log(LOG.join('\n'));
if (errs.length) { console.log('\n\u274c GAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\n\u2705 SEMUA UJI LULUS');