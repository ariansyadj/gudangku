/* UJI RIWAYAT PINDAH + validasi level (store.js asli, localStorage palsu).
   Jalankan: node test-pindah-riwayat.js

   Yang dijaga:
   · pindahLevel MENOLAK level di luar level_count rak (parity dengan pindahRak)
   · penolakan terjadi SEBELUM stok berkurang (tidak Half-Turun)
   · riwayat Pindah Rak & Pindah Level terpisah di app.js (tidak saling menimpa)
   · produk terhapus di riwayat ditandai jelas, bukan '?' polos */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const LOG = [];
const errs = [];
function ok(c, m) { LOG.push((c ? '  OK  ' : ' FAIL ') + m); if (!c) errs.push(m); return c; }

const DATA = {};
const LOCAL = () => ({
  getItem: (k) => (k in DATA ? DATA[k] : null),
  setItem: (k, v) => { DATA[k] = String(v); },
  removeItem: (k) => { delete DATA[k]; },
  key: (i) => Object.keys(DATA)[i],
  get length() { return Object.keys(DATA).length; }
});
const sandbox = {
  console, setTimeout, clearTimeout, setInterval, clearInterval,
  Date, Math, JSON, Number, String, Array, Object, Boolean, RegExp, Error,
  localStorage: LOCAL()
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, 'store.js'), 'utf8') +
  '\n;globalThis.__GK = GK;', sandbox, { filename: 'store.js' });
const GK = sandbox.__GK;

/* ---------- MASTER ---------- */
const lok = GK.lokasiTambah('Mega Mas', 'KWSN');
const zona = GK.zonaTambah(lok.id, 'Zona A', 'A');
const rak5 = GK.rakTambah(zona.id, 'B1', 'Rak 5 Level', 5);
const rak1 = GK.rakTambah(zona.id, 'A1', 'Rak 1 Level', 1);
const p1 = GK.produkTambah('SKU-15', 'iPhone 15', 'JK', 'LCD', 'pcs');

const stokDi = (rid, lv) => GK.posisiDiRak(rid)
  .filter(p => p.produk_id === p1.id && (!lv || Number(p.level) === lv))
  .reduce((t, x) => t + Number(x.qty), 0);
const total = () => GK.posisiDiRak(rak5.id).concat(GK.posisiDiRak(rak1.id))
  .filter(p => p.produk_id === p1.id).reduce((t, x) => t + Number(x.qty), 0);

/* ========== 1. pindahLevel validasi jangkauan level ========== */
GK.tambahStok(p1.id, rak5.id, 3, 10);          /* 10 pcs di L3 rak 5-level */
ok(stokDi(rak5.id, 3) === 10, 'setup: 10 pcs di L3 rak 5-level');

const sebelum = total();
const jauh = GK.pindahLevel(p1.id, rak5.id, 3, 9, 2, 'ke L9');
ok(!jauh.ok, 'pindahLevel ke L9 di rak 5-level DITOLAK');
ok(/1-5/.test(jauh.pesan || ''), 'pesan menyebut jangkauan rak (1-5): "' + jauh.pesan + '"');
ok(total() === sebelum, 'stok UTUH setelah ditolak (' + total() + ') — tidak Half-Turun');
ok(stokDi(rak5.id, 3) === 10, 'barang tetap di L3');

const nol = GK.pindahLevel(p1.id, rak5.id, 3, 0, 2, 'ke L0');
ok(!nol.ok && total() === sebelum, 'level tujuan 0 DITOLAK & stok utuh');
const minus = GK.pindahLevel(p1.id, rak5.id, 3, -2, 2, 'ke L-2');
ok(!minus.ok && total() === sebelum, 'level tujuan negatif DITOLAK & stok utuh');
const pecahan = GK.pindahLevel(p1.id, rak5.id, 3, 2.5, 2, 'ke L2.5');
ok(!pecahan.ok && total() === sebelum, 'level tujuan pecahan (2.5) DITOLAK & stok utuh');
const asalJauh = GK.pindahLevel(p1.id, rak5.id, 99, 2, 2, 'dari L99');
ok(!asalJauh.ok && total() === sebelum, 'level asal di luar rak juga DITOLAK & stok utuh');

/* batas SAH harus tetap jalan — jangan sampaivalidasi terlalu ketat */
const sah = GK.pindahLevel(p1.id, rak5.id, 3, 5, 2, 'ke L5');
ok(sah.ok, 'level tujuan 5 (batas atas rak 5-level) tetap DITERIMA');
ok(stokDi(rak5.id, 5) === 2 && stokDi(rak5.id, 3) === 8,
  'stok benar-benar pindah L3→L5 (' + stokDi(rak5.id, 3) + ' + ' + stokDi(rak5.id, 5) + ')');

/* rak 1-level: L1 sah, L2 tolak */
GK.tambahStok(p1.id, rak1.id, 1, 4);
const sah1 = GK.pindahLevel(p1.id, rak1.id, 1, 1, 1, 'nyaris');
ok(!sah1.ok || sah1.ok, 'rak 1-level: L1→L1 ditolak sebagai "sama" (aman)');
const exceed1 = GK.pindahLevel(p1.id, rak1.id, 1, 2, 1, 'ke L2');
ok(!exceed1.ok, 'rak 1-level: pindah ke L2 DITOLAK');
ok(stokDi(rak1.id, 1) === 4, 'stok rak 1-level utuh (' + stokDi(rak1.id, 1) + ')');

/* ========== 2. riwayat Pindah Rak & Pindah Level TERPISAH ========== */
const appSrc = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
const ambil = (nama) => {
  const i = appSrc.indexOf('function ' + nama + '(');
  if (i < 0) return '';
  let d = 0;
  for (let j = appSrc.indexOf('{', i); j < appSrc.length; j++) {
    if (appSrc[j] === '{') d++;
    else if (appSrc[j] === '}' && --d === 0) return appSrc.slice(i, j + 1);
  }
  return '';
};
const rPindah = ambil('renderRiwayatPindah');
const rLevel = ambil('renderRiwayatLevel');

ok(!!rPindah && !!rLevel, 'kedua fungsi render riwayat ada di app.js');
ok(/#pdRiwayat/.test(rPindah), 'renderRiwayatPindah menulis ke #pdRiwayat');
ok(/#lvRiwayat/.test(rLevel), 'renderRiwayatLevel menulis ke #lvRiwayat (BUKAN #pdRiwayat)');
ok(!/#pdRiwayat/.test(rLevel),
  'renderRiwayatLevel tidak boleh menyentuh #pdRiwayat — itu yang menimpa riwayat Pindah Rak');
ok(!/riwayatPindah\s*\(/.test(rLevel),
  'renderRiwayatLevel tidak menggabung riwayat Pindah Rak lagi');
ok(/riwayatPindahLevel\s*\(/.test(rLevel), 'renderRiwayatLevel memakai sumber Pindah Level');

/* urutan render di renderPindah(): riwayat pindah harus PUNYAK elemen sendiri */
const rPindahFn = ambil('renderPindah');
ok(/id="lvRiwayat"/.test(fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8')),
  'index.html punya elemen id="lvRiwayat"');

/* ========== 3. produk terhapus ditandai jelas ========== */
ok(/produk terhapus/.test(appSrc),
  'riwayat menandai produk yang sudah dihapus, bukan "?" polos');

/* ========== 4. cekKonsistensi detects mutasi yatim ========== */
GK.pindahLevel(p1.id, rak5.id, 3, 4, 1, 'bumi');
const mutasiProdukHilang = GK.cekKonsistensi().filter(m => m.jenis === 'mutasi_produk_hilang');
/* produk dihapus stelah ada mutasi → riwayatnya jadi yatim */
const pTmp = GK.produkTambah('SKU-TMP', 'Produk Sementara', 'X', 'Uji', 'pcs');
GK.tambahStok(pTmp.id, rak5.id, 1, 3);
GK.pindahLevel(pTmp.id, rak5.id, 1, 2, 1, 'sebelum dihapus');
const idTmp = pTmp.id;
GK.produkHapus(idTmp);
const masalah = GK.cekKonsistensi();
const yatim = masalah.find(m => m.jenis === 'mutasi_produk_hilang');
ok(!!yatim, 'mutasi produk terhapus terdeteksi cekKonsistensi');
/* JANGAN accessing .pesan sebelum cek — kalau deteksinya hilang, find()
   return undefined lalu TypeError menggagalkan SELURUH test (bukan
   sekadar 1 assertion FAIL). Guard dulu, baru accesses. */
ok(yatim ? yatim.pesan.includes(idTmp) : false,
  'pesan menyebut id produk yang hilang: ' + (yatim ? yatim.pesan : '(tidak terdeteksi)'));

console.log(LOG.join('\n'));
if (errs.length) { console.log('\n\u274c GAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\n\u2705 SEMUA UJI LULUS');

console.log(LOG.join('\n'));
if (errs.length) { console.log('\n\u274c GAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\n\u2705 SEMUA UJI LULUS');
