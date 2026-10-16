/* Uji cakupan sesi opname (Semua / zona / rak).
   Yang dijaga:
   - cakupan_id tersimpan saat mulai sesi
   - progres sesi rak hanya hitung rak itu (bukan serak lain)
   - progres sesi zona hanya hitung zona itu
   - progres sesi Semua hitung semua
   Jalankan: node test-opname-cakupan.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const LOG = [];
const errs = [];
function ok(c, m) { LOG.push((c ? '  OK  ' : ' FAIL ') + m); if (!c) errs.push(m); return c; }

const store = {};
const sb = {
  localStorage: {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  },
  console,
};
sb.globalThis = sb;
const ctx = vm.createContext(sb);
vm.runInContext(fs.readFileSync(path.join(__dirname, 'store.js'), 'utf8'), ctx, { filename: 'store.js' });
const GK = vm.runInContext('GK', ctx);

const lok = GK.lokasiTambah('KWSN', 'KWSN');
const zA = GK.zonaTambah(lok.id, 'A', 'A');
const zB = GK.zonaTambah(lok.id, 'B', 'B');
const r1 = GK.rakTambah(zA.id, 'A1', 'Rak A1', 2);
const r2 = GK.rakTambah(zA.id, 'A2', 'Rak A2', 2);
const r3 = GK.rakTambah(zB.id, 'B1', 'Rak B1', 2);
const p1 = GK.produkTambah('SKU-1', 'Battery', 'A', 'SP');
const p2 = GK.produkTambah('SKU-2', 'LCD', 'W', 'SP');
GK.posisiTambah(p1.id, r1.id, 1, 10, '');
GK.posisiTambah(p2.id, r3.id, 1, 5, '');

const oRak = GK.opnameMulai(lok.id, 'Rak test', '', r1.id);
ok(oRak.cakupan_id === r1.id, 'cakupan_id rak tersimpan');
const progRak = GK.opnameProgres(oRak.id, lok.id);
ok(progRak.total.total === 1, 'progres sesi rak = 1 item (dapat ' + progRak.total.total + ')');

const oZona = GK.opnameMulai(lok.id, 'Zona test', '', zA.id);
const progZona = GK.opnameProgres(oZona.id, lok.id);
ok(progZona.total.total === 1, 'progres sesi zona A = 1 item (dapat ' + progZona.total.total + ')');

const oSemua = GK.opnameMulai(lok.id, 'Semua', '', '');
const progSemua = GK.opnameProgres(oSemua.id, lok.id);
ok(progSemua.total.total === 2, 'progres sesi Semua = 2 item (dapat ' + progSemua.total.total + ')');

// tambah 1 produk lagi di level 2 rak yang sama
const p3 = GK.produkTambah('SKU-3', 'Kabel', 'C', 'ACC');
GK.posisiTambah(p3.id, r1.id, 2, 7, '');
const oLv = GK.opnameMulai(lok.id, 'Level 1', '', r1.id, 1);
ok(oLv.cakupan_level === 1, 'cakupan_level tersimpan (=1)');
const progLv = GK.opnameProgres(oLv.id, lok.id);
ok(progLv.total.total === 1, 'progres sesi level 1 = 1 item (dapat ' + progLv.total.total + ')');
const oLv0 = GK.opnameMulai(lok.id, 'Rak semua level', '', r1.id, 0);
ok(GK.opnameProgres(oLv0.id, lok.id).total.total === 2, 'sesi rak level 0 = semua level rak itu');

/* ---------- PENJAGA TULIS (3D/menu/supabase lewat sini semua) ---------- */
const oJaga = GK.opnameMulai(lok.id, 'Rak jaga', '', r1.id, 0);
const tolakRak = GK.opnameItemTambahSatu(oJaga.id, p1.id, r3.id, 5, '', 1, '');
ok(tolakRak && tolakRak.ok === false, 'tulis rak luar cakupan ditolak');
ok(GK.opnameItem(oJaga.id).length === 0, 'tidak ada baris bocor dari rak lain');

const oJagaLv = GK.opnameMulai(lok.id, 'Level jaga', '', r1.id, 1);
const tolakLv = GK.opnameItemTambahSatu(oJagaLv.id, p1.id, r1.id, 10, '', 2, '');
ok(tolakLv && tolakLv.ok === false, 'tulis level lain ditolak');
const autoLv = GK.opnameItemTambahSatu(oJagaLv.id, p1.id, r1.id, 10, '', null, '');
ok(autoLv.item && Number(autoLv.item.level) === 1, 'otomatis dipaksa ke level sesi (=1)');

const oJagaZona = GK.opnameMulai(lok.id, 'Zona jaga', '', zB.id);
const tolakZona = GK.opnameItemSet(oJagaZona.id, p1.id, r1.id, 10, 5, '', 1, '');
ok(tolakZona && tolakZona.ok === false, 'tulis zona lain ditolak');

const idAsing = GK.opnameItemTambahSatu(oSemua.id, p2.id, r3.id, 5, '', 1, '').item.id;
const hHapus = GK.opnameItemHapus([idAsing, 'tidak-ada']);
ok(hHapus.dihapus === 1 && hHapus.ditolak === 1, 'hapus campur: 1 jalan, 1 ditolak');
const itBebas = GK.opnameItemTambah(oSemua.id, p1.id, r3.id, 5, 5, '', 1, '');
ok(itBebas && itBebas.id, 'sesi Semua tetap bebas tulis');
GK.opnameItemHapus([itBebas.id]);
ok(!GK.opnameItem(oSemua.id).some(x => x.id === itBebas.id), 'hapus sesi Semua jalan normal');

console.log(LOG.join('\n'));
if (errs.length) { console.log('\nGAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\nSEMUA UJI LULUS');
