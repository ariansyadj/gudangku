/* Uji RUNTIME kode denah 2D.
   Uji sebelumnya (test-tata.js) hanya memeriksa POLA TEKS di sumber, jadi
   ReferenceError di dalam denahGambar() lolos semua hijau — padahal denah
   tidak bisa dibuka sama sekali. Test ini benar-benar MENJALANKAN denahMuat()
   + denahGambar() dengan kanvas palsu, jadi galat runtime langsung tertangkap.

   Jalankan: node test-denah.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const LOG = [];
const errs = [];
/* Langsung print, bukan accumulate di akhir. Kalau kodenya melempar galat,
   proses berhenti di tengah jalan — kalau ringkasannya baru dicetak di akhir,
   hasilnya layar kosong dan bug-nya tidak terlihat sama sekali. */
function ok(c, m) {
  const t = (c ? '  OK  ' : ' FAIL ') + m;
  LOG.push(t); if (!c) errs.push(m);
  console.log(t);
  return c;
}
function section(t) { LOG.push('\n== ' + t + ' =='); console.log('\n== ' + t + ' =='); }

/* ---------- store asli ---------- */
const SB = {
  localStorage: { getItem: () => null, setItem() { }, removeItem() { } },
  console, setTimeout, clearTimeout,
  document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() { } },
  navigator: { userAgent: 'node' }, location: { href: 'file://' },
  FileReader: function () { this.readAsText = () => { } }, TextDecoder: global.TextDecoder
};
SB.window = SB; SB.globalThis = SB;
vm.createContext(SB);
vm.runInContext(fs.readFileSync(path.join(__dirname, 'store.js'), 'utf8') + '\n;globalThis.__GK = GK;', SB);
const GK = SB.__GK;

/* ---------- data uji: 6 rak, 2 diatar sip manual ---------- */
const lok = GK.lokasiTambah('Mega Mas', 'KWSN');
const z = GK.zonaTambah(lok.id, 'Battery', 'B');
['B1', 'B2', 'B3', 'B4', 'B5', 'B6'].forEach(k => GK.rakTambah(z.id, k, 'Rak ' + k, 3));
const semua0 = GK.rakTataSemua(lok.id);
GK.rakTataSimpan(semua0[4].id, { x: 9, z: 9, rot: 0 });
GK.rakTataSimpan(semua0[5].id, { x: 9, z: 12, rot: 1 });

/* ---------- kanvas & DOM palsu ---------- */
const panggil = [];
function ctxPalsu() {
  return new Proxy({}, {
    get(t, k) {
      if (k === 'canvas') return {};
      if (typeof k === 'symbol') return undefined;
      return function () { panggil.push(k); };
    },
    set() { return true; }
  });
}
const elDenah = {
  clientWidth: 340, clientHeight: 340, width: 0, height: 0,
  getContext: ctxPalsu,
  addEventListener() { }, setPointerCapture() { }, releasePointerCapture() { },
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 340, height: 340 })
};
const elInfo = { textContent: '', style: {} };
const elKabar = { textContent: '', style: {} };
const PETA = {
  denahCv: elDenah, denahInfo: elInfo, denahKabar: elKabar,
  dnAuto: { onclick: null }, dnRot: { onclick: null }, dnReset1: { onclick: null },
  dnResetAll: { onclick: null }, dnIn: { onclick: null }, dnOut: { onclick: null }, dnSimpan: { onclick: null }
};
const $ = s => PETA[s.replace('#', '')] || null;
const esc = s => String(s == null ? '' : s);

/* ---------- potong kode denah apa adanya dari app.js ---------- */
const src = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
const a = src.indexOf('const DN = {');
const b = src.indexOf('function denahPasang(');
if (a < 0 || b < 0) throw new Error('blok denah tidak ketemu di app.js \u2014 nama/urutannya berubah');
const kodeDenah = src.slice(a, b);

const sandbox = {
  GK, $, esc, console, setTimeout, clearTimeout,
  document: { querySelector: $ },
  window: { devicePixelRatio: 2 },
  toast() { }, Scene3D: null, konfirmasi() { }
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
let muatGagal = null;
try {
  vm.runInContext(kodeDenah +
    '\n;globalThis.DENAH = { denahMuat, denahGambar, denahKabar, denahHitungTata, denahHitungTransform, denahCekBentrok, denahSimpanRak, DN };',
    sandbox);
} catch (e) { muatGagal = e.message; }
if (muatGagal) {
  console.log(' FAIL kode denah gagal dimuat: ' + muatGagal);
  process.exit(1);
}
const D = sandbox.DENAH;

/* ============================================================ */
section('menjalankan denahMuat + denahGambar (tidak boleh melempar galat)');
let galat = null;
try {
  D.denahMuat(lok.id);
  D.denahGambar();
  D.denahKabar();
} catch (e) { galat = e.message; }
ok(!galat, 'denahMuat \u2192 denahGambar \u2192 denahKabar jalan tanpa galat' + (galat ? ': ' + galat : ''));
ok(panggil.length > 20, 'kanvas benar-benar digambar (' + panggil.length + ' panggilan)');
ok(panggil.includes('fillRect'), 'kotak rak digambar (fillRect)');
ok(panggil.includes('fillText'), 'kode rak ditulis (fillText)');
ok(panggil.includes('stroke'), 'garis grid digambar (stroke)');

section('posisi rak = mesin di store (bukan rumus sendiri)');
const expect = GK.rakTataHitung(D.DN.rak.map(r => ({ id: r.id, tata: r.tata })));
const sama = D.DN.rak.every((r, i) => Math.abs(r.x - expect[i].x) < 1e-9 && Math.abs(r.z - expect[i].z) < 1e-9
  && r.sx === expect[i].sx && r.sz === expect[i].sz);
ok(sama, 'denah memakai hasil GK.rakTataHitung persis');
ok(D.DN.rak.filter(r => r.man).length === 2, '2 rak manual terbaca, sisanya grid');
ok(D.DN.rak.filter(r => r.bentrok).length === 0, 'tidak ada rak yang saling menimpa');

section('transform beku saat menggeser');
const kAwal = D.DN.k, cxAwal = D.DN.cx;
D.DN.rak[0].x += 1.5;
D.denahCekBentrok();
D.denahGambar();
ok(D.DN.k === kAwal && D.DN.cx === cxAwal, 'skala & pusat tidak berubah saat gambar ulang (rak tidak melorot dari jari)');

section('zoom mengubah transform; menggambar tidak');
const kSebelum = D.DN.k;
D.DN.zoom = 2; D.denahHitungTransform();
ok(D.DN.k > kSebelum, 'zoom memperbesar skala px/m (' + kSebelum.toFixed(1) + ' \u2192 ' + D.DN.k.toFixed(1) + ')');
const kSetelah = D.DN.k;
D.denahGambar();
ok(D.DN.k === kSetelah, 'gambar tidak mengubah skala');

section('rak ditolak kalau menimpa rak lain');
const posisiLain = GK.rakTataHitung(GK.rakTataSemua(lok.id).map(r => ({ id: r.id, tata: r.tata })))[0];
const tolak = D.denahSimpanRak(Object.assign({}, D.DN.rak[0], { x: posisiLain.x, z: posisiLain.z }));
ok(tolak === false, 'denahSimpanRak menolak posisi yang menimpa');
ok(!GK.rakTataSemua(lok.id)[0].tata, 'data tidak berubah setelah ditolak');

section('rotate menukar footprint');
const r0 = D.DN.rak[0];
const sblm = { sx: r0.sx, sz: r0.sz };
r0.rot = r0.rot ? 0 : 1;
const Dm = GK.rakDim();
r0.sx = r0.rot ? Dm.RZ : Dm.RX; r0.sz = r0.rot ? Dm.RX : Dm.RZ;
D.denahCekBentrok();
ok(r0.sx !== sblm.sx, 'footprint tertukar (' + sblm.sx + '\u00d7' + sblm.sz + ' \u2192 ' + r0.sx + '\u00d7' + r0.sz + ')');

console.log('\n' + (errs.length ? '\u274c ' + errs.length + ' GAGAL' : '\u2705 SEMUA UJI LULUS'));
process.exit(errs.length ? 1 : 0);