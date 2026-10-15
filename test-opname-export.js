/* Uji export hasil scan opname (tombol Export Sesi Ini / Semua Sesi).
   Yang dijaga:
   - tiap baris opname_item simpan `oleh` (siapa scan)
   - eksporHasilScanExcel('semua') hasilkan baris per rak + kolom Petugas
   - mode 'aktif' tanpa sesi terbuka -> tolak halus, tanpa throw
   Jalankan: node test-opname-export.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const LOG = [];
const errs = [];
function ok(c, m) { LOG.push((c ? '  OK  ' : ' FAIL ') + m); if (!c) errs.push(m); return c; }

/* ---------- store asli ---------- */
const store = {};
const sbStore = {
  localStorage: {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  },
  console,
};
sbStore.globalThis = sbStore;
const ctxStore = vm.createContext(sbStore);
vm.runInContext(fs.readFileSync(path.join(__dirname, 'store.js'), 'utf8'), ctxStore, { filename: 'store.js' });
const GK = vm.runInContext('GK', ctxStore);

const lok = GK.lokasiTambah('KWSN', 'KWSN');
const zona = GK.zonaTambah(lok.id, 'B', 'B');
const rak = GK.rakTambah(zona.id, 'B1', 'Rak 1', 4);
const p1 = GK.produkTambah('SKU-1', 'Battery', 'A', 'SP');
GK.posisiTambah(p1.id, rak.id, 1, 10, '');
const opn = GK.opnameMulai(lok.id, 'Semua', '');

const r1 = GK.opnameItemTambahSatu(opn.id, p1.id, rak.id, 10, '', 1, '');
ok(r1.item && r1.item.oleh === 'admin', 'oleh tersimpan saat scan (dapat ' + (r1.item && r1.item.oleh) + ')');
GK.setUser('budi');
const r2 = GK.opnameItemTambahSatu(opn.id, p1.id, rak.id, 10, '', 1, '');
ok(r2.item && r2.item.oleh === 'budi', 'oleh ikut user aktif (dapat ' + (r2.item && r2.item.oleh) + ')');

/* ---------- potong fungsi export dari app.js (kode yang sama persis) ---------- */
const srcApp = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
const mulai = srcApp.indexOf('function eksporHasilScanExcel(');
const akhir = srcApp.indexOf('\nfunction ', mulai + 10);
ok(mulai > 0 && akhir > mulai, 'fungsi eksporHasilScanExcel ditemukan di app.js');

let tangkap = null;
const sbApp = {
  GK,
  XLSX: { unduh: (nama, judul, baris) => { tangkap = { nama, judul, baris }; return 1024; } },
  toast: () => {},
  opnameTerpilih: null,
  console,
};
sbApp.globalThis = sbApp;
vm.createContext(sbApp);
vm.runInContext(srcApp.slice(mulai, akhir), sbApp, { filename: 'eksporHasilScanExcel' });
const ekspor = vm.runInContext('eksporHasilScanExcel', sbApp);

ekspor('semua');
ok(tangkap && /\.xlsx$/.test(tangkap.nama), 'file xlsx dibuat (' + (tangkap && tangkap.nama) + ')');
const teks = JSON.stringify(tangkap.baris);
ok(teks.indexOf('SKU-1') >= 0, 'baris berisi SKU yang di-scan');
ok(teks.indexOf('Petugas') >= 0, 'ada kolom Petugas');
ok(teks.indexOf('budi') >= 0, 'nama penyecan masuk file');
ok(teks.indexOf('Subtotal') >= 0, 'ada subtotal per rak');

tangkap = 'DITOLAK';
ekspor('aktif'); // opnameTerpilih null -> tolak halus
ok(tangkap === 'DITOLAK', 'mode aktif tanpa sesi terbuka ditolak tanpa throw');

console.log(LOG.join('\n'));
if (errs.length) { console.log('\nGAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\nSEMUA UJI LULUS');
