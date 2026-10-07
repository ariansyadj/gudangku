/* Uji inti opname yang dipakai MENU dan 3D (app.js).
   Fungsi yang diuji dipotong langsung dari app.js (bukan salinan).

   Yang dijaga:
   · opnameTambah() memilih level yang BELUM PENUH dulu (scan otomatis benar)
   · opnameTambah() dengan level eksplisit memakai level itu (tombol +1 3D)
   · opnameSet() menyimpan jumlah fisik per (level, kotak)
   · gantiModeOpname() WAJIB benar kalau dipanggil sebagai addEventListener
     (argumennya Event → selalu truthy; dulu ini bikin render tidak jalan)
   Jalankan: node test-opname.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const LOG = [];
const errs = [];
function ok(c, m) { LOG.push((c ? '  OK  ' : ' FAIL ') + m); if (!c) errs.push(m); return c; }

const src = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
function potong(nama) {
  const i = src.indexOf('function ' + nama + '(');
  if (i < 0) return '';
  const j = src.indexOf('\nfunction ', i + 10);
  return src.slice(i, j < 0 ? src.length : j);
}

/* ---------- store palsu ---------- */
let OPT = [];           /* posisi di rak uji */
let ITEM = [];          /* rekaman opname */
let seq = 0;
const POSI = (produk_id, rak_id, level, slot, qty) =>
  ({ id: 'po' + (++seq), produk_id, rak_id, level, slot: slot || '', qty });

function setPosisi(list) { OPT = list; ITEM = []; }

const GK = {
  posisiDiRak: () => OPT.filter(p => Number(p.qty) > 0),
  opnameItem: () => ITEM,
  opnameItemTambahSatu(ses, pid, rak, sistem, alasan, lv, sl) {
    let it = ITEM.find(x => x.produk_id === pid && x.rak_id === rak &&
      Number(x.level) === Number(lv) && (x.slot || '') === (sl || ''));
    const baru = !it;
    if (!it) { it = { produk_id: pid, rak_id: rak, level: Number(lv) || 0, slot: sl || '', qty_fisik: 0, qty_sistem: 0 }; ITEM.push(it); }
    it.qty_fisik += 1; it.qty_sistem = Number(sistem);
    return { item: it, baru };
  },
  opnameItemSet(ses, pid, rak, sistem, fisik, alasan, lv, sl) {
    let it = ITEM.find(x => x.produk_id === pid && x.rak_id === rak &&
      Number(x.level) === Number(lv) && (x.slot || '') === (sl || ''));
    const baru = !it;
    if (!it) { it = { produk_id: pid, rak_id: rak, level: Number(lv) || 0, slot: sl || '', qty_fisik: 0 }; ITEM.push(it); }
    it.qty_sistem = Number(sistem); it.qty_fisik = Number(fisik);
    it.selisih = it.qty_fisik - it.qty_sistem;
    return { item: it, baru };
  }
};

let renderPanggil = 0;
const $ = (id) => ({ value: '', style: {}, textContent: '', focus() {}, innerHTML: '', innerText: '' });
const sandbox = {
  GK, $,
  opnameTerpilih: 'SES1',
  toast() {}, esc: (s) => String(s), $$: () => [],
  document: { querySelectorAll: () => [], querySelector: () => null },
  renderHitung: () => { renderPanggil++; },
  segarkanKepalaLevel() {}, segarkan3D() {}, tampilkanRingkasOpname() {},
  console
};
sandbox.window = sandbox;
vm.createContext(sandbox);
['opnamePosisi', 'opnameCari', 'opnamePilihPosisi', 'opnameTambah', 'opnameSet',
  'gantiModeOpname', 'modeOpname'].forEach(n => {
    const s = potong(n);
    ok(s.length > 0, 'fungsi ' + n + ' ada di app.js');
    if (s) vm.runInContext(s, sandbox, { filename: n + '.js' });
  });

/* ---------- 1. scan otomatis: isi L1 dulu baru L2 ---------- */
setPosisi([POSI('p1', 'r1', 1, '', 7), POSI('p1', 'r1', 2, '', 12)]);
for (let i = 0; i < 10; i++) sandbox.opnameTambah('r1', 'p1');
ok(ITEM.length === 2, '10x scan -> 2 rekaman (L1 & L2): ' + ITEM.length);
const l1 = ITEM.find(x => Number(x.level) === 1);
const l2 = ITEM.find(x => Number(x.level) === 2);
ok(l1.qty_fisik === 7, 'L1 terisi penuh (7), dapat ' + l1.qty_fisik);
ok(l2.qty_fisik === 3, 'sisa 3 masuk L2, dapat ' + l2.qty_fisik);
ok(l1.qty_sistem === 7 && l2.qty_sistem === 12, 'qty_sistem ikut benar');

/* ---------- 2. tombol +1 di 3D: level eksplisit dihormati ---------- */
setPosisi([POSI('p1', 'r1', 1, '', 7), POSI('p1', 'r1', 2, '', 12)]);
sandbox.opnameTambah('r1', 'p1', 2, '');
ok(ITEM.length === 1 && Number(ITEM[0].level) === 2, 'level eksplisit (L2) dipakai, bukan otomatis');

/* ---------- 3. kotak (slot) jadi pemisah ---------- */
setPosisi([POSI('p1', 'r1', 1, 'A', 5), POSI('p1', 'r1', 1, 'B', 6)]);
sandbox.opnameTambah('r1', 'p1', 1, 'A');
sandbox.opnameTambah('r1', 'p1', 1, 'B');
ok(ITEM.length === 2, 'dua kotak = dua rekaman: ' + ITEM.length);
ok(ITEM.filter(x => x.slot === 'A').length === 1 && ITEM.filter(x => x.slot === 'B').length === 1,
  'kotak A & B terpisah');

/* ---------- 4. opnameSet (manual) ---------- */
setPosisi([POSI('p1', 'r1', 2, '', 12)]);
const r = sandbox.opnameSet('r1', 'p1', 2, '', 10);
ok(r.sistem === 12, 'opnameSet ambil qty_sistem dari posisi: ' + r.sistem);
ok(r.item.qty_fisik === 10 && r.item.selisih === -2, 'fisik 10 vs sistem 12 -> selisih -2');

/* ---------- 5. sesi eksplisit (dipakai 3D) ---------- */
setPosisi([POSI('p1', 'r1', 1, '', 5)]);
sandbox.opnameTerpilih = null;
const r2 = sandbox.opnameTambah('r1', 'p1', null, '', 'SES-LAIN');
ok(r2 !== null && ITEM.length === 1, 'sesi eksplisit dipakai walau opnameTerpilih null');
sandbox.opnameTerpilih = null;
ok(sandbox.opnameTambah('r1', 'p1') === null, 'tanpa sesi -> null (tidak crash)');

/* ---------- 6. LEVEL SPESIFIK (pilihan user) ---------- */
sandbox.opnameTerpilih = 'SES1';
setPosisi([POSI('p1', 'r1', 1, '', 7), POSI('p1', 'r1', 2, '', 12)]);
sandbox.opnameTambah('r1', 'p1', 2, '');
ok(ITEM.length === 1 && Number(ITEM[0].level) === 2, 'level dipilih dipatuhi (L2), bukan auto-pick L1');
setPosisi([POSI('p1', 'r1', 1, 'A', 5)]);
sandbox.opnameTambah('r1', 'p1', 1, '');
ok(ITEM.length === 1 && ITEM[0].slot === 'A',
  'barang di kotak pada level terpilih tetap terhitung (slot ' + ITEM[0].slot + ')');
setPosisi([POSI('p1', 'r1', 1, '', 7)]);
const tolak = sandbox.opnameTambah('r1', 'p1', 3, '');
ok(tolak && tolak.tidakAdaDiLevel === true, 'barang tidak ada di level pilihan -> ditolak');
ok(ITEM.length === 0, 'barang ditolak TIDAK membuat rekaman apa pun (' + ITEM.length + ')');
setPosisi([POSI('p1', 'r1', 1, '', 7), POSI('p1', 'r1', 2, '', 12)]);
ok(sandbox.opnamePilihPosisi('r1', 'p1', 'SES1', 2).level === 2, 'opnamePilihPosisi hormati level=2');
ok(sandbox.opnamePilihPosisi('r1', 'p1', 'SES1', '').level === 1, 'tanpa level -> tetap auto (terendah)');

/* ---------- 7. REGRESSION: gantiModeOpname sebagai Event listener ---------- */
sandbox.opnameTerpilih = 'SES1';
setPosisi([POSI('p1', 'r1', 1, '', 3)]);
sandbox.document.querySelector = () => ({ value: 'manual' });   /* modeOpname() -> manual */
renderPanggil = 0;
/* dipanggil LANGSUNG (tanpa argumen) = jalur addEventListener */
sandbox.gantiModeOpname();
ok(renderPanggil === 1, 'gantiModeOpname() tanpa argumen tetap render (1x), dapat ' + renderPanggil);
renderPanggil = 0;
/* dipanggil dengan Event object, seperti addEventListener */
sandbox.gantiModeOpname({ type: 'change', target: {} });
ok(renderPanggil === 1, 'gantiModeOpname(Event) tetap render - BUKAN tertiwa jadi skip');
renderPanggil = 0;
/* lewati render HANYA kalau literal true */
sandbox.gantiModeOpname(true);
ok(renderPanggil === 0, 'gantiModeOpname(true) memang melewati render');

console.log(LOG.join('\n'));
if (errs.length) { console.log('\nGAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\nSEMUA UJI LULUS');