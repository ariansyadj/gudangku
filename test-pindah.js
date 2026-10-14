/* Uji renderIsiRakPindah() (menu Pindah Rak).
   REGRESSION: satu produk yang ada di >1 level (atau >1 kotak) sebelumnya
   dirender jadi BANYAK baris, tapi pdKeranjang di-key produk_id → semua baris
   berbagi 1 nilai. Akibatnya centang satu baris → semua baris tercentang dan
   jumlahnya ngaco. Sekarang harus SATU baris per produk, qty = total.
   Jalankan: node test-pindah.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const LOG = [];
const errs = [];
function ok(c, m) { LOG.push((c ? '  OK  ' : ' FAIL ') + m); if (!c) errs.push(m); return c; }

/* ---------- potong fungsi dari app.js (uji kode yang sama persis) ---------- */
const src = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
const mulai = src.indexOf('function renderIsiRakPindah(');
const akhir = src.indexOf('\nfunction ', mulai + 10);
ok(mulai > 0 && akhir > mulai, 'fungsi renderIsiRakPindah ditemukan di app.js');
const fnSrc = src.slice(mulai, akhir);

/* ---------- fixture ---------- */
const PRODUK = [
  { id: 'p1', sku: 'INX-1', nama: 'Lcd iPhone 11', varian: 'BPE' },
  { id: 'p2', sku: 'INX-2', nama: 'Battery', varian: '' },
  { id: 'p3', sku: 'INX-3', nama: 'Kabel', varian: '' }
];
const POSISI = [
  { produk_id: 'p1', level: 1, slot: '', qty: 3 },      /* produk sama, 2 level */
  { produk_id: 'p1', level: 3, slot: '', qty: 4 },
  { produk_id: 'p2', level: 2, slot: 'A', qty: 5 },     /* produk sama, 2 kotak */
  { produk_id: 'p2', level: 2, slot: 'B', qty: 6 },
  { produk_id: 'p3', level: 1, slot: '', qty: 2 }
];
const el = { innerHTML: '' };
const sandbox = {
  GK: {
    posisiDiRak: () => POSISI,
    produkList: () => PRODUK,
    rakLengkap: () => ({ label: 'A-1' })
  },
  pdKeranjang: {},
  esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'),
  toast: () => {},
  querySelectorAll: () => [],
  $: (sel) => (sel === '#pdRakAsal' ? { value: 'rak1' } : el),
  $$: () => [],
  console
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fnSrc, sandbox, { filename: 'renderIsiRakPindah.js' });
sandbox.renderIsiRakPindah();

const html = el.innerHTML;
const baris = html.match(/class="pindah-row/g) || [];
ok(baris.length === 3, '3 produk → tepat 3 baris (bukan 5 baris posisi): ' + baris.length);
ok((html.match(/class="pd-cek"/g) || []).length === 3, '3 checkbox (tidak ada duplikat produk)');
ok(html.indexOf('tersedia: <b>7</b>') >= 0, 'p1 (L1 3 + L3 4) dijumlah jadi 7 pcs');
ok(html.indexOf('tersedia: <b>11</b>') >= 0, 'p2 (kotak A 5 + B 6) dijumlah jadi 11 pcs');
ok(html.indexOf('data-max="7"') >= 0, 'data-max p1 ikut total (bukan per level)');
ok(html.indexOf('max="11"') >= 0, 'atribut max input qty ikut total');
ok(/L1, L3/.test(html), 'p1 menyebut L1, L3 (level lain tidak dirahasiakan)');

/* ---------- interaksi: centang + isi qty ---------- */
sandbox.pdKeranjang['p1'] = 7;                 /* seperti dicentang tanpa diubah */
sandbox.renderIsiRakPindah();
const html2 = el.innerHTML;
ok(html2.indexOf('value="7"') >= 0, 'baris tercentang menampilkan qty dari keranjang');
ok(html2.indexOf('pindah-row terpilih') >= 0, 'baris p1 ditandai terpilih');
ok((html2.match(/checked/g) || []).length === 1, 'hanya 1 checkbox tercentang');

sandbox.pdKeranjang['p1'] = 2;                 /* qty diubah user */
sandbox.renderIsiRakPindah();
const barisP1 = el.innerHTML.split('data-prod="p1"')[1] || '';
ok(/value="2"/.test(barisP1), 'qty 2 masuk ke baris p1');
ok(!/value="2"/.test(el.innerHTML.split('data-prod="p2"')[1] || ''), 'baris p2 tidak ikut berubah');

console.log(LOG.join('\n'));
if (errs.length) { console.log('\n❌ GAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\n✅ SEMUA UJI LULUS');