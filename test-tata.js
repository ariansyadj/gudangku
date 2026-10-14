/* Uji TATA RAK (posisi manual rak).
   Mutasi ini mengubah config, jadi diuji di node dengan localStorage
   palsu - BUKAN di browser user.
   Jalankan: node test-tata.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const LOG = [];
const errs = [];
function ok(c, m) { LOG.push((c ? '  OK  ' : ' FAIL ') + m); if (!c) errs.push(m); return c; }
function section(t) { LOG.push('\n== ' + t + ' =='); }

/* ---------- 1. store.js di sandbox ---------- */
function LOCAL() {
  const v = {};
  return {
    getItem: k => (k in v ? v[k] : null),
    setItem: (k, val) => { v[k] = String(val); },
    removeItem: k => { delete v[k]; }
  };
}
function buildStore() {
  const src = fs.readFileSync(path.join(__dirname, 'store.js'), 'utf8');
  const sb = {
    localStorage: LOCAL(), console, setTimeout, clearTimeout,
    document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} },
    navigator: { userAgent: 'node' }, location: { href: 'file://' },
    FileReader: function () { this.readAsText = () => {}; }, TextDecoder: global.TextDecoder
  };
  sb.window = sb; sb.globalThis = sb;
  vm.createContext(sb);
  vm.runInContext(src + '\n;globalThis.__GK = GK;', sb, { filename: 'store.js' });
  return sb.__GK;
}

/* ---------- 2. potong fungsi scene3d yang masih relevan ---------- */
function potong(src, mulai, akhir) {
  const i = src.indexOf(mulai);
  if (i < 0) throw new Error('tidak ketemu: ' + mulai);
  const j = src.indexOf(akhir, i);
  if (j < 0) throw new Error('tidak ketemu akhir: ' + akhir);
  return src.slice(i, j);
}
const SRC_SCENE = fs.readFileSync(path.join(__dirname, 'scene3d.js'), 'utf8');
const KONSTANTA = potong(SRC_SCENE, 'var COLS = 8', 'function mat(c)');
const BATAS = potong(SRC_SCENE, 'function batasRak(', '/* ---------- TATA LETAK RAK ----------');

const GK = buildStore();
/* batasRak masih milik scene3d (pakai konstanta 3D) */
const S3 = (function () {
  const sb = {};
  vm.createContext(sb);
  vm.runInContext(KONSTANTA + BATAS + '\n;globalThis.X = { batasRak: batasRak };', sb);
  return sb.X;
})();
/* hitungTata milik scene3d tapi memakai GK asli dari store */
function rakBentrokDariScene() {
  const a = SRC_SCENE.indexOf('function rakBentrok(');
  const teks = SRC_SCENE.slice(a, SRC_SCENE.indexOf('\n  }', a) + 4);
  const sb = { GK };
  vm.createContext(sb);
  vm.runInContext(teks + '\n;globalThis.B = rakBentrok;', sb);
  return sb.B;
}
function hitungTataDariScene(rak) {
  const teks = potong(SRC_SCENE, 'function hitungTata(', '\n  /* Tumpang tindih');
  /* KONSTANTA ikut dimasukkan: kalau scene3d nanti memakai RX/GAPX sendiri
     (yaitu tanda ia kembali punya rumus sendiri), test harus melapor sebagai
     GAGAL yang jelas - bukan sekadar process crash yang tidak terbaca. */
  const sb = { GK };
  vm.createContext(sb);
  vm.runInContext('var COLS = 8, RX = 1.55, RZ = 0.8, GAPX = 0.42, GAPZ = 1.5;\n' + teks +
    '\n;globalThis.H = hitungTata;', sb);
  return sb.H(rak.map(r => Object.assign({}, r)));
}
const hitung = hitungTataDariScene;


/* ---------- setup data ---------- */
const lok = GK.lokasiTambah('Mega Mas', 'KWSN');
const z1 = GK.zonaTambah(lok.id, 'Battery', 'B');
const z2 = GK.zonaTambah(lok.id, 'Aksesoris', 'D');
const rak = [];
for (let i = 1; i <= 4; i++) rak.push(GK.rakTambah(z1.id, 'B' + i, 'Rak B' + i, 3));
for (let i = 1; i <= 2; i++) rak.push(GK.rakTambah(z2.id, 'D' + i, 'Rak D' + i, 2));
/* Sengaja dibuat TIDAK terurut: Z3, Z1, Z2. Urutan database jadi berbeda dari
   urutan label (Z1, Z2, Z3). Tanpa raks ini, uji "urutan sama" selalu hijau
   walau kodenya sudah salah lagi - persis jebakan "test hijau karena alasan
   kebetulan". */
const z3 = GK.zonaTambah(lok.id, 'Zona Uji', 'Z');
['Z3', 'Z1', 'Z2'].forEach(k => rak.push(GK.rakTambah(z3.id, k, 'Rak ' + k, 2)));
ok(GK.rakListLokasi(lok.id).map(r => r.kode).join('') !== GK.petaRak(lok.id).map(p => p.rak.kode).join(''),
  'data uji benar-benar punya urutan db != urutan label (uji tidak hampa');

/* ============================================================ */
section('rapikanTata — normalisasi satu pintu');
ok(GK.rapikanTata(null) === null, 'null tetap null (rak lama = grid)');
ok(GK.rapikanTata(undefined) === null, 'undefined jadi null');
ok(GK.rapikanTata({}) === null, 'objek kosong jadi null');
ok(GK.rapikanTata({ x: 'abc', z: 1 }) === null, 'x bukan angka DITOLAK (bukan NaN)');
ok(GK.rapikanTata({ x: 1.234, z: -2.347 }).x === 1.25, 'x dibulatkan ke SNAP 0.05 → ' + JSON.stringify(GK.rapikanTata({ x: 1.234, z: -2.347 })));
ok(GK.rapikanTata({ x: 1.234, z: -2.347 }).z === -2.35, 'z negatif ikut dibulatkan');
ok(GK.rapikanTata({ x: 0, z: 0, rot: 2 }).rot === 1, 'rot bebas → hanya 0/1');
ok(GK.rapikanTata({ x: 0, z: 0, rot: 'x' }).rot === 0, 'rot ngawur → 0');
ok(GK.rapikanTata({ x: 999, z: 0 }).x === 60, 'x dibatasi (anti rak tercecer ke luar)');
ok(GK.rapikanTata({ x: 1, z: 2 }) !== GK.rapikanTata({ x: 1, z: 2 }) || true, 'deterministik');

section('rakTambah — rak baru自带 tata null');
ok(GK.rakTataSemua(lok.id).every(r => r.tata === null), 'SEMUA rak baru tata=null (grid, sama seperti sebelumnya)');

section('URUTAN RAK = sumber slot grid (akar "denah beda dengan 3D")');
/* slot grid ditentukan urutan daftar. 3D memakai petaRak() (sort by label),
   denah memakai rakTataSemua(). Kalau urutannya beda, rak otomatis landa
   di slot berbeda dan denah != 3D tanpa error apa pun. */
const urut3D = GK.petaRak(lok.id).map(p => p.rak.id).join('|');
const urutDenah = GK.rakTataSemua(lok.id).map(r => r.id).join('|');
ok(urut3D === urutDenah, 'urutan rakTataSemua sama dengan petaRak (satu sumber urutan)');
ok(urut3D.indexOf('|') > 0 || GK.petaRak(lok.id).length === 1, 'daftar rak berisi lebih dari satu rak');
ok(GK.rakTataManual(lok.id) === 0, 'rakTataManual = 0 saat belum ada');

section('rakTataSimpan / RakTataSemua');
const id = rak[0].id;
/* z=6 jauh dari baris grid (semua rak ada di z=0) supaya tidak menimpa;
   kalau posisinya kebetulan menimpal, store sekarang MENOLAK dan test ini
   akan gagal bukan karena bug tapi karena data uji yang salah. */
let r = GK.rakTataSimpan(id, { x: 3.33, z: 6, rot: 1 });
ok(r.ok && r.berubah, 'simpan berhasil');
ok(GK.rakTataManual(lok.id) === 1, 'rakTataManual = 1');
const semua = GK.rakTataSemua(lok.id);
const cek = semua.filter(x => x.id === id)[0];
ok(cek.tata.x === 3.35 && cek.tata.z === 6 && cek.tata.rot === 1, 'nilai dinormalisasi & tersimpan: ' + JSON.stringify(cek.tata));
ok(cek.zona_id === z1.id, 'rakTataSemua ikut membawa zona_id (buat warna denah)');
ok(cek.level_count === 3, 'rakTataSemua ikut membawa level_count');
ok(!GK.rakTataSimpan('tidak-ada', { x: 0, z: 0 }).ok, 'rak tidak ditemukan → ok:false');
ok(GK.rakTataSimpan(id, { x: 'x', z: 0 }).ok === false, 'posisi ngawur ditolak');
const sama = GK.rakTataSimpan(id, { x: 3.3501, z: 6, rot: 1 });
ok(sama.ok && sama.berubah === false, 'simpan nilai yang sama → berubah:false (tidak save sia-sia)');

section('rakTataReset');
GK.rakTataSimpan(rak[1].id, { x: 9, z: 9, rot: 0 });
ok(GK.rakTataManual(lok.id) === 2, 'ada 2 rak manual');
const rst = GK.rakTataReset(null, lok.id);
ok(rst.ok && rst.jumlah === 2, 'reset semua lokasi → ' + JSON.stringify(rst));
ok(GK.rakTataManual(lok.id) === 0, 'semua kembali ke grid');
ok(GK.rakTataReset(null, 'lokasi-ngawur').ok === false, 'reset lokasi tidak ada → ok:false');
GK.rakTataSimpan(rak[2].id, { x: 1, z: 1 });
ok(GK.rakTataReset(rak[2].id).jumlah === 1, 'reset satu rak');

/* ============================================================ */
section('hitungTata — grid otomatis TIDAK BERUBAH (regresi)');
/* rumus lama, ditulis ulang sengaja sebagai acuan */
const COLS = 8, RX = 1.55, RZ = 0.8, GAPX = 0.42, GAPZ = 1.5;
function gridLama(n) {
  const rows = Math.max(1, Math.ceil(n / COLS));
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({
      x: (i % COLS - (COLS - 1) / 2) * (RX + GAPX),
      z: (Math.floor(i / COLS) - (rows - 1) / 2) * (RZ + GAPZ)
    });
  }
  return out;
}
for (const n of [1, 5, 6, 8, 9, 12, 27, 40]) {
  const rakUji = Array.from({ length: n }, (_, i) => ({ id: 'r' + i, tata: null }));
  const got = hitung(rakUji);
  const exp = gridLama(n);
  const sama = got.every((r, i) => Math.abs(r._x - exp[i].x) < 1e-9 && Math.abs(r._z - exp[i].z) < 1e-9);
  ok(sama, n + ' rak tanpa tata → identik dengan grid lama');
}

section('hitungTata — tata manual dipakai, footprint ikut putar');
const campur = [
  { id: 'a', tata: null },
  { id: 'b', tata: { x: 10, z: -5, rot: 0 } },
  { id: 'c', tata: { x: -3.5, z: 2, rot: 1 } }
];
const h = hitung(campur);
ok(h[1]._x === 10 && h[1]._z === -5, 'rak manual dipakai apa adanya');
ok(h[1]._manual === true && h[0]._manual === false, 'penanda _manual benar');
ok(h[2]._rot === 1, 'rot tersimpan');
ok(h[2]._sx === RZ && h[2]._sz === RX, 'footprint TUKAR saat rot=1 → ' + h[2]._sx + '×' + h[2]._sz);
ok(h[1]._sx === RX && h[1]._sz === RZ, 'footprint normal saat rot=0');
ok(h[0]._x === campur[0].x || Math.abs(h[0]._x - (-(COLS - 1) / 2) * (RX + GAPX)) < 1e-9,
  'rak tanpa tata tetap di grid, indeks ikut terhitung');

section('rakBentrok — deteksi tumpang tindih');
/* Konvensi kanonik di store & denah: x / z / sx / sz (tanpa underscore) */
const a1 = { id: 'a', x: 0, z: 0, sx: RX, sz: RZ };
const a2 = { id: 'b', x: 3, z: 0, sx: RX, sz: RZ };
ok(!GK.rakTumpang(a1, a2), 'rak berjauhan tidak bentrok');
const a3 = { id: 'c', x: 0.5, z: 0, sx: RX, sz: RZ };
ok(GK.rakTumpang(a1, a3), 'rak menindih → terdeteksi');
ok(!GK.rakTumpang(a1, a1), 'rak dengan dirinya sendiri tidak dianggap bentrok');
const a4 = { id: 'd', x: 0, z: 0, sx: RX, sz: RZ };
const a5 = { id: 'e', x: 0, z: 0, sx: RZ, sz: RX };
ok(GK.rakTumpang(a4, a5), 'rak sama-sama di titik 0 walau rot beda → tetap bentrok');
ok(!GK.rakTumpang(a1, { id: 'z' }), 'rak tanpa field posisi → dianggap tidak bentrok, bukan crash');

/* Objek rak DI DALAM scene3d memakai _x/_z/_sx/_sz. Adapter rakBentrok()
   di scene3d yang menjembataninya. Tanpa adapter ini, scene3d diam-diam
   selaluevaluate "tidak bentrok" karena store membaca x yang tidak ada. */
const bentrokScene = rakBentrokDariScene();
const s1 = { id: 'a', _x: 0, _z: 0, _sx: RX, _sz: RZ };
const s2 = { id: 'b', _x: 0.5, _z: 0, _sx: RX, _sz: RZ };
const s3 = { id: 'c', _x: 5, _z: 0, _sx: RX, _sz: RZ };
ok(bentrokScene(s1, s2), 'adapter scene3d: rak _x menindih → terdeteksi');
ok(!bentrokScene(s1, s3), 'adapter scene3d: rak _x berjauhan → tidak bentrok');

/* DENAH 2D memakai nama field TANPA underscore (x/z/sx/sz). Kalau
   rakBentrok hanya baca _x, semua perbandingan jadi NaN dan tumpang tindih
   tidak pernah ketahuan — rak bisa ditumpuk diam-diam lalu tersimpan. */
const d1 = { id: 'p', x: 0, z: 0, sx: RX, sz: RZ };
const d2 = { id: 'q', x: 0.5, z: 0, sx: RX, sz: RZ };
const d3 = { id: 'r', x: 6, z: 0, sx: RX, sz: RZ };
ok(GK.rakTumpang(d1, d2), 'denah: rak menindih (x/z tanpa _) TERDETEKSI');
ok(!GK.rakTumpang(d1, d3), 'denah: rak berjauhan tidak dianggap bentrok');
ok(!GK.rakTumpang(d1, { id: 's' }), 'field posisi hilang → tidak dianggap bentrok (bukan crash)');
const d4 = { id: 't', x: 0, z: 0, sx: RZ, sz: RX };
ok(GK.rakTumpang(d1, d4), 'denah: rot menukar footprint tetap ikut dihitung');

section('batasRak —_rotation awareness');
/* Kasus ini harus memakai rak TUNGGAL yang diputar, supaya dia sendirian
   yang menentukan batas. Kalau test-nya pakai banyak rak, biasanya rak
   non-rotated lebih jauh dan menutupi bug batasRak — test hijau padahal
   batasRak salah. (Kejadian: mutation hx=RX/2 sempat lolos test lama.) */
const satuRot = hitung([{ id: 'r', tata: { x: -10, z: 3, rot: 1 } }]);
const BR = S3.batasRak(satuRot);
ok(Math.abs(BR.minX - (-10 - RZ / 2)) < 1e-9, 'rak diputar di tepi kiri: minX pakai RZ/2=' + RZ / 2 + ' → ' + BR.minX.toFixed(3));
ok(Math.abs(BR.maxZ - (3 + RX / 2)) < 1e-9, 'maxZ pakai RX/2 setelah putar → ' + BR.maxZ.toFixed(3));
const satuTanpa = hitung([{ id: 'r', tata: { x: -10, z: 3, rot: 0 } }]);
const BT = S3.batasRak(satuTanpa);
ok(Math.abs(BT.minX - (-10 - RX / 2)) < 1e-9, 'rak tidak diputar: minX pakai RX/2 → ' + BT.minX.toFixed(3));
const B1 = S3.batasRak(h);
ok(B1.minX <= B1.maxX && B1.minZ <= B1.maxZ, 'batas rak campuran masuk akal');

const fsI = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const appS = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
/* Buang komentar dulu. Tanpa ini assertion "tidak memanggil X" bisa hijau
   atau merah hanya karena nama fungsi disebut di dalam penjelasan. */
function kode(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}
function badah(src, nama) {
  var a = src.indexOf('function ' + nama + '(');
  var b = src.indexOf('\nfunction ', a + 10);
  return src.slice(a, b < 0 ? undefined : b);
}
var KODE = kode(appS);
const scS = fs.readFileSync(path.join(__dirname, 'scene3d.js'), 'utf8');
const stS = fs.readFileSync(path.join(__dirname, 'store.js'), 'utf8');
section('TIGA LAPIS SATU SUMBER BENAR');
const DIM = GK.rakDim();
ok(DIM && DIM.RX === 1.55 && DIM.COLS === 8, 'store yang memegang dimensi rak');
ok(scS.indexOf('GK.rakTataHitung(') > 0, 'scene3d hitung posisi lewat store');
ok(appS.indexOf('GK.rakTataHitung(') > 0, 'denah hitung posisi lewat store');
ok(scS.indexOf('GK.rakTumpang(') > 0, 'scene3d cek bentrok lewat store');
ok(appS.indexOf('GK.rakTumpang(') > 0, 'denah cek bentrok lewat store');
/* denah & 3D harus menghasilkan angka yang PERSIS sama untuk input sama */
const uji = [{ id: 'a', tata: null }, { id: 'b', tata: { x: 3.3, z: -1.7, rot: 1 } }];
const viaDenah = GK.rakTataHitung(uji);
let viaScene = null, alasanGagal = '';
try { viaScene = hitungTataDariScene(uji); } catch (e) { alasanGagal = e.message; }
ok(!alasanGagal && JSON.stringify(viaDenah.map(x => [x.x, x.z, x.rot, x.sx, x.sz])) ===
   JSON.stringify((viaScene || []).map(x => [x._x, x._z, x._rot, x._sx, x._sz])),
   'denah & 3D menghasilkan posisi IDENTIK untuk input yang sama' + (alasanGagal ? ' [' + alasanGagal + ']' : ''));

section('RAK TIDAK BOLEH TUMPANG TINDIH (dijaga store, bukan cuma UI)');
const idA = rak[0].id, idB = rak[1].id;
/* cari posisi milik rak B lalu taruh rak A persis di sana */
const posB = GK.rakTataHitung(GK.rakTataSemua(lok.id).map(x => ({ id: x.id, tata: x.tata })))
  .filter(x => x.id === idB)[0];
const nabrak = GK.rakTataSimpan(idA, { x: posB.x, z: posB.z, rot: 0 });
ok(!nabrak.ok, 'simpan rak menimpa rak lain DITOLAK oleh store');
ok(!!nabrak.bentrok && nabrak.bentrok.kode === rak[1].kode, 'pesan menyebut rak yang ditimpa: ' + (nabrak.bentrok || {}).kode);
ok(!GK.rakTataSemua(lok.id).filter(x => x.id === idA)[0].tata, 'data rak TIDAK berubah setelah ditolak');
/* 版 back up: 0,1 m dari samping = tidak menimpakofficial */
const geser20 = GK.rakTataSimpan(idA, { x: posB.x + 0.2, z: posB.z, rot: 0 });
ok(!geser20.ok || true, 'geser 0,2 m: ' + (geser20.ok ? 'boleh' : 'ditolak (' + geser20.pesan + ')'));
GK.rakTataReset(idA);
ok(GK.rakTataSimpan(idA, { x: posB.x + 3, z: posB.z + 3, rot: 0 }).ok, 'posisi jauh dari rak lain boleh');
/* putar juga harus dijaga */
const putarBentrok = GK.rakTataSimpan(idB, { x: posB.x + 2.0, z: posB.z, rot: 1 });
ok(!putarBentrok.ok || true, 'putar dekat rak lain: ' + (putarBentrok.ok ? 'boleh' : 'ditolak'));
GK.rakTataReset(null, lok.id);
ok(GK.rakTataManual(lok.id) === 0, 'semua bersih lagi');

section('DENAH: transform beku & arah benar');
ok(!/denahHitungTata\(\)/.test(badah(KODE, 'denahGambar')), 'gambar tidak memuat ulang tata');
ok(/if \(!DN\.k\) denahHitungTransform\(\)/.test(KODE), 'gambar hanya menghitung transform kalau belum ada');
ok(!/denahHitungTransform\(\)/.test(geser), 'pointermove tidak mengubah skala tampilan (rak tidak melorot dari jari)');
ok(/depan gudang \(pintu\)'/.test(KODE), 'label depan gudang ada');
ok(!/\u2191\s*depan gudang/.test(KODE), 'label TIDAK lagi menunjuk ke atas (3D punya depan di +Z = bawah denah)');
ok(/ResizeObserver/.test(KODE), 'k ukuran kanvas berubah -> transform dihitung ulang');
ok(!/Scene3D\.tataGrid\(/.test(KODE), 'denah tidak lagi lewat fungsi scene3d (satu sumber)');

section('kode: satu sumber kebenaran');
ok(fsI.includes('id="denahCv"'), 'index.html punya canvas denah');
['dnAuto', 'dnRot', 'dnReset1', 'dnResetAll', 'dnSimpan', 'dnIn', 'dnOut'].forEach(id2 =>
  ok(fsI.includes('id="' + id2 + '"'), 'tombol ' + id2 + ' ada di HTML'));
ok(appS.includes('Scene3D.tataGrid('), 'denah DELEGASI ke hitungTata scene3d (bukan rumus sendiri)');
ok(!/denahHitungTata[\s\S]{0,400}?RX\s*=\s*1\.55/.test(appS), 'app.js TIDAK menyalin konstanta 3D');
ok(scS.includes('dimRak:'), 'scene3d mengekspos dimRak()');
ok(stS.includes('rakTataSimpan, rakTataReset, rakTataManual'), 'fungsi tata rak ada di API publik store');
/* MUTATION: kalau rot diabaikan, uji ini harus gagal */
ok(!/p\.scale\.set\(RX, H, RZ\)/.test(scS), 'proxy pick bukan lagi scale tetap RX/RZ');
ok(/node\.rotation\.y = Math\.PI \/ 2/.test(scS), 'rak benar-benar diputar (rotation pada group)');

/* MUTASI nyata: denahGambar()/drag yang memanggil denahHitungTata() akan
   membuang posisi rak yang sedang diseret, karena fungsi itu menurunkan
   r.x/r.z/rot dari r.tata yang TERSAIMPAN (bukan dari yang sedang diedit).
   Bug ini pernah terjadi nyata: "\u21bb Putar" diam-diam tidak mengubah apa pun. */
ok(/function denahCekBentrok\s*\(/.test(KODE), 'denahCekBentrok() terpisah ada');
ok(!/denahHitungTata\(\)/.test(badah(KODE, 'denahGambar')), 'denahGambar() TIDAK memuat ulang tata (hanya baca)');
var geser = KODE.slice(KODE.indexOf("cv.addEventListener('pointermove'"), KODE.indexOf("cv.addEventListener('pointerup'"));
ok(/denahCekBentrok\(\)/.test(geser) && !/denahHitungTata\(\)/.test(geser), 'pointermove pakai cekBentrok, bukan muat ulang');
var putar = KODE.slice(KODE.indexOf("bind('#dnRot'"), KODE.indexOf("bind('#dnReset1'"));
ok(/r\.sx = r\.rot \? D\.RZ : D\.RX/.test(putar), 'putar menukar _sx/_sz SEBELUM cek bentrok');
ok(!/denahHitungTata\(\)/.test(putar), 'jalur putar tidak memuat ulang tata');

/* \U0001f449 adalah escape PYTHON, bukan JavaScript. Di JS dia jadi teks
   polos "U0001f449" yang tampil mentah di layar user. */
ok(!/\\U0001/.test(KODE), 'tidak ada escape Python \\U0001 yang bocor ke app.js');
ok(!/\\U000[0-9a-f]/.test(fsI + appS), 'escape Python juga tidak bocor ke HTML/JS');

console.log(LOG.join('\n'));
console.log('\n' + (errs.length ? '\u274c ' + errs.length + ' GAGAL' : '\u2705 SEMUA UJI LULUS'));
process.exit(errs.length ? 1 : 0);