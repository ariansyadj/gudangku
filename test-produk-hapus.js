/* Uji GK.produkHapusSemua() (tombol Hapus Semua Produk).
   Yang dijaga:
   - semua produk hilang, posisi ikut bersih
   - riwayat mutasi tetap (arsip, bukan ikut hapus)
   - backup otomatis dibuat dulu
   - kosong -> ok:false, tidak error
   Jalankan: node test-produk-hapus.js */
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
sb.window = { GK };

const lok = GK.lokasiTambah('KWSN', 'KWSN');
const zona = GK.zonaTambah(lok.id, 'B', 'B');
const rak = GK.rakTambah(zona.id, 'B1', 'Rak 1', 4);
const p1 = GK.produkTambah('SKU-1', 'Battery', 'V', 'SP');
const p2 = GK.produkTambah('SKU-2', 'LCD', 'W', 'SP');
GK.posisiTambah(p1.id, rak.id, 1, 10, '');
GK.mutasiTambah(p1.id, rak.id, 'Masuk', 10, 'uji', 'stok awal');

const r = GK.produkHapusSemua();
ok(r.ok === true && r.dihapus === 2, 'hapus 2 produk (dapat ' + r.dihapus + ')');
ok(r.posisi === 1, '1 posisi ikut bersih (dapat ' + r.posisi + ')');
ok(GK.produkList().length === 0, 'daftar produk kosong');
ok(GK.posisiDiRak(rak.id).length === 0, 'rak kosong');
ok(GK.mutasiList().length === 1, 'riwayat mutasi tetap 1 (arsip)');
ok(Object.keys(store).some((k) => k.indexOf('gudangku_backup_') === 0), 'backup otomatis tersimpan');

const r2 = GK.produkHapusSemua();
ok(r2.ok === false, 'kosong -> ok:false tanpa error');

console.log(LOG.join('\n'));
if (errs.length) { console.error('GAGAL: ' + errs.join(' | ')); process.exit(1); }
console.log('SEMUA UJI LULUS');
