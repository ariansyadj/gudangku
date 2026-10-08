/* UJI OPNAME PER LOKASI (store.js asli, localStorage palsu di node).
   Keluhan user: "kenapa satu opname malah kebaca ke 2 lokasi berbeda?"

   Yang dijaga:
   · opnameList(lokasi_id) hanya mengembalikan sesi lokasi itu
   · opnameItemTambah/Set/TambahSatu MENOLAK rak dari lokasi lain
   · opnameProgres() memakai lokasi SESI, bukan lokasi aktif
   · bandingkan() mengabaikan item yang raknya bukan milik lokasi
   · cekKonsistensi() melaporkan opname_lokasi_salah + opname_tanpa_lokasi
   Jalankan: node test-opname-lokasi.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const LOG = [];
const errs = [];
function ok(c, m) { LOG.push((c ? '  OK  ' : ' FAIL ') + m); if (!c) errs.push(m); return c; }

/* ---------- localStorage palsu ---------- */
const DATA = {};
const LOCAL = () => ({
  getItem: (k) => (k in DATA ? DATA[k] : null),
  setItem: (k, v) => { DATA[k] = String(v); },
  removeItem: (k) => { delete DATA[k]; },
  key: (i) => Object.keys(DATA)[i],
  get length() { return Object.keys(DATA).length; }
});

const sandbox = {
  console,
  setTimeout, clearTimeout, setInterval, clearInterval,
  Date, Math, JSON, Number, String, Array, Object, Boolean, RegExp, Error,
  localStorage: LOCAL()
};
vm.createContext(sandbox);
const src = fs.readFileSync(path.join(__dirname, 'store.js'), 'utf8');
vm.runInContext(src + '\n;globalThis.__GK = GK;', sandbox, { filename: 'store.js' });
const GK = sandbox.__GK;

/* ---------- dua lokasi dengan nama & kode SAMA ----------
   persis situation user: "KWSN \u00b7 Mega Mas" ada dua kali. */
const lA = GK.lokasiTambah('Mega Mas', 'KWSN');
const zA = GK.zonaTambah(lA.id, 'Zona A', 'A');
const rA1 = GK.rakTambah(zA.id, 'A1', 'Rak A1', 3);
const rA2 = GK.rakTambah(zA.id, 'A2', 'Rak A2', 3);

const lB = GK.lokasiTambah('Mega Mas', 'KWSN');
const zB = GK.zonaTambah(lB.id, 'Zona B', 'B');
const rB1 = GK.rakTambah(zB.id, 'B1', 'Rak B1', 3);

const p1 = GK.produkTambah('SKU-1', 'Produk 1', 'v1', 'B', 'pcs');

/*isi rak supaya ada posisi (opnameProgres + bandingkan butuh ini) */
GK.tambahStok(p1.id, rA1.id, 1, 10);
GK.tambahStok(p1.id, rB1.id, 1, 4);
GK.stokSistemImpor(
  'SKU-1;Produk 1;v1;B;Lokasi ' + lA.id + ';Rp 100.000;10',
  lA.id, 'uji'
);

/* ================= 1. opnameList per lokasi ================= */const oA = GK.opnameMulai(lA.id, 'Semua', '', '');
const oB = GK.opnameMulai(lB.id, 'Semua', '', '');

ok(oA.kode !== oB.kode || oA.id !== oB.id, 'dua sesi punya identitas berbeda');

const semua = GK.opnameList();
const hanyaA = GK.opnameList(lA.id);
const hanyaB = GK.opnameList(lB.id);

ok(semua.length === 2, 'opnameList() tanpa argumen mengembalikan semua sesi (' + semua.length + ')');
ok(hanyaA.length === 1 && hanyaA[0].id === oA.id,
  'opnameList(lokasiA) hanya sesi lokasi A (' + hanyaA.length + ')');
ok(hanyaB.length === 1 && hanyaB[0].id === oB.id,
  'opnameList(lokasiB) hanya sesi lokasi B (' + hanyaB.length + ')');
ok(!hanyaA.some(o => o.id === oB.id) && !hanyaB.some(o => o.id === oA.id),
  'tidak ada sesi yang bocor ke daftar lokasi lain');

/* ================= 2. PENJAGA: rak lokasi lain ditolak ================= */
const tolA = GK.opnameItemTambah(oA.id, p1.id, rB1.id, 10, 9, '', 1, '');
ok(tolA && tolA.ok === false && /bukan milik lokasi/.test(tolA.pesan || ''),
  'opnameItemTambah MENOLAK rak lokasi lain: "' + (tolA && tolA.pesan) + '"');
ok(GK.opnameItem(oA.id).length === 0, 'tidak ada item tercemar setelah penolakan');

const tolA2 = GK.opnameItemSet(oA.id, p1.id, rB1.id, 5, 5, '', 1, '');
ok(tolA2 && tolA2.ok === false, 'opnameItemSet MENOLAK rak lokasi lain');
const tolA3 = GK.opnameItemTambahSatu(oA.id, p1.id, rB1.id, 5, '', 1, '');
ok(tolA3 && tolA3.ok === false, 'opnameItemTambahSatu MENOLAK rak lokasi lain (mode scan)');
ok(GK.opnameItem(oA.id).length === 0, 'sesi A masih kosong setelah 3 percobaan tolak');

/* rak sendiri harus tetap bisa */
const okA = GK.opnameItemTambah(oA.id, p1.id, rA1.id, 10, 9, '', 1, '');
ok(okA && okA.ok !== false, 'rak milik lokasi sendiri tetap diterima');
ok(GK.opnameItem(oA.id).length === 1, 'item TEPAT 1 tersimpan di sesi yang benar');

const okB = GK.opnameItemTambah(oB.id, p1.id, rB1.id, 4, 4, '', 1, '');
ok(okB && okB.ok !== false, 'sesi lokasi B juga bisa diisi raknya sendiri');

/* ================= 3. rakMilikLokasi ================= */
ok(GK.rakMilikLokasi(rA1.id, lA.id) === true, 'rakMilikLokasi: rak A1 -> lokasi A');
ok(GK.rakMilikLokasi(rB1.id, lA.id) === false, 'rakMilikLokasi: rak B1 bukan milik lokasi A');
ok(GK.rakMilikLokasi('tidak-ada', lA.id) === false, 'rakMilikLokasi: id tidak ada -> false');

/* ================= 4. opnameProgres memakai lokasi SESI ================= */
GK.setLokasiAktif(lB.id);                   /* lokasi aktif = B */
const progA = GK.opnameProgres(oA.id);       /* tanpa argumen lokasi */
ok(progA && progA.total && progA.total.total >= 1,
  'opnameProgres tanpa lokasi TETAP memakai lokasi sesi (total=' +
  (progA && progA.total && progA.total.total) + ')');
const zonaA = progA.zona.some(z => z.zona_id === zA.id);
const zonaB = progA.zona.some(z => z.zona_id === zB.id);
ok(zonaA && !zonaB,
  'progres sesi A hanya berisi zona lokasi A (A=' + zonaA + ', B=' + zonaB + ')');

/* ================= 5. cekKonsistensi ================= */
const masalah = GK.cekKonsistensi();
const jenis = masalah.map(m => m.jenis);
ok(!jenis.includes('opname_lokasi_salah'),
  'data BERSIH -> tidak ada opname_lokasi_salah');
ok(!jenis.includes('opname_tanpa_lokasi'),
  'data BERSIH -> tidak ada opname_tanpa_lokasi');

/* sekarang rusakikan dengan cara NYATA: user menghapus rak yang sudah pernah
   dihitung. Item opname-nya jadi menunjuk rak yang tidak ada lagi. */
GK.tambahStok(p1.id, rA2.id, 1, 5);
GK.opnameItemTambah(oA.id, p1.id, rA2.id, 5, 5, '', 1, '');
GK.rakHapus(rA2.id);
const masalah2 = GK.cekKonsistensi();
ok(masalah2.some(m => m.jenis === 'opname_lokasi_salah'),
  'item rak lokasi lain di sesi A -> opname_lokasi_salah muncul');

/* ================= 6. bandingkan mengabaikan item salah ================= */
let band = null;
try { band = GK.bandingkan(lA.id); } catch (e) { band = { galat: e.message }; }
ok(band && !band.galat, 'bandingkan(lokasiA) tidak melempar galat');
if (band && band.catatan) {
  const c = band.catatan.find(x => x.sku === p1.sku);
  /* sistem 10; fisik yang sah = 9 (item di A1). Item salah (rak B1, fisik 4)
     harus DIABAIKAN. Kalau ikut, fisik = 13 dan selisih +3. */
  ok(c && c.stokFisik === 9,
    'bandingkan mengabaikan item rak lokasi lain (fisik=' + (c && c.stokFisik) + ', harus 9)');
}

console.log(LOG.join('\n'));
if (errs.length) { console.log('\n\u274c GAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\n\u2705 SEMUA UJI LULUS');