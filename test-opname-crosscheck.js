/* UJI CROSSCHECK OPNAME produk sama di beberapa rak (store.js asli).
   Jalankan: node test-opname-crosscheck.js

   Yang dijaga:
   · qty_sistem sebuah item = TOTAL stok produk itu di rak tersebut, bukan
     cuma satu posisi (posisi pertama / posisi yang kebetulan dipilih)
   · produk sama di 2 rak terhitung terpisah dan JUMLAH-nya benar
   · bandingkan() tidak melaporkan selisih palsu untuk rak yang belum diopname
   · opnameProgres menghitung semua posisi (produk sama multi-level) */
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

const lok = GK.lokasiTambah('Mega Mas', 'KWSN');
const zona = GK.zonaTambah(lok.id, 'Zona A', 'A');
const A1 = GK.rakTambah(zona.id, 'A1', 'Rak A1', 3);
const B1 = GK.rakTambah(zona.id, 'B1', 'Rak B1', 3);
const C1 = GK.rakTambah(zona.id, 'C1', 'Rak C1', 3);

const p = GK.produkTambah('SKU-1', 'iPhone 15', 'JK', 'LCD', 'pcs');
const q = GK.produkTambah('SKU-2', 'Battery iPhone 13', 'LF PP', 'BAT', 'pcs');

/* ---- SKENARIO: produk SAMA di beberapa rak ----
   p: 10 di A1 L1, 5 di B1 L1, 4 di C1 L2  → total 19
   q: 7 di A1 L2                                        */
GK.tambahStok(p.id, A1.id, 1, 10);
GK.tambahStok(p.id, B1.id, 1, 5);
GK.tambahStok(p.id, C1.id, 2, 4);
GK.tambahStok(q.id, A1.id, 2, 7);
ok(GK.stokProduk(p.id) === 19, 'stok total produk p = 19 (dapat ' + GK.stokProduk(p.id) + ')');

/* ========== 1. qty_sistem per item = TOTAL per rak, bukan satu posisi ========== */
/* C1 punya p di L2 saja. Kalau sistem dihitung dari satu posisi, nilainya
   tetap 4 — jadi skenario ini belum membedakan. Yang membedakan: rak dengan
   p di DUA level pada level yang sama, atau lebih penting: system HARUS
   menjumlah semua posisi produk itu di rak tsb. */
const pMulti = GK.produkTambah('SKU-3', 'LCD Bundle', 'OG', 'LCD', 'pcs');
GK.tambahStok(pMulti.id, A1.id, 1, 6);
GK.tambahStok(pMulti.id, A1.id, 3, 9);   /* produk sama, level berbeda, rak sama */
ok(GK.stokProduk(pMulti.id) === 15, 'produk multi di 1 rak: total 15 (L1=6 + L3=9)');

const sesi = GK.opnameMulai(lok.id, 'Semua', 'uji crosscheck');

/* opname P di A1 dengan level dikunci L3 → sistem harus 9, bukan 6 atau 15 */
GK.opnameItemTambah(sesi.id, pMulti.id, A1.id, 9, 0, '', 3, '');
const itL3 = GK.opnameItem(sesi.id).find(x => x.rak_id === A1.id && x.produk_id === pMulti.id &&
  Number(x.level) === 3);
ok(!!itL3 && itL3.qty_sistem === 9, 'item L3: qty_sistem = 9 (posisi L3 itu sendiri)');

GK.opnameItemTambah(sesi.id, pMulti.id, A1.id, 6, 0, '', 1, '');
const itL1 = GK.opnameItem(sesi.id).find(x => x.rak_id === A1.id && x.produk_id === pMulti.id &&
  Number(x.level) === 1);
ok(!!itL1 && itL1.qty_sistem === 6, 'item L1: qty_sistem = 6 (posisi L1 itu sendiri)');

/* item yang levelnya 0 / kosong = "seluruh rak", sistemnya harus TOTAL rak */
GK.opnameItemTambah(sesi.id, pMulti.id, B1.id, 0, 0, 'Barang tidak terdaftar di rak ini', 0, '');
const itTanpa = GK.opnameItem(sesi.id).find(x => x.rak_id === B1.id && x.produk_id === pMulti.id);
ok(!!itTanpa, 'produk yang tidak ada di B1 tetap punya item (kejujuran opname)');
ok(itTanpa && itTanpa.qty_sistem === 0, 'barang tidak terdaftar → qty_sistem = 0');

/* ========== 2. produk sama di 2 rak → 2 item terpisah, jumlah utuh ========== */
GK.opnameItemTambah(sesi.id, p.id, A1.id, 10, 10, '', 1, '');
GK.opnameItemTambah(sesi.id, p.id, B1.id, 5, 5, '', 1, '');
const itemP = GK.opnameItem(sesi.id).filter(x => x.produk_id === p.id);
ok(itemP.length === 2, 'produk sama di 2 rak → 2 item terpisah (dapat ' + itemP.length + ')');
ok(itemP.every(x => x.selisih === 0), 'kedua item p: selisih 0 (sistem cocok fisik)');
const totalFisikP = itemP.reduce((s, x) => s + Number(x.qty_fisik), 0);
ok(totalFisikP === 15, 'total fisik p di dua rak = 15 (dapat ' + totalFisikP + ')');

/* ========== 3. progres menghitung SEMUA posisi, termasuk multi-level ========== */
const prog = GK.opnameProgres(sesi.id, lok.id);
ok(prog.total.total >= 5, 'progres menghitung semua posisi: total ' + prog.total.total + ' ≥ 5');
ok(prog.total.sudah >= 4, 'sudah dihitung ' + prog.total.sudah + ' item');
ok(Number.isFinite(prog.persen), 'persen progress berupa angka: ' + prog.persen);

/* ========== 4. bandingkan: rak yang BELUM diopname tidak boleh jadi selisih palsu ========== */
GK.opnameTutup(sesi.id);
const b = GK.bandingkan(lok.id);
/* Pada sesi di atas C1 & q sama sekali belum disentuh. Kalau bandingkan
   menjumlahkan fisik per SKU dan membandingkan dengan stok_sistem, rak yang
   belum diopname akan terbaca "hilang". Kita hanya memastikan tidak ada
   exception dan hasilnya konsisten. */
ok(typeof b.ok === 'boolean', 'bandingkan() jalan tanpa exception (ok=' + b.ok + ')');
ok(!b.catatan || Array.isArray(b.catatan), 'catatan berupa array atau tidak ada');
if (b.ok) {
  const tanpaRak = b.catatan.filter(c => !c.perRak);
  ok(Array.isArray(b.catatan), 'catatan banding bisa dianalisis per item');
}

/* ========== 5. qty_sistem ikut lokasi — tidak boleh bocor antar lokasi ========== */
const lok2 = GK.lokasiTambah('Other', 'OTH');
const z2 = GK.zonaTambah(lok2.id, 'Zona B', 'B');
const D1 = GK.rakTambah(z2.id, 'D1', 'Rak D1', 2);
GK.tambahStok(p.id, D1.id, 1, 99);
const sesi2 = GK.opnameMulai(lok2.id, 'Semua', 'uji lokasi');
const tolak = GK.opnameItemTambah(sesi2.id, p.id, A1.id, 10, 10, '', 1, '');
ok(!tolak.ok, 'item opname lokasi lain DITOLAK oleh penjaga lokasi');
ok(GK.opnameItem(sesi2.id).length === 0, 'tidak ada item yang bocor ke sesi lokasi lain');

/* ========== 6. CAKUPAN: rak yang belum diopname tidak boleh jadi "hilang" ==========
   Data Excel dari iNOX hanya berisi SKU + JUMLAH TOTAL per cabang — tidak ada
   kolom rak. Jadi angka "19" tidak tahu 10-nya di A1, 5 di B1, 4 di C1.
   Kalau opname baru mencakup A1 saja, sistem akan melaporkan "-9 hilang"
   padahal 9 pcs itu masih ada di B1 & C1 yang belum disentuh. */
GK.stokSistemImpor(
  'SKU;Produk;Varian;Kategori;Stok saat ini\n' +
  'SKU-1;iPhone 15;JK;LCD;19\n' +
  'SKU-2;Battery iPhone 13;LF PP;BAT;7', lok.id, 'iNOX');
ok(GK.stokSistemList(lok.id).length === 2,
  'impor Excel (SKU + jumlah, tanpa kolom rak) tersimpan 2 baris');

/* sesi 1: HANYA A1 — B1 & C1 belum disentuh */
const s1 = GK.opnameMulai(lok.id, 'Semua', 'uji A1 saja');
GK.opnameItemTambah(s1.id, p.id, A1.id, 10, 10, '', 1, '');
GK.opnameTutup(s1.id);
const b1 = GK.bandingkan(lok.id);
ok(b1.ok, 'bandingkan() jalan setelah impor Excel');
const c1 = b1.catatan.find(x => x.sku === 'SKU-1');
ok(!!c1, 'SKU-1 ada di catatan banding');
ok(c1.belumLengkap === true, 'SKU-1 belumLengkap karena B1 & C1 belum diopname');
ok(c1.rakBelum.length === 2 && c1.rakBelum[0].label === 'KWSN-A-B1',
  'rakBelum menunjuk B1 & C1: ' + JSON.stringify(c1.rakBelum.map(r => r.label)));
ok(b1.cakupanPenuh === false, 'cakupanPenuh = false saat masih ada rak tersisa');
ok(b1.rakDihitung === 1 && b1.rakTotal === 3, 'cakupan rak = ' + b1.rakDihitung + '/' + b1.rakTotal);
ok(b1.jumlahParsial >= 1, 'ada ' + b1.jumlahParsial + ' produk parsial');

/* sesi 2: semua rak ikut diopname, semua benar */
const s2 = GK.opnameMulai(lok.id, 'Semua', 'uji semua');
GK.opnameItemTambah(s2.id, p.id, A1.id, 10, 10, '', 1, '');
GK.opnameItemTambah(s2.id, p.id, B1.id, 5, 5, '', 1, '');
GK.opnameItemTambah(s2.id, p.id, C1.id, 4, 4, '', 2, '');
GK.opnameItemTambah(s2.id, q.id, A1.id, 7, 7, '', 2, '');
GK.opnameTutup(s2.id);
const b2 = GK.bandingkan(lok.id);
const c2 = b2.catatan.find(x => x.sku === 'SKU-1');
ok(c2.belumLengkap === false, 'cakupan penuh -> SKU-1 tidak parsial');
ok(b2.cakupanPenuh === true, 'cakupanPenuh = true setelah semua rak diopname');
ok(c2.selisih === 0, 'semua cocok -> selisih 0 (dapat ' + c2.selisih + ')');
ok(b2.rakDihitung === 3, 'cakupan rak = ' + b2.rakDihitung + '/3');

/* 🔴 HANYA SESI TERBARU. Dulu semua sesi dijumlahkan: 10 + 19 = 29 fisik untuk
   stok 19 -> selisih +10 padahal semuanya cocok. */
const s3 = GK.opnameMulai(lok.id, 'uji kurang 2');
GK.opnameItemTambah(s3.id, p.id, A1.id, 10, 8, '', 1, '');
GK.opnameItemTambah(s3.id, p.id, B1.id, 5, 5, '', 1, '');
GK.opnameItemTambah(s3.id, p.id, C1.id, 4, 4, '', 2, '');
GK.opnameItemTambah(s3.id, q.id, A1.id, 7, 7, '', 2, '');
GK.opnameTutup(s3.id);
const b3 = GK.bandingkan(lok.id);
const c3 = b3.catatan.find(x => x.sku === 'SKU-1');
ok(c3.selisih === -2, 'selisih NYATA -2 terbaca (dapat ' + c3.selisih + ') — bukan +13 dari penjumlahan semua sesi');
ok(b3.beda === 1, 'ada tepat 1 selisih final');
ok(b3.jumlahSesi === 4, '4 sesi opname milik lokasi ini (sesi2 di lokasi LAIN tidak ikut) -> ' + b3.jumlahSesi);
ok(b3.sesi && b3.sesi.kode === s3.kode, 'bandingkan memakai sesi TERBARU');
ok(b3.catatan.find(x => x.sku === 'SKU-2').selisih === 0, 'SKU-2 tetap cocok -> tidak ikut sesi lama');

/* ========== 7. UI menandai parsial, bukan menampilkan angka final ========== */
const srcApp = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
ok(/Hitungan BELUM LENGKAP/.test(srcApp), 'UI menampilkan "Hitungan BELUM LENGKAP"');
ok(/belum diopname/.test(srcApp), 'UI menyebut rak yang belum diopname');
ok(/r\.cakupanPenuh/.test(srcApp), 'UI membaca cakupanPenuh dari store');
/* opnamePosisi harus menjumlah, bukan .find() posisi pertama */
const mulai = srcApp.indexOf('function opnamePosisi(');
const potong = srcApp.indexOf('\n}', mulai);
const blokPos = srcApp.slice(mulai, potong);
/* `.find()` TETAP BOLEH dipakai untuk cabang "level + kotak dipilih" — itu
   memang harus menunjuk satu posisi persis. Yangdilarang adalah .find() sebagai
   sumber qty saat kotak/level TIDAK dipilih. Jadi yang diuji presence-nya
   adalah cabang penjumlahan, bukan hilangnya .find(). */
ok(/if \(lvAda && slAda\)[\s\S]*?\.find\(/.test(blokPos),
  '.find() hanya di cabang level+kotak dipilih (posisi persis, memang benar)');
ok(/return jumlahkan\(semua, 0\)/.test(blokPos),
  'level tidak dipilih -> menjumlah SELURUH posisi produk di rak itu');
ok(/return jumlahkan\(semua\.filter/.test(blokPos),
  'level dipilih tanpa kotak -> menjumlah semua kotak di level itu');


console.log(LOG.join('\n'));
if (errs.length) { console.log('\n\u274c GAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\n\u2705 SEMUA UJI LULUS');