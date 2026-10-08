/* Uji pindahRak() dengan parameter level asal & level tujuan.
   Ini mutasi yang mengubah stok, jadi diuji di node dengan localStorage
   palsu - BUKAN di browser user.
   Jalankan: node test-pindahrak.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const LOG = [];
const errs = [];
function ok(c, m) { LOG.push((c ? '  OK  ' : ' FAIL ') + m); if (!c) errs.push(m); return c; }

/* localStorage palsu */
function LOCAL() {
  const v = {};
  return {
    getItem: k => (k in v ? v[k] : null),
    setItem: (k, val) => { v[k] = String(val); },
    removeItem: k => { delete v[k]; }
  };
}

function build() {
  const src = fs.readFileSync(path.join(__dirname, 'store.js'), 'utf8');
  const sandbox = {
    localStorage: LOCAL(),
    console, setTimeout, clearTimeout,
    document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} },
    navigator: { userAgent: 'node' },
    location: { href: 'file://' },
    FileReader: function () { this.readAsText = () => {}; },
    TextDecoder: global.TextDecoder
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  /* store.js diakhiri `const GK = ...` -> itu lexical binding, bukan
     properti sandbox. Harus diekspor eksplisit, kalau tidak GK undefined. */
  vm.runInContext(src + '\n;globalThis.__GK = GK;', sandbox, { filename: 'store.js' });
  return sandbox.__GK;
}

function setup() {
  const GK = build();
  const l = GK.lokasiTambah('Mega Mas', 'KWSN');
  const z = GK.zonaTambah('Sparespart', 'S', l.id);
  const r1 = GK.rakTambah(z.id, 'A1', 'Rak A1', 5);
  const r2 = GK.rakTambah(z.id, 'B1', 'Rak B1', 3);   /* hanya 3 level */
  const p = GK.produkTambah('INX-1', 'Battery', 'PP', 'SPAREPART');
  GK.tambahStok(p.id, r1.id, 1, 7, '');
  GK.tambahStok(p.id, r1.id, 3, 12, '');
  return { GK, r1: r1.id, r2: r2.id, pid: p.id };
}

const pos = (GK, rak, pid) => GK.posisiDiRak(rak).filter(p => p.produk_id === pid)
  .map(p => 'L' + p.level + '=' + p.qty).sort();
/* bandingkan sebagai string — array dari vm realm tidak selalu
   bisa di-compare dengan JSON.stringify dari realm lain */
const eq = (a, b) => [].concat(a).map(String).join('|') === [].concat(b).map(String).join('|');

/* 1: tanpa parameter -> perilaku lama (level terendah) */
{
  const { GK, r1, r2, pid } = setup();
  const r = GK.pindahRak(pid, r1, r2, 2, 'uji');
  ok(r.ok === true, 'pindah tanpa parameter tetap jalan (perilaku lama)');
  ok(eq(pos(GK, r1, pid), 'L1=5|L3=12'), 'ambil dari level terendah: ' + pos(GK, r1, pid));
  ok(eq(pos(GK, r2, pid), 'L1=2'), 'tujuan ikut level asal: ' + pos(GK, r2, pid));
}

/* 2: level asal eksplisit */
{
  const { GK, r1, r2, pid } = setup();
  const r = GK.pindahRak(pid, r1, r2, 3, 'uji', 3);
  ok(r.ok === true, 'level asal eksplisit diterima');
  ok(eq(pos(GK, r1, pid), 'L1=7|L3=9'), 'L1 tidak tersentuh: ' + pos(GK, r1, pid));
  ok(eq(pos(GK, r2, pid), 'L3=3'), 'tujuan ikut L3: ' + pos(GK, r2, pid));
}

/* 3: level tujuan eksplisit */
{
  const { GK, r1, r2, pid } = setup();
  const r = GK.pindahRak(pid, r1, r2, 5, 'uji', 1, 2);
  ok(r.ok === true, 'level tujuan eksplisit diterima');
  ok(eq(pos(GK, r1, pid), 'L1=2|L3=12'), 'L1 berkurang 5: ' + pos(GK, r1, pid));
  ok(eq(pos(GK, r2, pid), 'L2=5'), 'barang ditaruh di L2 tujuan: ' + pos(GK, r2, pid));
}

/* 4: level tujuan di luar jangkauan rak -> DITOLAK, stok utuh */
{
  const { GK, r1, r2, pid } = setup();
  const sblA = pos(GK, r1, pid), sblB = pos(GK, r2, pid);
  const r = GK.pindahRak(pid, r1, r2, 1, 'uji', 1, 9);
  ok(r.ok === false, 'level tujuan di luar jangkauan rak ditolak');
  ok(/level 1-3/.test(r.pesan || ''), 'pesan menyebut jangkauan rak tujuan: "' + r.pesan + '"');
  ok(eq(pos(GK, r1, pid), sblA), 'RAK ASAL TIDAK BERKURANG setelah ditolak (' + pos(GK, r1, pid) + ')');
  ok(eq(pos(GK, r2, pid), sblB), 'rak tujuan tidak tersentuh');
  ok(GK.cekKonsistensi().length === 0, 'cekKonsistensi tetap bersih: ' + GK.cekKonsistensi().length);
}

/* 5: level asal tanpa barang -> ditolak, bukan diam-diam ambil L1 */
{
  const { GK, r1, r2, pid } = setup();
  const r = GK.pindahRak(pid, r1, r2, 1, 'uji', 2);
  ok(r.ok === false, 'level asal tanpa barang ditolak');
  ok(eq(pos(GK, r1, pid), 'L1=7|L3=12'), 'stok rak asal utuh: ' + pos(GK, r1, pid));
}

/* 6: melebihi stok di level asal */
{
  const { GK, r1, r2, pid } = setup();
  const r = GK.pindahRak(pid, r1, r2, 99, 'uji', 1);
  ok(r.ok === false, 'qty melebihi stok L1 ditolak');
  ok(eq(pos(GK, r1, pid), 'L1=7|L3=12'), 'stok utuh: ' + pos(GK, r1, pid));
}

console.log(LOG.join('\n'));
if (errs.length) { console.log('\nGAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\nSEMUA UJI LULUS');