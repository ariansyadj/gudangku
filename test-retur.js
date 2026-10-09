/* UJI FITUR RETUR (store.js asli, localStorage palsu di node).
   Jalankan: node test-retur.js

   Yang dijaga:
   · rak karantina hanya bisa ditunjuk kalau peran='retur'
   · returMasuk memindahkan stok ATOMIK (gagal = stok rak asal utuh)
   · rak asal & karantina wajib satu lokasi
   · Layak  -> barang balik ke rak normal, retur ditutup
   · Cacat  -> barang TETAP di karantina, stok tidak bergerak
   · Tolak  -> barang dikeluarkan, total stok turun
   · retur tidak bisa diputuskan dua kali
   · tidak bisa menurunkan peran rak karantina yang masih berisi
   · ringkasan per kondisi benar */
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
const lA = GK.lokasiTambah('Mega Mas', 'KWSN');
const zA = GK.zonaTambah(lA.id, 'Zona A', 'A');
const rakNormal = GK.rakTambah(zA.id, 'N1', 'Rak Normal', 4);
const rakKarantina = GK.rakTambah(zA.id, 'R1', 'Rak Karantina', 4);
const rakLain = GK.rakTambah(zA.id, 'R2', 'Rak Karantina 2', 4);
const lB = GK.lokasiTambah('Other', 'OTH');                 /* lokasi lain */
const zB = GK.zonaTambah(lB.id, 'Zona B', 'B');
const rakLokasiLain = GK.rakTambah(zB.id, 'X1', 'RakXB', 2);

const p1 = GK.produkTambah('SKU-1', 'LCD iPhone 11', 'JK', 'LCD', 'pcs');
const p2 = GK.produkTambah('SKU-2', 'Battery iPhone 12', 'PP', 'BAT', 'pcs');
GK.tambahStok(p1.id, rakNormal.id, 1, 10);
GK.tambahStok(p2.id, rakNormal.id, 2, 5);

const stok = (pid, rid) => GK.posisiDiRak(rid)
  .filter(p => p.produk_id === pid).reduce((t, x) => t + Number(x.qty), 0);
const semuaRakUji = [rakNormal.id, rakKarantina.id, rakLain.id, rakLokasiLain.id];
const totalStok = (pid) => semuaRakUji
  .reduce((t, rid) => t + GK.posisiDiRak(rid).filter(p => p.produk_id === pid)
    .reduce((a, x) => a + Number(x.qty), 0), 0);

/* ================= 1. peran rak ================= */
ok(GK.rakPeran(rakNormal.id) === 'gudang', 'rak baru default peran=gudang');
ok(GK.rakSetPeran(rakKarantina.id, 'retur').ok, 'rak bisa ditandai karantina');
ok(GK.rakPeran(rakKarantina.id) === 'retur', 'peran tersimpan');
ok(GK.rakReturList(lA.id).length === 1, 'rakReturList lokasi A = 1 rak');
ok(GK.rakReturList(lB.id).length === 0, 'rakReturList lokasi lain = 0');

/* rak yang masih berisi barang jualan tidak boleh ditandai karantina */
const rakBerisi = GK.rakSetPeran(rakNormal.id, 'retur');
ok(!rakBerisi.ok && /dikosongkan/.test(rakBerisi.pesan),
  'rak berisi barang normal tidak bisa ditandai karantina: "' + rakBerisi.pesan + '"');
ok(GK.rakPeran(rakNormal.id) === 'gudang', 'peran rak normal tidak berubah');

/* ================= 2. guard returMasuk ================= */
const g1 = GK.returMasuk(p1.id, rakNormal.id, rakNormal.id, 3, 'x');
ok(!g1.ok, 'rak asal = rak tujuan ditolak');
const g2 = GK.returMasuk(p1.id, rakNormal.id, rakLain.id, 3, 'x');
ok(!g2.ok && /peran|karantina/i.test(g2.pesan),
  'rak tujuan yang bukan karantina ditolak: "' + g2.pesan + '"');
const g3 = GK.returMasuk(p1.id, rakNormal.id, rakKarantina.id, 999, 'x');
ok(!g3.ok, 'qty melebihi stok ditolak');
ok(stok(p1.id, rakNormal.id) === 10 && stok(p1.id, rakKarantina.id) === 0,
  'STOK UTUH setelah 3 penolakan (normal=' + stok(p1.id, rakNormal.id) +
  ', karantina=' + stok(p1.id, rakKarantina.id) + ')');
const g4 = GK.returMasuk(p1.id, rakNormal.id, rakKarantina.id, 0, 'x');
ok(!g4.ok, 'qty 0 ditolak');
/*Retur LOKASI LAIN → karantina lokasi ini. Rak asal DIISI dulu supaya
   failure-nya benar-benar karena lokasi, bukan karena stok kurang — kalau
   stok kosong, guard lokasi tidak pernah tersentuh. */
GK.tambahStok(p1.id, rakLokasiLain.id, 1, 3);
const g5 = GK.returMasuk(p1.id, rakLokasiLain.id, rakKarantina.id, 1, 'x');
ok(!g5.ok && /satu lokasi yang sama/.test(g5.pesan),
  'retur dari rak LOKASI LAIN ke karantina lokasi ini ditolak: "' + g5.pesan + '"');
ok(stok(p1.id, rakLokasiLain.id) === 3 && stok(p1.id, rakKarantina.id) === 0,
  'stok rak lokasi lain UTUH setelah ditolak (tidak bocor ke lokasi ini)');

/* ================= 3. returMasuk berhasil ================= */
const masuk = GK.returMasuk(p1.id, rakNormal.id, rakKarantina.id, 4, 'LCD retur pelanggan');
ok(masuk.ok, 'returMasuk berhasil -> ' + (masuk.ok ? masuk.retur.kode : JSON.stringify(masuk)));
const r1 = masuk.retur;
ok(!!r1 && /^RTN-\d{4}-\d{3}$/.test(r1.kode), 'kode retur_valid: ' + (r1 && r1.kode));
ok(r1.kondisi === 'Menunggu Cek', 'kondisi awal = Menunggu Cek');
ok(stok(p1.id, rakNormal.id) === 6 && stok(p1.id, rakKarantina.id) === 4,
  'stok berpindah 4 pcs (normal=' + stok(p1.id, rakNormal.id) +
  ', karantina=' + stok(p1.id, rakKarantina.id) + ')');
/* rak karantina yang SEDANG BERISI tidak boleh diubah jadi rak normal —
   kalau boleh, barang retur tiba-tiba ikut dianggap rak jualan. */
const turun = GK.rakSetPeran(rakKarantina.id, 'gudang');
ok(!turun.ok && /belum selesai dicek/.test(turun.pesan),
  'rak karantina dgn retur menunggu tidak bisa jadi rak normal: "' + turun.pesan + '"');
ok(GK.rakPeran(rakKarantina.id) === 'retur', 'peran rak karantina tidak berubah');

const mutRetur = GK.mutasiList().filter(m => m.tipe === 'Retur');
ok(mutRetur.length === 2, 'tercatat 2 mutasi tipe Retur (keluar + masuk)');
ok(GK.notifList(true).some(n => n.jenis === 'retur' && /menunggu cek/i.test(n.judul)),
  'notifikasi "menunggu cek" dibuat');
ok(r1.level === 1, 'level retur ikut tercatat dari rak asal (L' + r1.level + ')');

/* retur dari level 2 */
const masuk2 = GK.returMasuk(p2.id, rakNormal.id, rakKarantina.id, 5, 'battery retur', 2, '');
ok(masuk2.ok, 'retur dari level 2 berhasil');
ok(masuk2.retur.level === 2, 'level retur = 2');
ok(stok(p2.id, rakKarantina.id) === 5 && totalStok(p2.id) === 5,
  'barang p2 pindah ke karantina tanpa hilang');

/* ================= 4. CACAT ================= */
const c1 = GK.returTentukan(r1.id, 'Cacat', 'gores parah');
ok(c1.ok, 'returTentukan Cacat berhasil');
ok(stok(p1.id, rakKarantina.id) === 4, 'Cacat: stok TETAP di karantina (tidak bergerak)');
ok(GK.returCari(r1.id).ditutup === false, 'Cacat tidak menutup retur (bisa dicek ulang)');

/* ================= 5. LAYAK ================= */
const l1 = GK.returTentukan(r1.id, 'Layak', 'utuh', rakNormal.id);
ok(l1.ok, 'returTentukan Layak berhasil');
ok(stok(p1.id, rakNormal.id) === 10 && stok(p1.id, rakKarantina.id) === 0,
  'Layak: barang balik ke rak normal (normal=' + stok(p1.id, rakNormal.id) +
  ', karantina=' + stok(p1.id, rakKarantina.id) + ')');
ok(GK.returCari(r1.id).ditutup === true, 'Layak menutup retur');
const l2 = GK.returTentukan(r1.id, 'Layak', '', rakNormal.id);
ok(!l2.ok && /sudah ditutup/.test(l2.pesan), 'retur yang sudah ditutup tidak bisa diputuskan lagi');

const l3 = GK.returTentukan(masuk2.retur.id, 'Layak', '', rakKarantina.id);
ok(!l3.ok && /karantina/i.test(l3.pesan), 'Layak ke rak karantina ditolak');
const l4 = GK.returTentukan(masuk2.retur.id, 'Layak', '', rakLokasiLain.id);
ok(!l4.ok, 'Layak ke rak lokasi lain ditolak');
ok(stok(p2.id, rakKarantina.id) === 5, 'stok p2 UTUH setelah 2 penolakan Layak');

const l5 = GK.returTentukan(masuk2.retur.id, 'Layak', 'sehat', rakNormal.id);
ok(l5.ok, 'Layak ke rak normal di lokasi sama berhasil');
ok(stok(p2.id, rakNormal.id) === 5 && stok(p2.id, rakKarantina.id) === 0,
  'p2 balik ke rak normal di level yang benar');

/* ================= 6. TOLAK ================= */
const sebelum = totalStok(p1.id);
GK.tambahStok(p1.id, rakNormal.id, 1, 3);
const masuk3 = GK.returMasuk(p1.id, rakNormal.id, rakKarantina.id, 3, 'retur ditolak');
ok(masuk3.ok, 'returMasuk untuk ditolak berhasil');
const t1 = GK.returTentukan(masuk3.retur.id, 'Tolak', 'tidak layak jual');
ok(t1.ok, 'returTentukan Tolak berhasil');
ok(stok(p1.id, rakKarantina.id) === 0, 'Tolak: karantina kosong');
ok(totalStok(p1.id) === sebelum, 'Tolak: total stok turun 3 (tidak mengembang)');

/* ================= 7. input ngawur ditolak ================= */
ok(!GK.returTentukan(masuk3.retur.id, 'Ngawur', '').ok, 'kondisi ngawur ditolak');
ok(!GK.returCari('tidak-ada'), 'returCari id ngawur -> null');

/* ================= 8. ringkasan ================= */
const R = GK.returRingkas(lA.id);
ok(R.total === 3, 'ringkasan total 3 retur (' + R.total + ')');
ok((R.perKondisi['Menunggu Cek'] || 0) === 0 && R.menunggu === 0,
  'tidak ada yang tertinggal Menunggu Cek');
/* 3 sesi: p1 4 pcs (Cacat → Layak), p2 5 pcs (Layak), p1 3 pcs (Tolak) */
ok(R.jumlah === 12, 'total pcs retur = 4+5+3 = 12 (' + R.jumlah + ')');
ok(R.perKondisi.Layak === 9 && R.perKondisi.Tolak === 3,
  'pembagian per kondisi benar (Layak=' + R.perKondisi.Layak + ', Tolak=' + R.perKondisi.Tolak + ')');
ok(GK.returList(lB.id).length === 0, 'returList lokasi lain kosong');

/* ================= 9. rak karantina kosong bisa dinormalkan ================= */
GK.rakSetPeran(rakKarantina.id, 'gudang');
ok(GK.rakPeran(rakKarantina.id) === 'gudang', 'rak karantina kosong + tak ada retur menunggu -> boleh jadi rak normal');
const naik = GK.rakSetPeran(rakKarantina.id, 'retur');
ok(naik.ok, 'rak kosong bisa ditandai karantina lagi');

/* ================= 10. cekKonsistensi retur ================= */
ok(!GK.cekKonsistensi().some(m => m.jenis === 'retur_rak_hilang'),
  'data retur bersih -> tidak ada retur_rak_hilang');
/* retur MENUNGGU, lalu rak karantinanya diubah paksa jadi rak normal */
GK.returMasuk(p1.id, rakNormal.id, rakLain.id, 2, 'x') /* akan ditolak, rakLain bukan karantina */;
GK.rakSetPeran(rakLain.id, 'retur');
const masuk4 = GK.returMasuk(p1.id, rakNormal.id, rakLain.id, 2, 'menunggu');
ok(masuk4.ok, 'retur menunggu di rak karantina kedua');
GK.db ? null : null;
const dbAkses = GK._db ? GK._db() : null;
ok(masuk4.ok && GK.returCari(masuk4.retur.id).kondisi === 'Menunggu Cek',
  'retur keempat menunggu cek');
/* paksa rak karantina jadi normal walau berisi -> harus DITOLAK */
const paksa = GK.rakSetPeran(rakLain.id, 'gudang');
ok(!paksa.ok, 'rak karantina berisi retur menunggu tidak bisa jadi rak normal');

/* ================= 11. level tujuan dibatasi level_count rak karantina =================
   Retur dari L3 ke rak karantina yang cuma punya 1 level TIDAK boleh menulis
   stok di L3 — kalau iya, stok ada di data tapi tidak pernah tampil di 3D/panel. */
const kar1 = GK.rakTambah(zA.id, 'K1', 'Karantina 1 Level', 1);
GK.rakSetPeran(kar1.id, 'retur');
const rak4 = GK.rakTambah(zA.id, 'N4', 'Rak 4 Level', 4);
GK.tambahStok(p1.id, rak4.id, 3, 7);                 /* p1 ada di L3 rak 4 level */
const m11 = GK.returMasuk(p1.id, rak4.id, kar1.id, 2, 'dari L3', 3);
ok(m11.ok, 'retur dari L3 ke karantina 1-level diterima');

const posKar1 = GK.posisiDiRak(kar1.id).filter(p => p.produk_id === p1.id);
ok(posKar1.length === 1 && Number(posKar1[0].level) === 1,
  'stok karantinanya DITARIK ke L1 (bukan L3) — ' + JSON.stringify(posKar1.map(x => x.level)));
ok(posKar1.length && Number(posKar1[0].qty) === 2, 'jumlah utuh 2 pcs');
ok(m11.retur && Number(m11.retur.level) === 1, 'retur.level ikut LV TUJUAN (1), bukan asal (3)');

/* mutasi karantina harus mencatat level tujuan, supaya riwayat tidak menyesatkan */
const mut = GK.mutasiList().filter(x => x.rak_id === kar1.id &&
  x.tipe === 'Retur' && Number(x.qty) > 0).pop();
ok(mut && Number(mut.level) === 1, 'mutasi "Masuk rak karantina" mencatat level tujuan (1)');

/* karantina 2 level: L4 -> L2, dan L1 tetap L1 */
const kar2 = GK.rakTambah(zA.id, 'K2', 'Karantina 2 Level', 2);
GK.rakSetPeran(kar2.id, 'retur');
const m12 = GK.returMasuk(p2.id, rakNormal.id, kar2.id, 5, 'dari L2', 2);
ok(m12.ok && m12.retur && Number(m12.retur.level) === 2,
  'karantina 2-level: retur dari L2 tetap L2 (tidak dipaksa turun)');
const m13 = GK.returMasuk(p1.id, rak4.id, kar2.id, 1, 'dari L3', 3);
ok(m13.ok && m13.retur && Number(m13.retur.level) === 2,
  'karantina 2-level: retur dari L3 dijepit ke L2');

/* semua level hasil retur harus <= level_count raknya (invarian umum) */
const Violasi = [kar1.id, kar2.id].some(rid => {
  const maks = Number((GK.rakList().find(r => r.id === rid) || {}).level_count) || 1;
  return GK.posisiDiRak(rid).some(p => Number(p.level) < 1 || Number(p.level) > maks);
});
ok(!Violasi, 'tidak ada stok retur di level di luar jangkauan raknya');

console.log(LOG.join('\n'));
if (errs.length) { console.log('\n\u274c GAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\n\u2705 SEMUA UJI LULUS');
console.log(LOG.join('\n'));
if (errs.length) { console.log('\n\u274c GAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\n\u2705 SEMUA UJI LULUS');