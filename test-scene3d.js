/* Uji headless scene3d.js (GudangKu 3D webview, mode siang):
   stub THREE + DOM + GK, muat scene3d.js, buka halaman 3D,
   pastikan: 0 error, scene terisi, palet siang benar, detail rak jalan.
   Jalankan: node test-scene3d.js */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const DIR = __dirname;
const LOG = [];
const errs = [];
function ok(c, m) { LOG.push((c ? '  OK  ' : ' FAIL ') + m); if (!c) errs.push(m); return c; }

/* ---------- DOM stub ---------- */
function ctx2d() {
  const noop = () => {};
  return new Proxy({ fillStyle: '', strokeStyle: '', font: '', lineWidth: 1, measureText: () => ({ width: 8 }) },
    { get: (t, k) => (k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
}
function mkCanvas() { return { width: 0, height: 0, style: {}, getContext: ctx2d }; }
function mkEl(tag) {
  const e = {
    tagName: tag, children: [], childNodes: [], style: {}, dataset: {},
    classList: { _s: new Set(), add() {}, remove() {}, toggle() {}, contains() { return false; } },
    className: '', id: '', _html: '', textContent: '', value: '', scrollTop: 0, scrollHeight: 0,
    clientWidth: 390, clientHeight: 844,
    appendChild(c) { this.children.push(c); c.parent = this; return c; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); return c; },
    get childNodes() { return this.children; },
    get firstChild() { return this.children[0] || null; },
    addEventListener(t, f) {
      /* simpan SEMUA handler (mirip DOM). Satu event bisa punya banyak listener. */
      const H = (this._ha = this._ha || {});
      (H[t] = H[t] || []).push(f);
      (this._h = this._h || {})[t] = function (ev) {
        (H[t] || []).forEach((fn) => { try { fn.call(this, ev); } catch (e) { fatal = fatal || e; } });
      };
    }, removeEventListener() {},
    closest() { return null; },
    getBoundingClientRect: () => ({ x: 0, y: 0, left: 0, top: 0, width: 390, height: 844, right: 390, bottom: 844 }),
    setAttribute() {},
    /* pakai function biasa: arrow akan menangkap `this` milik mkEl, bukan elemen */
    querySelectorAll: function (sel) { return (sel === '.brg') ? (this.children || []).filter(function (c) { return c.className === 'brg'; }) : []; },
    querySelector: function (sel) { return (sel === '.brg.aktif') ? ((this.children || []).filter(function (c) { return c.classList && c.classList.contains('aktif'); })[0] || null) : null; },
    focus() {}
  };
  /* parser super sederhana: hanya butuh anak <button class="brg" data-rak data-pid> */
  /* configurable:true — stub <select> perlu menimpa setter ini supaya
     memasang <option> baru ikut me-RESET value seperti browser sungguhan. */
  Object.defineProperty(e, 'innerHTML', {
    configurable: true,
    get() { return this._html; },
    set(v) {
      this._html = String(v);
      this.children = [];
      const re = /<button[^>]*class="brg"[^>]*data-rak="([^"]*)"[^>]*data-pid="([^"]*)"/g;
      let m;
      while ((m = re.exec(this._html))) {
        const c = mkEl('button');
        c.className = 'brg';
        c.dataset = { rak: m[1], pid: m[2] };
        c.parent = e;
        this.children.push(c);
      }
      this.childNodes = this.children;
    }
  });
  e.classList.toggle = (c, on) => { if (on === undefined) e.classList._s.has(c) ? e.classList._s.delete(c) : e.classList._s.add(c); else on ? e.classList._s.add(c) : e.classList._s.delete(c); };
  e.classList.add = (c) => e.classList._s.add(c);
  e.classList.remove = (c) => e.classList._s.delete(c);
  e.classList.contains = (c) => e.classList._s.has(c);
  return e;
}
const dokCak = [];
const IDS = ['s3dStage', 's3dBoot', 's3dTop', 's3dLokasi', 's3dJam', 's3dJamLabel', 's3dMenu', 's3dStats',
  's3dRak', 's3dLevel', 's3dSku', 's3dPcs', 's3dIsi', 's3dCari', 's3dHits', 's3dClear',
  's3dLegend', 's3dPanel', 's3dDetail', 's3dTitle', 's3dTag', 's3dBody', 's3dCtrls', 'page-3d'];
const els = {};
IDS.forEach(id => { els[id] = mkEl('div'); els[id].id = id; });
els['s3dCari'].value = '';
els['s3dJam'].value = '13';
['modal', 'modalBody', 'modalJudul', 's3dPD', 's3dLF', 's3dLT', 's3dL1', 's3dIL', 's3dXQ', 's3dYa', 's3dBatal'].forEach(id => { if (!els[id]) els[id] = mkEl('div'); });
const body = mkEl('body');
const doc = {
  getElementById: id => els[id] || null,
  createElement: t => (t === 'canvas' ? mkCanvas() : mkEl(t)),
  querySelector: s => (s === '.page.active' ? els['page-3d'] : mkEl('div')),
  /* selector matcher sederhana: #id, .class, [attr="v"], dan kombinasi */
  querySelectorAll: function (sel) {
    sel = String(sel || '');
    if (!sel) return [];
    var attrNilai = /\[([\w-]+)="([^"]*)"\]/.exec(sel);
    var attrAda = /\[([\w-]+)\]/.exec(sel);
    var id = /#([\w-]+)/.exec(sel);
    var cls = /\.([\w-]+)/.exec(sel);
    var kandidat = Object.keys(els).map(function (k) { return els[k]; })
      .filter(function (e) { return e && e.className !== undefined; });
    if (attrNilai || attrAda) {
      kandidat = dokCak.concat(kandidat);
      var nama = attrNilai ? attrNilai[1] : attrAda[1];
      var nilai = attrNilai ? attrNilai[2] : null;
      return kandidat.filter(function (e) {
        if (!e.getAttribute) return false;
        var v = e.getAttribute(nama);
        if (v === null || v === undefined) return false;
        return nilai === null ? true : v === nilai;
      });
    }
    if (id) return kandidat.filter(function (e) { return e.id === id[1]; });
    if (cls) return kandidat.filter(function (e) { return String(e.className).indexOf(cls[1]) >= 0; });
    return [];
  },
  addEventListener(t, f) { doc._dom = doc._dom || {}; doc._dom[t] = f; },
  body, documentElement: mkEl('html'),
  /* app harus berhenti render saat halaman disembunyikan (hemat baterai) */
  hidden: false
};

/* ---------- THREE stub ---------- */
let meshCalls = 0, renderCalls = 0, spriteCalls = 0, instCalls = 0;
const V3 = class {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { if (x && typeof x === 'object') { this.x = x.x; this.y = x.y; this.z = x.z; } else { this.x = x; this.y = y; this.z = z; } return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  setScalar(v) { this.x = this.y = this.z = v; return this; }
  multiplyScalar() { return this; } addScaledVector() { return this; } distanceTo() { return 1; } normalize() { return this; }
};
const Color = class { constructor(c) { this.hex = c; } set(c) { this.hex = c; return this; } };
const O3 = class {
  constructor() {
    this.position = new V3(); this.up = new V3(0, 1, 0); this.scale = new V3(1, 1, 1);
    this.rotation = { x: 0, y: 0, z: 0, set(a, b, c) { this.x = a; this.y = b; this.z = c; return this; } };
    this.children = []; this.parent = null; this.userData = {}; this.visible = true;
    this.castShadow = false; this.receiveShadow = false; this.material = null; this.geometry = null;
  }
  add(...c) { c.forEach(k => { k.parent = this; this.children.push(k); }); return this; }
  remove(k) { const i = this.children.indexOf(k); if (i >= 0) this.children.splice(i, 1); }
  updateMatrix() {} lookAt() {} traverse(f) { this.children.forEach(c => { f(c); c.traverse && c.traverse(f); }); }
};
class Group extends O3 {}
class Scene extends O3 { constructor() { super(); this.fog = null; } }
class Mesh extends O3 { constructor(g, m) { super(); this.geometry = g; this.material = m; meshCalls++; } }
class Sprite extends O3 { constructor(m) { super(); this.material = m; spriteCalls++; } }
class InstancedMesh extends Mesh {
  constructor(g, m, n) { super(g, m); this.count = n; this.instanceMatrix = { needsUpdate: false }; instCalls++; }
  setMatrixAt() {}
}
class Light extends O3 {
  constructor(c, i) { super(); this.color = c ? new Color(c) : null; this.groundColor = new Color('#fff'); this.intensity = i; this.castShadow = false; this.shadow = { mapSize: { set() {} }, camera: {}, bias: 0 }; }
}
class Raycaster {
  constructor() { this.params = {}; }
  setFromCamera() {}
  intersectObjects(list) {
    if (typeof rayHook === 'function') { const r = rayHook(list); if (r) return r; }
    return [];
  }
}
let rayHook = null;
const THREE = {
  REVISION: '128', sRGBEncoding: 3001, BackSide: 1, PCFSoftShadowMap: 2,
  Vector2: class { constructor() { this.x = 0; this.y = 0; } },
  Vector3: V3, Object3D: O3, Group, Scene, Mesh, Sprite, InstancedMesh, Color, Raycaster,
  BoxGeometry: class {}, SphereGeometry: class {}, PlaneGeometry: class {},
  MeshLambertMaterial: class { constructor(o) { Object.assign(this, o || {}); if (typeof this.color === 'string') this.color = new Color(this.color); } },
  MeshBasicMaterial: class { constructor(o) { Object.assign(this, o || {}); if (typeof this.color === 'string') this.color = new Color(this.color); } },
  SpriteMaterial: class { constructor(o) { Object.assign(this, o || {}); } },
  CanvasTexture: class { constructor(c) { this.image = c; this.needsUpdate = false; this.magFilter = 0; } },
  Fog: class { constructor(c, a, b) { Object.assign(this, { color: new Color(c), a, b }); } },
  AmbientLight: class extends Light {}, HemisphereLight: class extends Light {}, DirectionalLight: class extends Light {},
  PerspectiveCamera: class extends O3 {
    constructor() { super(); this.aspect = 1; this.fov = 50; this.updateProjectionMatrix = () => {}; }
  },
  WebGLRenderer: class {
    constructor(o) { Object.assign(this, { shadowMap: { enabled: false, type: 0 }, toneMappingExposure: 1 }, o || {}); this.domElement = mkEl('canvas'); }
    setPixelRatio() {} setSize() {} render() { renderCalls++; } getContext() { return {}; }
  },
  OrbitControls: class {
    constructor(c, d) { this.object = c; this.domElement = d; this.target = new V3(); }
    update() {} dispose() {}
  }
};

/* ---------- GK stub (data live, 48 rak standar) ---------- */
/* ---------- GK stub (data live, 48 rak standar) ---------- */
const POLA = [
  { nama: 'LCD / Touchscreen', kode: 'A', dari: 1, sampai: 10, level: 5 },
  { nama: 'Battery', kode: 'B', dari: 1, sampai: 10, level: 4 },
  { nama: 'Sparepart & Flex', kode: 'C', dari: 1, sampai: 20, level: 6 },
  { nama: 'Aksesoris', kode: 'D', dari: 1, sampai: 8, level: 3 }
];
const lokasi = [{ id: 'L1', kode: 'KWSN', nama: 'MEGA MAS' }];
const zona = POLA.map((p, i) => ({ id: 'Z' + i, lokasi_id: 'L1', kode: p.kode, nama: p.nama }));
const rak = [];
zona.forEach((z, zi) => {
  for (let k = p_dari(POLA[zi]); k <= POLA[zi].sampai; k++) {
    rak.push({ id: 'R' + z.kode + k, zona_id: z.id, kode: z.kode + k, nama: 'Rak ' + z.kode + k, level_count: POLA[zi].level });
  }
});
function p_dari(p) { return p.dari; }
const dbPosisi = [];
const produk = [];
rak.slice(0, 20).forEach((r, i) => {
  const pid = 'P' + i;
  produk.push({ id: pid, sku: 'INX' + (1000 + i), nama: 'Lcd iPhone ' + (11 + (i % 5)), varian: 'OG', kategori: i % 2 ? 'ACCESORIS' : 'SPAREPART', satuan: 'Pcs' });
  /* isi 1 level per rak */
  dbPosisi.push({ id: 'X' + i, produk_id: pid, rak_id: r.id, level: 1 + (i % r.level_count), slot: i % 3 === 0 ? 'A' : '', qty: 5 + i });
});
/* Store DIJALANKAN sungguhan dalam sandbox, lalu fungsi tata rak-nya dipinjam
   ke stub GK. Kalau stubnya menyalin rumus sendiri, test ini justru
   menguji salinan - bukan kode yang benar-benar dipakai aplikasi. */
const REAL = (function () {
  const src = fs.readFileSync(path.join(DIR, 'store.js'), 'utf8');
  const sb = {
    localStorage: { getItem: () => null, setItem() { }, removeItem() { } },
    console, setTimeout, clearTimeout,
    document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() { } },
    navigator: { userAgent: 'node' }, location: { href: 'file://' },
    FileReader: function () { this.readAsText = () => { } }, TextDecoder: global.TextDecoder
  };
  sb.window = sb; sb.globalThis = sb;
  vm.createContext(sb);
  vm.runInContext(src + '\n;globalThis.__GK = GK;', sb, { filename: 'store.js' });
  return sb.__GK;
})();

const GK = {
  _sesiOpname: [], _itemOpname: [],
  /* fungsi tata letak ASLI dari store.js */
  rakDim: REAL.rakDim,
  rakTataHitung: REAL.rakTataHitung,
  rakTumpang: REAL.rakTumpang,
  getLokasiAktif: () => 'L1',
  lokasiBoleh: () => lokasi,
  lokasiList: () => lokasi,
  zonaList: (id) => zona.filter(z => z.lokasi_id === id),
  produkList: () => produk,
  rakLengkap: (id) => { const r = rak.find(x => x.id === id); return { rak: r, label: 'KWSN-' + (r ? zona.find(z => z.id === r.zona_id).kode : '?') + '-' + (r ? r.kode : '?') }; },
  /* opname — PENTING: status sesi di store adalah 'Berjalan' (kapital B).
     Kalau stub memakai huruf kecil, scene3d tidak akan pernah menemukan sesi
     dan test tidak menangkap bug kapitalisasi. */
  opnameList: () => GK._sesiOpname,
  opnameItem: (id) => GK._itemOpname.filter(x => x.opname_id === id),
  opnameItemTambahSatu: (oid, pid, rak_id, qty_sistem, alasan, level, slot) => {
    const lv = Number(level) || 0, sl = slot || '';
    let it = GK._itemOpname.find(x => x.opname_id === oid && x.produk_id === pid && x.rak_id === rak_id &&
      (Number(x.level) || 0) === lv && (x.slot || '') === sl);
    if (!it) { it = { id: 'O' + GK._itemOpname.length, opname_id: oid, produk_id: pid, rak_id, level: lv, slot: sl, qty_sistem: Number(qty_sistem), qty_fisik: 0 }; GK._itemOpname.push(it); }
    it.qty_fisik += 1; it.qty_sistem = Number(qty_sistem);
    return { item: it, baru: false };
  },
  opnameItemHapus: (ids) => { GK._itemOpname = GK._itemOpname.filter(x => (ids || []).indexOf(x.id) < 0); },
  opnameMulai: (lokId, cakupan, ket, cakupan_id) => { const o = { id: 'OP1', kode: 'OPN-2026-001', lokasi_id: lokId, cakupan, cakupan_id: cakupan_id || '', keterangan: ket || '', status: 'Berjalan' }; GK._sesiOpname = [o]; return o; },
  petaRak: (id) => {
    const zids = zona.filter(z => z.lokasi_id === id).map(z => z.id);
    return rak.filter(r => zids.includes(r.zona_id)).map(r => {
      const z = zona.find(x => x.id === r.zona_id);
      const isi = dbPosisi.filter(p => p.rak_id === r.id && p.qty > 0).map(p => {
        const prod = produk.find(x => x.id === p.produk_id);
        return { produk: prod, qty: p.qty, level: p.level, slot: p.slot || '' };
      }).filter(x => x.produk);
      return { rak: r, label: 'KWSN-' + z.kode + '-' + r.kode, isi, total: isi.reduce((s, x) => s + x.qty, 0), jenis: isi.length, kosong: !isi.length };
    }).sort((a, b) => a.label.localeCompare(b.label));
  }
};

/* ---------- jalankan ---------- */
let clock = 100000;
/* stub Image — mensimulasikan pemuatan logo (dipanggil async) */
class FakeImage {
  constructor() { this.width = 512; this.height = 512; this._src = ''; }
  set src(v) { this._src = v; if (this.onload) this.onload(); }
  get src() { return this._src; }
}
const win = { Image: FakeImage, LOGO_INOX: 'data:image/png;base64,U1RVTw==', innerWidth: 390, innerHeight: 844, devicePixelRatio: 2, performance: { now: () => clock }, requestAnimationFrame: () => 0, setInterval: () => 0, clearInterval: () => {}, addEventListener: () => {}, document: doc };
win.window = win; win.globalThis = win; win.self = win;
let rafCb = null;
const ivals = [];
/* ---------- modal() stub: parses HTML form sungguhan ----------
   scene3d-ops.js memakai modal()/konfirmasi() milik app. Tanpa stub ini,
   jalur form operasi tidak pernah dieksekusi di test. */
function parseForm(html) {
  Object.keys(els).forEach((id) => {
    if (/^s3d(PD|LF|LT|L1|IL|XQ|IP|PR|XP|Ya|Batal|Opsi)$/.test(id)) { els[id] = null; }
  });
  const tmp = mkEl('div');
  tmp.innerHTML = html;
  /* <select> dengan <option> */
  const selRe = /<select id="([^"]+)">([\s\S]*?)<\/select>/g;
  let m;
  while ((m = selRe.exec(html))) {
    const el = mkEl('select');
    el.id = m[1];
    el.options = [];
    el.value = '';
    const optRe = /<option value="([^"]*)"/g;
    let o;
    while ((o = optRe.exec(m[2]))) el.options.push({ value: o[1] });
    if (el.options.length) el.value = el.options[0].value;
    els[m[1]] = el;
  }
  const inpRe = /<input id="([^"]+)"[^>]*value="([^"]*)"/g;
  while ((m = inpRe.exec(html))) { const el = mkEl('input'); el.id = m[1]; el.value = m[2]; els[m[1]] = el; }
  const btnRe = /<button[^>]*id="([^"]+)"/g;
  while ((m = btnRe.exec(html))) { const el = mkEl('button'); el.id = m[1]; els[m[1]] = el; }
  /* tombol ber-atribut (mis. data-cak="zona") → daftarkan agar bisa diuji */
  const attrRe = /<button([^>]*)data-cak="([^"]+)"([^>]*)>/g;
  dokCak.length = 0;
  while ((m = attrRe.exec(html))) {
    /* WAJIB: salin ke const — kalau closure memakai m langsung,
       isinya akan berubah di iterasi berikutnya (bug klasik). */
    const bakuan = m[1], cak = m[2], ekor = m[3];
    const zona = (/data-zona="([^"]*)"/.exec(bakuan + ekor) || [])[1] || '';
    const el = mkEl('button');
    el.className = '';
    el.getAttribute = (k) => (k === 'data-cak' ? cak : k === 'data-zona' ? zona : '');
    dokCak.push(el);
  }
}
const sandbox = Object.assign(win, {
  THREE, GK, console, JSON, Math, Date, Object, Array, String, Number, parseInt, parseFloat, isNaN,
  /* modal + tutupModal milik app — dipakai scene3d-ops.js */
  modal: (judul, html) => { els.modalJudul.textContent = judul; els.modalBody.innerHTML = html; els.modal.classList.add('buka'); parseForm(html); },
  tutupModal: () => els.modal.classList.remove('buka'),
  toast: () => {},
  pindahPage: () => {},
  /* Jalankan setTimeout SEGERA (sinkron). Stub lama return 0 tanpa memanggil
     callback → bug ReferenceError di dalam callback tidak pernah ketahuan.
     Semua timer di app ini singkat (40–60 ms) untuk pasang handler. */
  setTimeout: (fn, ms) => { try { fn(); } catch (e) { fatal = fatal || e; } return 0; },
  clearTimeout: () => {},
  requestAnimationFrame: (cb) => { rafCb = cb; return ++frames; },
  setInterval: (fn, ms) => { const id = ivals.length + 1; ivals[id] = { id, fn, ms }; return id; },
  clearInterval: (id) => { if (ivals[id]) ivals[id].dead = true; }
});
let frames = 0;
sandbox.__rafCb = () => rafCb;
sandbox.__ivals = ivals;
Object.defineProperty(sandbox, 'frames', { get: () => frames });
vm.createContext(sandbox);

let fatal = null;
try {
  vm.runInContext(fs.readFileSync(path.join(DIR, 'scene3d.js'), 'utf8'), sandbox, { filename: 'scene3d.js' });
  vm.runInContext(fs.readFileSync(path.join(DIR, 'scene3d-ops.js'), 'utf8'), sandbox, { filename: 'scene3d-ops.js' });
} catch (e) { fatal = e; }
ok(!fatal, 'scene3d.js load tanpa error' + (fatal ? ' → ' + fatal.message : ''));

if (!fatal) {
  const S3 = sandbox.Scene3D;
  ok(!!S3, 'Scene3D terekspor');
  if (doc._dom && doc._dom.DOMContentLoaded) doc._dom.DOMContentLoaded();
  S3.buka();
  const S = S3._S;
  ok(S.ok === true, 'scene aktif: ok=' + S.ok + ' gagal=' + S.gagal);
  ok(!!S.scene && !!S.camera && !!S.renderer, 'renderer/scene/camera dibuat');
  ok(S.D && S.D.rak.length === 48, '48 rak terbaca dari GK (dapat ' + (S.D ? S.D.rak.length : '?') + ')');
  ok(S.D && S.D.ringkasan.totalLevel === 234, 'total level 234 (dapat ' + (S.D ? S.D.ringkasan.totalLevel : '?') + ')');
  ok(S.D && S.D.ringkasan.totalUnit > 0, 'total pcs ' + (S.D ? S.D.ringkasan.totalUnit : '?'));
  ok(Object.keys(S.rak).length === 48, 'node rak = ' + Object.keys(S.rak).length);
  ok(S.pick.length === 48, 'proxy pick = ' + S.pick.length);
  ok(meshCalls > 600, 'mesh dibuat: ' + meshCalls + ' (instancing mengurangi jumlah mesh)');
  ok(spriteCalls >= 48, 'label rak + zona: ' + spriteCalls);
  ok(instCalls >= 4, 'lantai instanced: ' + instCalls);

  /* HUD terisi */
  ok(els.s3dRak.textContent === '48', 'HUD RAK = ' + els.s3dRak.textContent);
  ok(els.s3dLevel.textContent === '234', 'HUD LEVEL = ' + els.s3dLevel.textContent);
  ok(els.s3dIsi.textContent.indexOf('/48') > 0, 'HUD TERISI = ' + els.s3dIsi.textContent);
  ok(els.s3dLokasi.textContent.indexOf('KWSN') === 0, 'HUD lokasi = ' + els.s3dLokasi.textContent);
  ok(els.s3dLegend.children.length === S.D.zona.length && els.s3dLegend.children.length > 0,
    'legenda zona = ' + els.s3dLegend.children.length + ' (data ' + S.D.zona.length + ')');
  ok(S.D.zona.length === 4, 'data zona = ' + S.D.zona.length);

  /* pencarian SKU: harus kena rak, wireframe menyala, panel menampilkan SKU itu */
  const q = els.s3dCari;
  q.value = 'INX1000';
  els.s3dCari._h && els.s3dCari._h.input && els.s3dCari._h.input();
  ok(els.s3dHits.textContent === '1 SKU', 'jumlah hasil cari = ' + els.s3dHits.textContent);
  ok(S.hit.length > 0, 'highlight rak hasil cari: ' + S.hit.length);
  ok(/KWSN-/.test(els.s3dTitle.textContent), 'panel pindah ke rak hasil: "' + els.s3dTitle.textContent + '"');
  ok(els.s3dBody.innerHTML.indexOf('INX1000') >= 0, 'panel detail memuat SKU INX1000');

  /* palet siang: jam 6..18 tidak gelap, noon paling terang */
  const p6 = S3._palet(6), p13 = S3._palet(13), p18 = S3._palet(18);
  function lum(hex) { const h = hex.replace('#', ''); return (parseInt(h.slice(0, 2), 16) * .3 + parseInt(h.slice(2, 4), 16) * .59 + parseInt(h.slice(4, 6), 16) * .11); }
  ok(lum(p13.hor) > 200, 'langit jam 13 terang (lum ' + lum(p13.hor).toFixed(0) + ')');
  ok(lum(p6.hor) < lum(p13.hor), 'jam 6 lebih redup dari jam 13');
  ok(lum(p18.hor) < lum(p13.hor), 'jam 18 lebih redup dari jam 13');
  ok(p13.dirI > 0.85 && p6.dirI < 0.6, 'intensitas matahari noon ' + p13.dirI.toFixed(2) + ' > pagi ' + p6.dirI.toFixed(2));
  /* cegah over-exposure: total cahaya jangan melebihi ~1.8 */
  [6, 9, 13, 16, 18].forEach(function (j) {
    var p = S3._palet(j);
    ok(p.dirI + p.ambI + p.hemiI < 1.85, 'jam ' + j + ' total cahaya ' + (p.dirI + p.ambI + p.hemiI).toFixed(2) + ' < 1.85');
  });
  S3.setJam(7.5);
  ok(els.s3dJamLabel.textContent === '07:30', 'label jam = ' + els.s3dJamLabel.textContent);
  ok(/linear-gradient/.test(els.s3dStage.style.background || ''), 'latar gradien langit terpasang');
  ok(S.sun.position.y > 0, 'posisi matahari di atas cakrawala y=' + S.sun.position.y.toFixed(1));
  S3.setJam(13);

  /* ---------- logo + lingkungan ---------- */
  ok(S.root && S.root.children.length > 3, 'lingkungan ikut dibangun: anak scene = ' + (S.root ? S.root.children.length : 0));
  ok(!!(S.D && S.D.zona.length), 'data zona tersedia untuk papan dinding');
  ok(meshCalls > 600, 'environment menambah mesh: ' + meshCalls);
  /* InstancedMesh = 1 draw call untuk ratusan geometry → kunci performa */
  ok(instCalls >= 6, 'geometry berulang di-batch jadi InstancedMesh (' + instCalls + ' batch)');

  /* REGRESSION 3: TIDAK BOLEH ada objek 3D di luar batas gudang.
     Awan kotak-kotak dulu melayang y=34..60 sejauh +-77 → dari dalam ruangan
     terlihat seperti gedung/blok asing. Hanya sphere langit (BackSide) boleh. */
  ok(S.awan === null, 'group awan kotak dihapus');
  const TOTALW = 8 * (1.55 + 0.42);
  const TOTALD = Math.ceil(S.D.rak.length / 8) * (0.8 + 1.5);
  const BX = Math.round(TOTALW / 2) + 4, BZ = Math.round(TOTALD / 2) + 4;
  const luar = [];
  S.scene.traverse((c) => {
    if (c.type !== 'Mesh') return;
    if (c === S.skyMesh) return;                       /* sphere langit: latar, bukan objek */
    let p = c.parent, dalamRoot = false;
    while (p) { if (p === S.root) { dalamRoot = true; break; } p = p.parent; }
    if (!dalamRoot) return;
    const x = c.position.x, y = c.position.y, z = c.position.z;
    const sx = Math.abs(c.scale.x) / 2, sz = Math.abs(c.scale.z) / 2;
    if (x - sx > BX + 0.5 || x + sx < -BX - 0.5 || z - sz > BZ + 0.5 || z + sz < -BZ - 0.5 || y > 7 || y < -0.5) {
      luar.push({ x: +x.toFixed(1), y: +y.toFixed(1), z: +z.toFixed(1) });
    }
  });
  ok(luar.length === 0, 'tidak ada mesh di luar gudang (' + luar.length + '): ' + luar.slice(0, 5).map((o) => o.x + ',' + o.y + ',' + o.z).join(' | '));

  /* ---------- BACKUP & RESTORE (aman data) ----------
     Regression yang dijaga di sini (dicek dari kode & index.html):
     · ekspor TIDAK boleh menulis PIN apa adanya
     · ada backup otomatis + pemulihan
     · Backup & Restore hanya untuk Admin
     · Staf Gudang tetap boleh ubah (pindah rak) tapi tidak boleh hapus */
  const storeSrc = fs.readFileSync(path.join(DIR, 'store.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(DIR, 'app.js'), 'utf8');
  ok(storeSrc.indexOf("pin: '***'") >= 0, 'ekspor menyensor PIN (users.pin -> ***)');
  ok(storeSrc.indexOf('function backupSimpan') >= 0, 'backupSimpan() ada');
  ok(storeSrc.indexOf('function backupAmbil') >= 0, 'backupAmbil() ada');
  ok(storeSrc.indexOf('function backupTerapkan') >= 0, 'backupTerapkan() ada');
  ok(storeSrc.indexOf('BATAS_BACKUP = 5') >= 0, 'rotasi backup dibatasi 5 salinan');
  /* backup otomatis harus dipanggil di perubahan besar */
  ['rakHapus', 'produkImpor', 'resetSemua', 'opnameTutup'].forEach((fn) => {
    const i = storeSrc.indexOf('function ' + fn);
    ok(i >= 0, 'fungsi ' + fn + ' ada');
    if (i >= 0) ok(storeSrc.slice(i, i + 400).indexOf('backupSimpan') >= 0, fn + ' membuat backup otomatis');
  });
  ok(appSrc.indexOf('bolehKelolaBackup') >= 0 || appSrc.indexOf("u.peran === 'Admin'") >= 0,
    'UI membatasi Backup & Restore ke Admin');
  ok(appSrc.indexOf("r.peran === 'Admin'") >= 0, 'cek peran memakai hakRingkas()');
  /* akses peran default: staf boleh ubah, tidak boleh hapus */
  ok(/'Staf Gudang':\s*\{[^}]*ubah: true[^}]*hapus: false/.test(storeSrc),
    'Staf Gudang: ubah=true, hapus=false (pindah rak tetap bisa)');

  /* ---------- ketuk kanvas -> isi rak (fitur utama) ---------- */
  const cv = S.renderer.domElement;
  ok(!!cv.__gkBind, 'kanvas ter-bind ketuk (pointerdown/up)');
  ok(!!cv._h && !!cv._h.pointerdown && !!cv._h.pointerup, 'handler pointerdown & pointerup terpasang');
  ok(typeof S3._pilihProduk === 'function', 'API _pilihProduk ada');
  ok(S.kub && S.kub.length > 0, 'kubus barang terdaftar: ' + (S.kub ? S.kub.length : 0));
  const ki = S.kub && S.kub[0] && S.kub[0].userData;
  ok(ki && ki.sku && ki.pid, 'kubus menyimpan sku + produk_id: ' + (ki ? ki.sku : '-'));

  const rakIsi = S.D.rak.filter((r) => Object.keys(S.D.isi[r.id] || {}).length > 0)[0];
  ok(!!rakIsi, 'ada rak berisi: ' + (rakIsi ? rakIsi.label : '-'));

  rayHook = (list) => (list === S.pick ? [{ object: { userData: { rakId: rakIsi.id } } }] : []);
  cv._h.pointerdown({ clientX: 100, clientY: 200, timeStamp: 500 });
  cv._h.pointerup({ clientX: 100, clientY: 200, timeStamp: 520 });
  ok(S.sel === rakIsi.id, 'KETUK rak -> S.sel terisi (' + S.sel + ')');
  ok(els.s3dTitle.textContent.indexOf(rakIsi.label) >= 0, 'panel judul = ' + els.s3dTitle.textContent);

  const baris = els.s3dBody.children.filter((e) => e.className === 'brg');
  ok(baris.length > 0, 'panel menampilkan ' + baris.length + ' baris barang (bisa diketuk)');
  const perRak = S.D.isi[rakIsi.id];
  let jmlItem = 0;
  Object.keys(perRak).forEach((lv) => { jmlItem += perRak[lv].length; });
  ok(baris.length === jmlItem, 'jumlah baris = jumlah item di rak (' + baris.length + ' vs ' + jmlItem + ')');

  /* ketuk satu barang di panel -> kubusnya disorot di 3D */
  const b0 = baris[0];
  const pid = b0.dataset.pid;
  S.garis = [];
  rayHook = () => [];
  if (els.s3dBody._h && els.s3dBody._h.click) {
    els.s3dBody._h.click({ target: { closest: (sel) => (sel === '.brg' ? b0 : null) } });
  }
  ok(S.giris === undefined && S.garis && S.garis.length > 0, 'barang diketuk -> ' + (S.garis ? S.garis.length : 0) + ' kubus disorot di 3D');
  ok(S.selKub === pid, 'produk terpilih dicatat: ' + S.selKub);

  /* REGRESSION 1: garis kawat sorot harus di posisi DUNIA yang sama dengan kubus.
     Kubus produk adalah anak group rak (posisi lokal) → kalau sorot memakai
     mesh.position mentah, garisnya "lari" ke tempat lain. */
  function dunia(m) {
    const v = { x: m.position.x, y: m.position.y, z: m.position.z };
    let p = m.parent, d = 0;
    while (p && d++ < 32) { v.x += p.position.x; v.y += p.position.y; v.z += p.position.z; p = p.parent; }
    return v;
  }
  const kub0 = S.kub.filter((m) => String(m.userData.pid) === String(pid))[0];
  if (kub0 && S.garis[0]) {
    /* Bandingkan DUNIA dengan DUNIA. Dulu yang dibandingkan dunia-vs-lokal
       (garis ada di scene), jadi begitu garis dipindah jadi saudara di group
       rak, perbandingan itu tidak berlaku lagi dan harus ikut diperbarui. */
    const kw = dunia(kub0), gw = dunia(S.garis[0]);
    const d = Math.abs(kw.x - gw.x) + Math.abs(kw.y - gw.y) + Math.abs(kw.z - gw.z);
    ok(d < 1e-6, 'sorot di posisi dunia yang sama dengan kubus (selisih ' + d.toFixed(6) + ')');
    /* ORIENTASI juga harus sama - inilah yang hilang kalau kotak kawat
       ditaruh di ruang dunia memakai ukuran lokal. */
    ok(Math.abs((S.garis[0].rotation || {}).y || 0) === 0,
      'kotak sorot mewarisi rotasi group rak, bukan rotasi sendiri');
    /* UJI INI DULUNYA MENYATAKAN KEBALIKAN ("harus di scene, bukan group rak")
       dan justru mengunci bug-nya: kotak kawat di ruang dunia memakai ukuran
       LOKAL, jadi begitu rak diputar 90° sumbu X/Z tertukar dan kotaknya
       melintang. Sekarang syaratnya: anak dari parent yang SAMA dengan kubus,
       supaya orientasi ikut rotasi group rak. */
    ok(S.garis[0].parent === kub0.parent,
      'sorot jadi anak group yang sama dengan kubus (ikut rotasi rak)');
    ok(S.garis[0].parent !== S.scene, 'sorot TIDAK lagi ditaruh langsung di scene');
    /* Kotak kawat harus sedikit lebih besar dari kubus di kedua sumbu. */
    ok(S.garis[0].scale.x > kub0.scale.x && S.garis[0].scale.z > kub0.scale.z,
      'kotak sorot sedikit lebih besar dari kubus produk');
  }

  /* REGRESSION 2: kotak sorot pada rak yang DIPUTAR harus ikut terputar.
     Bug yang dilaporkan user: "shadow box nya tidak ikut berputar sesuai rak".
     Kotak kawat lama ditaruh di ruang dunia dengan ukuran LOKAL, jadi begitu
     rak diputar 90° sumbu X dan Z-nya tertukar dan kotak melintang.
     Yang diuji di sini bukan cuma posisi, tapi ORIENTASI dunia keduanya. */
  const rotDunia = (m) => {
    let y = (m.rotation || {}).y || 0, p = m.parent, d = 0;
    while (p && d++ < 32) { y += (p.rotation || {}).y || 0; p = p.parent; }
    return y;
  };
  /*|rak| yang dipakai di uji sorot diputar 90° lewat tata */
  /* ambil rak dari scene yang benar-benar punya isi */
  const rakUji = (S.D.rak || []).filter((r) => S.kub.some((m) => m.userData.rak === r.id))[0];
  const nodeUji = rakUji && S.rak[rakUji.id] && S.rak[rakUji.id].group;
  ok(!!nodeUji, 'rak uji berisi produk tersedia di scene');
  if (nodeUji) {
    const rSorted = rakUji;
    nodeUji.rotation.y = Math.PI / 2;         /* simulasi rak diputar */
    S3._sorotProduk(rSorted.id, S.kub.filter((m) => m.userData.rak === rSorted.id)[0].userData.pid, '#f00');
    const kubRot = S.kub.filter((m) => m.userData.rak === rSorted.id)[0];
    if (kubRot && S.garis[0]) {
      ok(Math.abs(rotDunia(S.garis[0]) - rotDunia(kubRot)) < 1e-9,
        'kotak sorot berorientasi SAMA dengan kubus pada rak yang diputar');
      /* Lebar dunia harus tertukar: footprint yang diputar lebih tinggi dari
         lebarnya. Kalau tidak tertukar, kotaknya melintang. */
      const sx = Math.abs(Math.cos(rotDunia(kubRot))) * kubRot.scale.x + Math.abs(Math.sin(rotDunia(kubRot))) * kubRot.scale.z;
      const sz = Math.abs(Math.sin(rotDunia(kubRot))) * kubRot.scale.x + Math.abs(Math.cos(rotDunia(kubRot))) * kubRot.scale.z;
      ok(Math.abs(sx - sz) > 0.01,
        'footprint dunia benar-benar bertukar saat diputar (' + sx.toFixed(3) + ' × ' + sz.toFixed(3) + ')');
      const gx = Math.abs(Math.cos(rotDunia(S.garis[0]))) * S.garis[0].scale.x + Math.abs(Math.sin(rotDunia(S.garis[0]))) * S.garis[0].scale.z;
      const gz = Math.abs(Math.sin(rotDunia(S.garis[0]))) * S.garis[0].scale.x + Math.abs(Math.cos(rotDunia(S.garis[0]))) * S.garis[0].scale.z;
      /* Kotak kawat 0,05 lebih besar di SETIAP sumbu lokal. Setelah diputar,
         selisih itu harus tetap +0,05 di kedua sumbu DUNIA - kalau tidak,
         ukuran dunia-nya tertukar persis seperti bug yang dilaporkan. */
      ok(Math.abs((gx - sx) - 0.05) < 0.002 && Math.abs((gz - sz) - 0.05) < 0.002,
        'margin 0,05 tetap di kedua sumbu dunia (kubus ' + sx.toFixed(3) + ' × ' + sz.toFixed(3) +
        ' → sorot ' + gx.toFixed(3) + ' × ' + gz.toFixed(3) + ')');
    }
    nodeUji.rotation.y = 0;
  }

  /* REGRESSION 2: rebuild tidak boleh menumpuk objek lama di scene.
     build() hanya membuang S.root; rak / proxy pick / kerangka biru ditambah
     LANGSUNG ke S.scene → kalau tidak dilacak, objek lama tersisa dan
     "lari" ke posisi lama setiap kali pindah lokasi / bangun ulang.
     Catatan: stub THREE tidak punya .type, jadi jangan andalkan itu. */
  function anakScene() { return S.scene.children.length; }
  function proxyPick() { return S.scene.children.filter((c) => c.userData && c.userData.rakId != null).length; }
  const kids0 = (S3.bangunUlang(), anakScene());   /* rebuild hangat: buang sisa sementara */
  const pick0 = proxyPick();
  const punya0 = S.punya.length;
  /* 🔴 KONTRAK BERUBAH (disengaja): highlight sekarang SELAMAT dari build().
     Yang tetap dijaga adalah maksud aslinya — rebuild tidak boleh
     MENUMPUKkan mesh highlight yang menggantung. Count harus stabil,
     bukan nol. */
  const hitAwalRebuild = S.hit.length, garisAwalRebuild = S.garis.length;
  const anakSebelumRebuild = anakScene();
  S3.bangunUlang();
  S3.bangunUlang(); S3.bangunUlang();
  ok(anakScene() === kids0, 'scene tidak menumpuk setelah 3x rebuild (' + kids0 + ' -> ' + anakScene() + ')');
  ok(proxyPick() === pick0, 'proxy pick tidak duplikat (' + pick0 + ' -> ' + proxyPick() + ')');
  ok(proxyPick() === Object.keys(S.rak).length, 'jumlah proxy pick = jumlah rak (' + proxyPick() + '/' + Object.keys(S.rak).length + ')');
  ok(S.punya.length === punya0, 'daftar S.punya stabil (' + punya0 + ' -> ' + S.punya.length + ')');
  ok(S.hit.length === hitAwalRebuild && S.garis.length === garisAwalRebuild,
    'highlight stabil, tidak menumpuk setelah 3x rebuild (' + hitAwalRebuild + '/' + garisAwalRebuild +
    ' -> ' + S.hit.length + '/' + S.garis.length + ')');
  ok(anakScene() === anakSebelumRebuild,
    'jumlah anak scene tidak bertambah setelah 3x rebuild — tidak ada mesh highlight yatim (' +
    anakSebelumRebuild + ' -> ' + anakScene() + ')');

  /* kerangka biru (cari SKU) harus tepat di rak yangHolding SKU itu, lalu hilang saat rebuild */
  const cari = els.s3dCari;
  cari.value = S.D.produk[0].sku;
  cari._h.input({});
  const biru = S.hit[0];
  ok(!!biru, 'cari SKU -> kerangka biru muncul');
  if (biru) {
    const rakIni = S.D.rak.filter((r) => Math.abs(r._x - biru.position.x) < 1e-6 && Math.abs(r._z - biru.position.z) < 1e-6)[0];
    ok(!!rakIni, 'kerangka biru tepat di koordinat rak (' + biru.position.x.toFixed(2) + ',' + biru.position.z.toFixed(2) + ')');
    const H = S.rak[rakIni ? rakIni.id : ''];
    ok(H && Math.abs(biru.scale.y - (H.H + 0.12)) < 1e-6, 'tinggi kerangka = tinggi rak (' + biru.scale.y.toFixed(2) + ' vs ' + (H ? H.H + 0.12 : '-') + ')');
  }
  /* 🔴 KONTRAK BERUBA ( disengaja).
     Dulu: "kerangka biru hilang setelah rebuild" — highlight ikut lenyap.
     Sekarang: build() DIPASANG ULANG highlight yang sedang aktif, karena
     setiap GK.save() memicu build() dan tanpa itu hasil pencarian hilang
     sendiri tanpa ada yang berubah di layar.

     Assertion diganti, bukan dilonggarkan: yang dijaga sekarang justru
     LEBIH ketat — highlight harus dibangun ULANG di posisi yang BENAR,
     bukan sekadar "tidak ada", dan tidak boleh menumpuk tiap rebuild. */
  const biruSebelum = S.hit.length;
  S3.bangunUlang();
  ok(S.hit.length === biruSebelum, 'highlight dibangkitkan ulang, bukan menggandakan (' + biruSebelum + ' -> ' + S.hit.length + ')');
  const biruBaru = S.hit[0];
  ok(!!biruBaru, 'highlight masih ada setelah rebuild');
  if (biruBaru) {
    const rakUlang = S.D.rak.filter((r) => Math.abs(r._x - biruBaru.position.x) < 1e-6 && Math.abs(r._z - biruBaru.position.z) < 1e-6)[0];
    const rakAsli = S.D.rak.filter((r) => Math.abs(r._x - biru.position.x) < 1e-6 && Math.abs(r._z - biru.position.z) < 1e-6)[0];
    ok(!!rakUlang && !!rakAsli && rakUlang.id === rakAsli.id,
      'highlight rebuild berada di rak yang SAMA — bukan mesh yatim di posisi lama');
  }
  const hit1 = S.hit.length, garis1 = S.garis.length, pancar1 = (S.pancaran || []).length;
  S3.bangunUlang(); S3.bangunUlang();
  ok(S.hit.length === hit1 && S.garis.length === garis1 && (S.pancaran || []).length === pancar1,
    '3x rebuild tidak menumpuk highlight (' + hit1 + '/' + garis1 + '/' + pancar1 +
    ' -> ' + S.hit.length + '/' + S.garis.length + '/' + (S.pancaran || []).length + ')');

  /* ---------- tombol aksi rak (operasi dari 3D) ---------- */
  /* rebuild di atas mengosongkan panel → pilih rak lagi dulu */
  S3._showRak(rakIsi.id);
  const htmlPanel = els.s3dBody.innerHTML;
  const AKSI = ['pindah', 'level', 'masuk', 'keluar', 'opname', 'peta', 'retur'];
  AKSI.forEach((a) => {
    ok(htmlPanel.indexOf('data-aksi="' + a + '"') >= 0, 'tombol aksi tersedia: ' + a);
  });
  /* SETIAP data-aksi di panel harus punyapadanan di Scene3DOps.
     Dulu tombol "nav-pindah" tidak ada di PETA → klik diam-diam tidak
     melakukan apa pun, dan tidak ada error yang terlihat. */
  ok(Array.isArray(sandbox.Scene3DOps.aksi), 'Scene3DOps.aksi mendaftarkan daftar aksi');

  /* REGRESSION: dock scan harus punya target untuk SETIAP halaman yang punya
     kolom scan. Dulu dipakai id yang tidak pernah ada di index.html
     (#mskProduk, #trfScan, #petakanScan) → dock diam-diam tidak mengarah. */
  const fsIdx = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  const alurSrc = fs.readFileSync(path.join(DIR, 'alur.js'), 'utf8');
  const petaScan = (alurSrc.match(/var SCAN_TARGET = \{[\s\S]*?\};/) || [''])[0];
  const targets = (petaScan.match(/'#[\w]+'/g) || []).map((x) => x.slice(2, -1));
  ok(targets.length >= 8, 'SCAN_TARGET punya >= 8 halaman (' + targets.length + ')');
  targets.forEach((sel) => {
    const id = sel.replace(/^'#/, '').replace(/'$/, '');   /* "'#x'" -> "x" */
    ok(fsIdx.indexOf('id="' + id + '"') >= 0, 'target dock ' + sel + ' ada di index.html');
  });
  ['#masukRak', '#masukLevel', '#keluarRak', '#lvRak', '#lvTujuan'].forEach((sel) => {
    ok(fsIdx.indexOf('id="' + sel.slice(1) + '"') >= 0, 'target kapasitas "' + sel + '" ada di index.html');
  });
  AKSI.forEach((a) => {
    ok(sandbox.Scene3DOps.aksi.indexOf(a) >= 0, 'aksi "' + a + '" terdaftar di Scene3DOps');
  });
  /* "pindah" & "nav-opname" boleh ada sebagai alias (dipakai form/tombol lain),
     sisanya harus benar-benar dipakai panel agar tidak jadi kode mati. */
  const ALIAS = ['pindah', 'form-pindah', 'form-opname', 'nav-level', 'nav-peta', 'nav-opname'];
  const takDipakai = sandbox.Scene3DOps.aksi.filter((a) => AKSI.indexOf(a) < 0 && ALIAS.indexOf(a) < 0);
  ok(takDipakai.length === 0, 'tidak ada aksi yatim di Scene3DOps (' + takDipakai.join(',') + ')');
  ok(htmlPanel.indexOf('s3d-aksi') >= 0, 'baris aksi dibungkus .s3d-aksi');
  ok(typeof sandbox.Scene3DOps === 'object' && typeof sandbox.Scene3DOps.buka === 'function', 'scene3d-ops termuat & punya .buka()');
  /* klik tombol aksi harus memanggil Scene3DOps.buka(aksi, rakId) */
  let dipanggil = null;
  const asli = sandbox.Scene3DOps.buka;
  sandbox.Scene3DOps.buka = function (a, r) { dipanggil = [a, r]; return asli.call(this, a, r); };
  let stopDipanggil = false;
  els.s3dBody._h.click({
    stopPropagation() { stopDipanggil = true; },
    target: { closest: (sel) => (sel === '[data-aksi]' ? { getAttribute: (k) => (k === 'data-aksi' ? 'pindah' : 'R1') } : null) }
  });
  ok(stopDipanggil, 'klik tombol aksi menghentikan event (tidak trigger sorot barang)');
  ok(dipanggil && dipanggil[0] === 'pindah' && dipanggil[1] === 'R1', 'klik tombol aksi -> Scene3DOps.buka("pindah", rakId)');
  sandbox.Scene3DOps.buka = asli;
  /* REGRESSION: tombol "↔ Pindah" di 3D harus membuka POPUP di 3D, bukan
     melompat ke halaman menu — sama seperti Masuk/Keluar/Level.
     Dulu tombolnya data-aksi="nav-pindah" -> navKe('pindah') -> pindahPage,
     jadi orang harus balik ke menu untuk mengisi form. */
  let halaman = null;
  sandbox.pindahPage = function (h) { halaman = h; };
  const popupPindah = (function () {
    const modalLama = sandbox.modal;
    let judul = null;
    sandbox.modal = function (j) { judul = j; };
    sandbox.Scene3DOps.buka('pindah', rakIsi.id, null);
    sandbox.modal = modalLama;
    return judul;
  })();
  ok(popupPindah !== null, 'tombol Pindah -> popup di 3D (bukan pindahPage). dapat ' + popupPindah);
  ok(halaman === null, 'tombol Pindah TIDAK melompat ke halaman menu');
  const fsPindah = fs.readFileSync(path.join(DIR, 'scene3d.js'), 'utf8');
  ok(fsPindah.indexOf('data-aksi="pindah"') >= 0, 'tombol rak memakai data-aksi="pindah" (popup)');
  ok(fsPindah.indexOf('data-aksi="nav-pindah"') < 0, 'tidak ada lagi data-aksi="nav-pindah" di tombol rak');
  /* level tujuan saat pindah */
  ok(sandbox.Scene3DOps.aksi.indexOf('pindah') >= 0, 'aksi "pindah" terdaftar (membuka popup)');
  halaman = null;
  sandbox.Scene3DOps.buka('peta', rakIsi.id);
  ok(halaman === 'peta', 'tombol peta -> pindahPage("peta") (dapat "' + halaman + '")');
  /* aksi tak dikenal harus memberi tahu, bukan diam */
  ok(sandbox.Scene3DOps.buka('aksi-ngawur', rakIsi.id) === false, 'aksi tak dikenal mengembalikan false');

  /* SEMUA form operasi harus bisa dibuka tanpa error.
     Stub setTimeout sekarang jalan sinkron, jadi ReferenceError / handler yang
     gagal attach AKAN ketangkap di sini (dulu lolos karena timer tak pernah dipanggil). */
  doc.body.innerHTML = '';
  const butuh = { pindah: 's3dPD', level: 's3dLF', masuk: 's3dIL', keluar: 's3dXQ' };
  Object.keys(butuh).forEach((aksi) => {
    fatal = null;
    const okBuka = sandbox.Scene3DOps.buka(aksi, rakIsi.id);
    ok(okBuka === true, 'form operasi terbuka: ' + aksi);
    ok(!!doc.getElementById(butuh[aksi]), 'form ' + aksi + ' punya field ' + butuh[aksi]);
    ok(!fatal, 'form ' + aksi + ' tanpa error di callback' + (fatal ? ' → ' + fatal.message : ''));
  });
  /* "Dari level" hanya boleh berisi level tempat barang benar-benar ada */
  sandbox.Scene3DOps.buka('level', rakIsi.id);
  const lvBarang = [];
  Object.keys(S.D.isi[rakIsi.id] || {}).forEach((l) => {
    if ((S.D.isi[rakIsi.id][l] || []).some((p) => String(p.produk_id) === String(pid))) lvBarang.push(String(l));
  });
  const elLF = doc.getElementById('s3dLF');
  /* stub: <select> di-set lewat innerHTML, jadi option dibaca dari HTML, bukan el.options */
  const opsiDari = (id) => {
    const el = doc.getElementById(id);
    const h = (el && el.innerHTML) || '';
    const out = []; let mm; const re = /<option value="([^"]*)"/g;
    while ((mm = re.exec(h))) out.push(mm[1]);
    return out;
  };
  const opsiLF = opsiDari('s3dLF');
  ok(opsiLF.join(',') === lvBarang.join(','),
    'opsi "Dari level" = level yang benar-benar berisi barang (' + opsiLF.join(',') + ' vs ' + lvBarang.join(',') + ')');
  const opsiLT = opsiDari('s3dLT');
  ok(opsiLT.length > 0 && opsiLT.indexOf(opsiLF[0]) === -1,
    'opsi "Ke level" tidak memuat level asal (' + opsiLT.join(',') + ')');

  /* ---------- OPNAME dari 3D ---------- */
  /* status sesi di store = 'Berjalan' (kapital). Kalau scene3d memakai huruf
     kecil, sesi tidak pernah ditemukan dan semua test tetap hijau — jadi ini dicek. */
  fatal = null;
  ok(GK._sesiOpname.length === 0, 'awal: belum ada sesi opname');
  sandbox.Scene3DOps.buka('opname', rakIsi.id);
  ok(!!doc.getElementById('s3dUtama'), 'opname tanpa sesi -> tombol "Mulai Sesi" ditawarkan');
  ok(/Mulai Sesi/.test(els.modalBody.innerHTML), 'modal menawarkan mulai sesi bercakupan rak');
  const rakLabel = S.D.rak.filter((r) => r.id === rakIsi.id)[0].kode;
  /* modal menawarkan 3 cakupan: zona / rak ini / semua lokasi */
  ok(/data-cak="zona"/.test(els.modalBody.innerHTML), 'opsi cakupan: zona tersedia');
  ok(/data-cak="rak"/.test(els.modalBody.innerHTML), 'opsi cakupan: rak ini tersedia');
  ok(/data-cak="semua"/.test(els.modalBody.innerHTML), 'opsi cakupan: semua lokasi tersedia');
  const btnRak = dokCak.filter((b) => b.getAttribute('data-cak') === 'rak')[0];
  ok(btnRak && btnRak.classList.contains('aktif'), 'cakupan default = rak ini');
  /* starting the session must record cakupan + cakupan_id */
  fatal = null;
  dokCak.filter((b) => b.getAttribute('data-cak') === 'zona')[0].onclick();
  doc.getElementById('s3dUtama').onclick();

  ok(GK._sesiOpname.length === 1, 'sesi opname dibuat dari 3D (cakupan zona)');
  ok(GK._sesiOpname[0].cakupan.indexOf('Zona') === 0 && GK._sesiOpname[0].cakupan_id,
    'sesi bercakupan zona: ' + GK._sesiOpname[0].cakupan);
  ok(/Layar Hitung/.test(els.modalBody.innerHTML), 'setelah mulai -> tombol "Layar Hitung" muncul');
  ok(/opname\.\.\./.test('') || els.modalBody.innerHTML.indexOf('+1') >= 0, 'daftar barang punya tombol +1');

  /* +1 harus tercatat di store yang SAMA dengan yang dibaca menu */
  const pidOm = String(pid);
  const perOm = S.D.isi[rakIsi.id] || {};
  const lvKeys = Object.keys(perOm);
  const lvOm = Number(lvKeys.filter((l) => (perOm[l] || []).some((p) => String(p.produk_id) === pidOm))[0] || lvKeys[0]) || 0;
  const sysOm = (function () {
    const per = S.D.isi[rakIsi.id] || {}; let t = 0;
    Object.keys(per).forEach((l) => per[l].forEach((p) => { if (String(p.produk_id) === pidOm) t += p.qty; }));
    return t;
  })();
  /* ambil slot produk itu di level tsb (pakai level yang benar-benar ada) */
  const slOm = ((perOm[lvOm] || []).filter((p) => String(p.produk_id) === pidOm)[0] || {}).slot || '';
  GK.opnameItemTambahSatu(GK._sesiOpname[0].id, pidOm, rakIsi.id, sysOm, 'Dari 3D', lvOm, slOm);
  const itOm = GK.opnameItem(GK._sesiOpname[0].id).filter((x) => x.produk_id === pidOm && x.rak_id === rakIsi.id)[0];
  ok(!!itOm && itOm.qty_fisik === 1 && itOm.qty_sistem === sysOm, '+1 tercatat: fisik ' + (itOm ? itOm.qty_fisik : '-') + '/' + sysOm);
  ok(itOm && Number(itOm.level) === lvOm && (itOm.slot || '') === slOm,
    '+1 menyimpan level & kotak (' + (itOm ? itOm.level + '/' + (itOm.slot || '-') : '-') + ' vs ' + lvOm + '/' + slOm + ')');
  GK.opnameItemTambahSatu(GK._sesiOpname[0].id, pidOm, rakIsi.id, sysOm, 'Dari 3D', lvOm, slOm);
  const itOm2 = GK.opnameItem(GK._sesiOpname[0].id).filter((x) => x.produk_id === pidOm && x.rak_id === rakIsi.id);
  ok(itOm2.length === 1 && itOm2[0].qty_fisik === 2,
    '+1 kedua pada level sama menambah baris yang sama (' + itOm2.length + ' baris, fisik ' + (itOm2[0] ? itOm2[0].qty_fisik : '-') + ')');

  /* scene harus ikut membaca sesi opname */
  S3.perbarui();
  ok(!!S.omSesi && S.omSesi.id === GK._sesiOpname[0].id, 'scene membaca sesi opname yang berjalan');
  ok(S.omItem.length === GK._itemOpname.length, 'scene punya salinan item opname (' + S.omItem.length + ')');
  const kubOm = S.kub.filter((m) => m.userData.rak === rakIsi.id && String(m.userData.pid) === pidOm)[0];
  ok(kubOm && kubOm.userData.om === -1, 'kubus barang ditandai selisih (om=' + (kubOm ? kubOm.userData.om : '-') + ')');
  const kubLain = S.kub.filter((m) => String(m.userData.om) === '0')[0];
  ok(!!kubLain, 'kubus lain ditandai belum dihitung');
  S3._showRak(rakIsi.id);
  ok(els.s3dBody.innerHTML.indexOf('s3dOtomatis') >= 0, 'panel rak menampilkan baris status opname');
  ok(els.s3dBody.innerHTML.indexOf('omt ') >= 0, 'daftar barang menampilkan badge fisik opname');
  GK._sesiOpname = []; GK._itemOpname = [];
  doc.body.innerHTML = '';
  doc.body.innerHTML = '';

  /* ---------- sinkron menu -> 3D ---------- */
  ok(typeof S3.perbarui === 'function', 'API perbarui() ada (dipakai setelah operasi & dari menu)');
  ok(typeof S3.fokus === 'function', 'API fokus(rakId) ada (menu Peta -> 3D)');
  /* kamera harus TETAP saat perbarui (tidak melompat) */
  S.camera.position.set(77, 33, 21);
  if (S.controls) S.controls.target.set(4, 2, -3);
  const camX = S.camera.position.x, camY = S.camera.position.y, camZ = S.camera.position.z;
  const anakAwal = anakScene();
  const rakAwal = Object.keys(S.rak).length;
  S3.perbarui();
  ok(S.camera.position.x === camX && S.camera.position.y === camY && S.camera.position.z === camZ,
    'perbarui() menjaga posisi kamera');
  ok(anakScene() === anakAwal, 'perbarui() tidak menumpuk scene (' + anakAwal + ' -> ' + anakScene() + ')');
  ok(Object.keys(S.rak).length === rakAwal, 'perbarui() menjaga jumlah rak');
  ok(S.ok === true, 'perbarui() tidak merusak status scene');

  /* ---------- ketuk 2x -> kamera mendekat */
  rayHook = (list) => (list === S.pick ? [{ object: { userData: { rakId: rakIsi.id } } }] : []);
  /* geser kamera jauh dulu supaya perubahan posisi terlihat jelas */
  S.camera.position.set(50, 50, 50);
  const cam0 = S.camera.position.x;
  cv._h.pointerdown({ clientX: 100, clientY: 200, timeStamp: 2000 });
  cv._h.pointerup({ clientX: 100, clientY: 200, timeStamp: 2020 });
  cv._h.pointerdown({ clientX: 100, clientY: 200, timeStamp: 2300 });
  cv._h.pointerup({ clientX: 100, clientY: 200, timeStamp: 2320 });
  ok(S.camera.position.x !== cam0, 'ketuk 2x -> kamera mendekat rak');

  /* geser (drag) bukan ketuk */
  rayHook = () => [];
  S.sel = null;
  cv._h.pointerdown({ clientX: 100, clientY: 200, timeStamp: 3000 });
  cv._h.pointerup({ clientX: 300, clientY: 500, timeStamp: 3100 });
  ok(S.sel === null, 'drag kamera tidak dianggap ketuk');
  rayHook = null;

  /* ---------- PERFORMA: tidak render saat halaman disembunyikan ---------- */
  const callsSebelum = renderCalls;
  doc.hidden = true;
  if (sandbox.__rafCb) sandbox.__rafCb()(clock + 16);
  ok(renderCalls === callsSebelum, 'halaman disembunyikan -> TIDAK render (hemat baterai)');
  doc.hidden = false;
  pumpRaf2(3);
  ok(renderCalls > callsSebelum, 'halaman terlihat lagi -> render lanjut');

  function pumpRaf2(n) { for (let i = 0; i < (n || 3); i++) { const cb = sandbox.__rafCb(); if (!cb) break; clock += 16; cb(clock); } }

  /* ---------- loop ---------- */
  S3.tutup();
  ok(S.aktif === false, 'tutup() menghentikan scene');
  ok(sandbox.document.body.classList.contains('mode-3d') === false, 'body.mode-3d dilepas');

  S3.buka();
  ok(S.aktif === true, 'buka() lagi → aktif');
  /* pompa rAF manual (stub hanya menyimpan callback, tidak memanggil sendiri) */
  function pumpRaf(n) { for (let i = 0; i < (n || 3); i++) { const cb = sandbox.__rafCb(); if (!cb) break; cb(); } }
  pumpRaf(5);
  ok(renderCalls > 0, 'render dipanggil ' + renderCalls + 'x lewat rAF');
  /* jaring pengaman: rAF mati → setInterval harus rescuing */
  clock += 900;                                    /* simulasikan WebView membekukan >450ms */
  const before = renderCalls;
  const iv = ivals.filter(x => x && !x.dead && x.ms === 120).pop();
  ok(!!iv, 'interval pengaman 120ms terdaftar');
  if (iv) iv.fn();
  ok(renderCalls > before, 'jaring pengaman setInterval tetap merender (' + before + '→' + renderCalls + ')');
  S3.tutup();

  /* ============================================================
     UJI FORM 3D: level yang dipilih user tidak boleh ditimpa, dan
     pencarian harus jalan lewat NAMA produk (bukan cuma SKU/barcode).

     Laporan user:
       "Level Asal sudah terisi dikolom kok kenapa sistem baca tetap pilih
        level asal dulu"
       "Di kolom pencariannya jangan hanya SKU atau barcode, tambahkan juga
        pencarian berdasarkan nama produk"
     ============================================================ */
  {
    const Ops = sandbox.Scene3DOps;

    /* <select> yang FEDUH dengan browser: memasang <option> baru ME-RESET
       value ke option pertama \u2014 justru itulah yang membuat bug lama muncul.
       Stub bawaan test tidak begitu, jadi harus dibuat sendiri di sini. */
    const mkSelect = (id, html) => {
      const el = mkEl('select');
      el.id = id;
      Object.defineProperty(el, 'options', {
        get() { return el._opsiCache || []; }
      });
      /* pasang <option> baru harus Me-RESET value ke option pertama —
         itulah perilaku browser sungguhan, dan justru itu yang membuat bug
         lama muncul. Stub harus menirunya, kalau tidak test jadi lolos
         tanpa menguji apa pun. */
      /* Tiap kali <option> diganti, value ME-RESET ke option pertama —
         itulah perilaku browser sungguhan. Stub harus menirunya, kalau tidak
         "pilihan user tertimpa" tidak akan pernah terdeteksi. */
      const htmlAsli = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el) || {}, 'innerHTML');
      Object.defineProperty(el, 'innerHTML', {
        get() { return el._html; },
        set(v) {
          el._html = String(v);
          const out = []; let m;
          const re = /<option value="([^"]*)"/g;
          while ((m = re.exec(el._html))) out.push({ value: m[1] });
          el._opsiCache = out;
          el.value = out.length ? out[0].value : '';
        }
      });
      el.innerHTML = html;
      return el;
    };
    const Opsi = (id) => Array.prototype.map.call(els[id].options, (o) => o.value);
    const mock = 'ORI';
    if (!els['_mockIzi']) els['_mockIzi'] = mkEl('div');
    const SAFER = function (html) { return html; };

    /* ---------- A. Level Asal tidak boleh loncat balik ---------- */
    /* PENTING: id produk harus NYATA dari data uji. Kalau tidak,
       levelProduk() tidak mencari apa-apa dan <select> kosong — testnya jadi
       tidak menguji apa pun (itu bukan berarti kodenya benar). */
    const rakUji = (S.D.rak || []).filter((r) =>
      Object.keys(S.D.isi[r.id] || {}).length > 0)[0];
    ok(!!rakUji, 'rak uji berisi barang tersedia untuk uji level');
    if (rakUji) {
      const isi = S.D.isi[rakUji.id];
      const lvAwal = Object.keys(isi);
      const pid0 = (isi[lvAwal[0]] || [])[0].produk_id;
      /* produk uji harus ada di DUA level supaya kasus "pilihan user loncat
         ke level pertama" benar-benar bisa terjadi. */
      if (!lvAwal.some((v) => Number(v) !== Number(lvAwal[0]))) {
        const lvLain = String(Number(lvAwal[0]) + 1);
        isi[lvLain] = isi[lvLain] || [];
        isi[lvLain].push({ produk_id: pid0, sku: (isi[lvAwal[0]] || [])[0].sku, qty: 5 });
      }
      const semuaLv = Object.keys(isi).sort((x, y) => Number(x) - Number(y));
      const lv2 = semuaLv[1];
      ok(!!lv2, 'produk uji ada di 2 level (' + semuaLv.join(',') + ')');

      els['s3dL1'] = mkSelect('s3dL1', '<option value="' + pid0 + '">barang uji</option>');
      els['s3dLF'] = mkSelect('s3dLF',
        '<option value="1">L1</option><option value="' + lv2 + '">L' + lv2 + '</option>');
      els['s3dLT'] = mkSelect('s3dLT',
        '<option value="1">L1</option><option value="' + (Number(lv2) + 1) + '">L' + (Number(lv2) + 1) + '</option>');

      Ops._ujiSamakanLevel && Ops._ujiSamakanLevel(rakUji.id);   /* WAJIB ada rakId */
      ok(Opsi('s3dLF').length === 2 && Opsi('s3dLF').indexOf(String(lv2)) >= 0,
        'opsi "Dari level" hanya berisi level yang benar-benar berisi (' + Opsi('s3dLF').join(',') + ')');

      /* user memilih Level Asal = level kedua */
      els['s3dLF'].value = String(lv2);
      ok(els['s3dLF'].value === String(lv2), 'prasyarat: user sudah memilih L' + lv2);

      /* samakanLevel dipanggil LAGI (dalam app nyata dipanggil 3x:
         saat mount, setelah scan, dan saat pil.pid) */
      Ops._ujiSamakanLevel && Ops._ujiSamakanLevel(rakUji.id);   /* WAJIB ada rakId */
      ok(els['s3dLF'].value === '2',
        'Level Asal TETAP L' + lv2 + ' setelah samakanLevel dipanggil ulang (dari: ' + els['s3dLF'].value + ')');

      Ops._ujiSamakanLevel && Ops._ujiSamakanLevel(rakUji.id);   /* WAJIB ada rakId */
      Ops._ujiSamakanLevel && Ops._ujiSamakanLevel(rakUji.id);   /* WAJIB ada rakId */
      ok(els['s3dLF'].value === '2',
        'Level Asal TETAP L' + lv2 + ' setelah 4x panggilan berturut-turut (dari: ' + els['s3dLF'].value + ')');

      /* listener change tidak boleh menumpuk tiap panggilan */
      const n0 = (els['s3dL1']._ha || {}).change ? els['s3dL1']._ha.change.length : 0;
      Ops._ujiSamakanLevel && Ops._ujiSamakanLevel(rakUji.id);   /* WAJIB ada rakId */
      Ops._ujiSamakanLevel && Ops._ujiSamakanLevel(rakUji.id);   /* WAJIB ada rakId */
      const n1 = (els['s3dL1']._ha || {}).change ? els['s3dL1']._ha.change.length : 0;
      ok(n1 === n0, 'listener change tidak menumpuk (' + n0 + ' \u2192 ' + n1 + ')');

      /* isiOpsiLevel: kalau level lama tidak ada lagi, baru boleh pindah */
      const htmlOK = '<option value="1">L1</option><option value="3">L3</option>';
      els['s3dLF'].value = '3';
      Ops._ujiIsiOpsiLevel && Ops._ujiIsiOpsiLevel(els['s3dLF'], htmlOK);
      ok(els['s3dLF'].value === '3', 'isiOpsiLevel memulihkan pilihan yang masih valid');
      Ops._ujiIsiOpsiLevel && Ops._ujiIsiOpsiLevel(els['s3dLF'], htmlOK);
      Ops._ujiIsiOpsiLevel && Ops._ujiIsiOpsiLevel(els['s3dLF'], htmlOK);
      ok(els['s3dLF'].value === '3', 'nilai bertahan walau html identik dipasang ulang');
      Ops._ujiIsiOpsiLevel && Ops._ujiIsiOpsiLevel(els['s3dLF'], '<option value="7">L7</option>');
      ok(els['s3dLF'].value === '7',
        'kalau level lama hilang, barulah pindah ke pilihan pertama yang tersedia');
    }

    /* ---------- B. pencarian by NAMA / VARIAN ---------- */
    produk.push({ id: 'PN1', sku: 'INX9001-1', nama: 'Battery iPhone 13', varian: 'LF PP', kategori: 'BAT' });
    produk.push({ id: 'PN2', sku: 'INX9002-3', nama: 'LCD iPhone 11 Pro Max', varian: 'OG', kategori: 'LCD' });
    produk.push({ id: 'PN3', sku: 'INX9003-6', nama: 'LCD iPhone 12', varian: 'BPT', kategori: 'LCD', barcode: '8991234' });

    const cari = (t) => (Ops._ujiCariProduk ? Ops._ujiCariProduk(t).map((x) => x.sku) : []);
    ok(cari('INX9001-1').indexOf('INX9001-1') >= 0, 'cari: SKU persis tetap jalan');
    ok(cari('8991234').indexOf('INX9003-6') >= 0, 'cari: barcode persis jalan');
    ok(cari('battery').indexOf('INX9001-1') >= 0, 'cari: NAMA produk huruf kecil ketemu');
    ok(cari('Battery').indexOf('INX9001-1') >= 0, 'cari: NAMA produk huruf besar juga ketemu');
    ok(cari('lcd iphone 11').indexOf('INX9002-3') >= 0, 'cari: sebagian NAMA ("lcd iphone 11") ketemu');
    ok(cari('iphone 12').indexOf('INX9003-6') >= 0, 'cari: sebagian NAMA ("iphone 12") ketemu');
    ok(cari('BPT').indexOf('INX9003-6') >= 0, 'cari: VARIAN (BPT) ketemu');
    ok(cari('BAT').indexOf('INX9001-1') >= 0, 'cari: kategori (BAT) ketemu');
    ok(cari('lcd').length >= 2, 'cari: satu kata kunci \u2192 semua produk cocok (' + cari('lcd').length + ')');
    ok(cari('zzzzzz').length === 0, 'cari: tidak ada \u2192 daftar kosong');
    ok(cari('').length === 0, 'cari: teks kosong \u2192 tidak mencari');
    /* ranking: SKU persis harus di atas hasil "muncul di field lain" */
    const rank = (Ops._ujiCariProduk ? Ops._ujiCariProduk('INX9001-1') : []);
    ok(rank.length && rank[0].sku === 'INX9001-1', 'cari: hasil teratas adalah kecocokan paling kuat');

    /* ---------- C. saring dropdown Barang ---------- */
    els['s3dXP'] = mkSelect('s3dXP', '<option value="PN9">produk lama</option>');
    const satu = Ops._ujiSaringOpsiBarang && Ops._ujiSaringOpsiBarang('s3dXP', [
      { id: 'PN1', sku: 'INX9001-1', nama: 'Battery iPhone 13', varian: 'LF PP' }
    ]);
    ok(els['s3dXP'].options.length === 1 && els['s3dXP'].options[0].value === 'PN1',
      'saring: dropdown Barang mengikuti pencarian');
    ok(satu && satu.id === 'PN1', 'saring: hasil tunggal dikembalikan untuk auto-pilih');
    const banyak = Ops._ujiSaringOpsiBarang && Ops._ujiSaringOpsiBarang('s3dXP', [
      { id: 'PN2', sku: 'INX9002-3', nama: 'LCD iPhone 11', varian: 'OG' },
      { id: 'PN3', sku: 'INX9003-6', nama: 'LCD iPhone 12', varian: 'BPT' }
    ]);
    ok(!banyak, 'saring: lebih dari satu hasil \u2192 tidak auto-pilih (user memilih sendiri)');
    ok(els['s3dXP'].options.length === 2, 'saring: 2 pilihan ditampilkan');
    Ops._ujiSaringOpsiBarang && Ops._ujiSaringOpsiBarang('s3dXP', []);
    ok(els['s3dXP'].options.length === 1 && els['s3dXP'].options[0].value === '',
      'saring: tidak ada cocok \u2192 dropdown dikosongkan, bukan diisi produk lama');
  }

  /* ============================================================
     UJI: papan (logo + riwayat) tidak boleh TENANAM DI DALAM dinding.
     Dinding belakang = blok BoxGeometry(1,1,1) berpusat di zBelakang, jadi
     bloknya membentang zBelakang-0.5 .. zBelakang+0.5. Papan pernah
     diletakkan di zBelakang+0.04..0.16 — di DALAM blok itu, jadi tidak
     pernah terlihat meski ada di scene.
     Uji geometrik (THREE.Box3) dijalankan di browser karena stub THREE di
     file ini tidak punya bounding box; di sini cukup penjaga teks supaya
     penempatan yang sama tidak balik lagi tanpa terlihat.
     ============================================================ */
  {
    const polos = fs.readFileSync(__dirname + '/scene3d.js', 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    const salah = polos.match(/zBelakang\s*\+\s*0\.(?!5\b)\d+/g) || [];
    ok(salah.length === 0,
      'tidak ada penempatan di zBelakang + desimal kecil (harus lewat zPapan)' +
      (salah.length ? ' — ditemukan: ' + salah.join(', ') : ''));
    ok(/mukaDinding\s*=\s*zBelakang\s*\+\s*0\.5/.test(polos),
      'mukaDinding dihitung dari muka dinding (zBelakang + 0.5), bukan pusatnya');
    const titik = polos.match(/zPapan\s*\+\s*0\.\d+/g) || [];
    ok(titik.length >= 7, 'papan memakai zPapan (' + titik.length + ' titik)');

    /* Papan riwayat punya DUA mode penempatan: menyamping logo (ruang lebar)
       atau di dinding samping kiri/kanan (ruang kecil). Kalau mode kedua
       dihapus, papan dipaksa ke tengah dinding belakang dan MENIMPA logo —
       persis keluhan user "jadi ketimpa". */
    ok(/muatDiSampingLogo/.test(polos), 'logika pilihan mode papan riwayat ada');
    ok(/samping-logo/.test(polos) && /dinding-samping/.test(polos),
      'kedua mode penempatan papan riwayat ada (samping logo / dinding samping)');
    ok(!/if \(def\.x - sisiPapan/.test(polos),
      'guard lama "kalau keluar dinding ↔ return" sudah dihapus (papan tak hilang diam-diam)');
  }
}

/* ---------- hasil ---------- */
console.log(LOG.join('\n'));
console.log('\nRINGKASAN: mesh=' + meshCalls + ' sprite=' + spriteCalls + ' instanced=' + instCalls + ' render=' + renderCalls);
if (errs.length) { console.log('\n❌ GAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\n✅ SEMUA UJI LULUS');