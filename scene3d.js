/* ============================================================
   GudangKu by iNOX — scene3d.js
   Tampilan 3D (webview) gudang — mode SIANG HARI
   Data diambil LANGSUNG dari store (GK), bukan file JSON.
   Skema: lokasi → zona → rak → level(1..level_count, L1 paling bawah) → slot
   ============================================================ */
(function () {
  'use strict';

  /* ---------- palet langit per jam (6..18) ---------- */
  function C(hex) { return hex; }
  var STOP = [
    { h: 6,  sky: '#1f5f9c', hor: '#e8d9c4', dir: '#ffe9c8', dirI: 0.52, amb: '#5d7f9e', ambI: 0.26, hemiS: '#c6dcf2', hemiG: '#9b9082', hemiI: 0.34, fog: '#dcd3c8', exp: 1.0 },
    { h: 10, sky: '#3f9ade', hor: '#cfe6f6', dir: '#fff6e2', dirI: 0.82, amb: '#9ec2e6', ambI: 0.30, hemiS: '#dcf0ff', hemiG: '#b9b1a4', hemiI: 0.44, fog: '#cfe2f0', exp: 0.98 },
    { h: 13, sky: '#59b0e8', hor: '#dceffb', dir: '#fffaf0', dirI: 0.90, amb: '#b3d3f0', ambI: 0.33, hemiS: '#e6f5ff', hemiG: '#c0b8ab', hemiI: 0.50, fog: '#d5e8f5', exp: 0.97 },
    { h: 16, sky: '#4a9fd6', hor: '#e6dcc8', dir: '#ffeccb', dirI: 0.72, amb: '#9dbddb', ambI: 0.30, hemiS: '#d5e9f8', hemiG: '#b6ad9f', hemiI: 0.42, fog: '#ded6c8', exp: 0.99 },
    { h: 18, sky: '#2a5f96', hor: '#f0d3b4', dir: '#ffd9b0', dirI: 0.50, amb: '#67839f', ambI: 0.26, hemiS: '#c4dcf0', hemiG: '#9d9183', hemiI: 0.33, fog: '#d9cfc4', exp: 1.01 }
  ];
  function hex2rgb(h) {
    h = h.replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function rgb2hex(r) {
    return '#' + r.map(function (v) {
      var x = Math.max(0, Math.min(255, Math.round(v)));
      return (x < 16 ? '0' : '') + x.toString(16);
    }).join('');
  }
  function mix(a, b, t) {
    var x = hex2rgb(a), y = hex2rgb(b), o = [];
    for (var i = 0; i < 3; i++) o.push(x[i] + (y[i] - x[i]) * t);
    return rgb2hex(o);
  }
  function palet(jam) {
    var j = Math.max(6, Math.min(18, Number(jam) || 13)), i = 0;
    while (i < STOP.length - 2 && j > STOP[i + 1].h) i++;
    var a = STOP[i], b = STOP[i + 1];
    var t = (j - a.h) / ((b.h - a.h) || 1);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return {
      sky: mix(a.sky, b.sky, t),
      hor: mix(a.hor, b.hor, t),
      dir: mix(a.dir, b.dir, t),
      dirI: a.dirI + (b.dirI - a.dirI) * t,
      amb: mix(a.amb, b.amb, t),
      ambI: a.ambI + (b.ambI - a.ambI) * t,
      hemiS: mix(a.hemiS, b.hemiS, t),
      hemiG: mix(a.hemiG, b.hemiG, t),
      hemiI: a.hemiI + (b.hemiI - a.hemiI) * t,
      fog: mix(a.fog, b.fog, t),
      exp: a.exp + (b.exp - a.exp) * t
    };
  }

  /* ---------- state ---------- */
  var S = {
    ok: false, gagal: null, aktif: false, running: false,
    renderer: null, scene: null, camera: null, controls: null, root: null,
    D: null, rak: {}, pick: [], hit: [], hitKub: [], kub: [], garis: [], punya: [],
    omSesi: null, omItem: [], omZona: [], pixelRatio: 1.5, fps: 0, jeda: false, fpsDipantau: false,
    sel: null, fokus: null, sigDetail: '', terbang: null, cariPid: null, bukaLv: null, cariIdx: 0, lok: [], pilih: null, kunci: false, filterZona: null, labels: true, onlyFilled: false, jam: 13,
    sun: null, amb: null, hemi: null,
    lastW: 0, lastH: 0, last: 0, lastT: 0, tick: null, dog: null
  };

  var ZONE_COL = { A: '#2d8fd5', B: '#22a06b', C: '#e0872a', D: '#8b5cd6' };
  var ZONE_FALLBACK = ['#2d8fd5', '#22a06b', '#e0872a', '#8b5cd6', '#d1435b', '#0f8f9c', '#7a7f2a', '#4a5b8c'];
  var KAT_COL = { SPAREPART: '#f0821e', ACCESORIS: '#63b83a', AKSESORIS: '#63b83a', LCD: '#2f7fd1', BATTERY: '#c94f2e' };
  function zonaWarna(kode, i) { return ZONE_COL[kode] || ZONE_FALLBACK[i % ZONE_FALLBACK.length]; }
  function katWarna(k) { return KAT_COL[k] || '#f0821e'; }

  /* Status opname untuk satu (rak, produk) di scene yang sedang dibangun.
     1 = cocok, -1 = selisih, 0 = belum dihitung, null = tidak ada sesi.
     CATATAN: status sesi di store adalah 'Berjalan' (kapital B). */
  /* slot (kotak) milik satu produk pada level tertentu — untuk mencocokkan opname */
  function slotProduk(isi, pid) {
    for (var i = 0; i < isi.length; i++) if (isi[i].produk_id === pid) return isi[i].slot || '';
    return '';
  }

  function statusOpname(rakId, pid, lv, sl) {
    if (!S.omSesi) return null;
    var l = Number(lv) || 0, s = sl || '', it = null;
    for (var i = 0; i < S.omItem.length; i++) {
      var x = S.omItem[i];
      if (x.rak_id === rakId && x.produk_id === pid &&
        (Number(x.level) || 0) === l && (x.slot || '') === s) { it = x; break; }
    }
    if (!it) return 0;
    return Number(it.qty_fisik) === Number(it.qty_sistem) ? 1 : -1;
  }

  /* ---------- geometri ---------- */
  /* Dimensi rak dari store - satu sumber kebenaran, sama dengan yang dipakai
     denah 2D. Nilai di sini hanya cadangan kalau GK belum ada. */
  var COLS = 8, RX = 1.55, RZ = 0.8, GAPX = 0.42, GAPZ = 1.5, LVL = 0.44;
  /* Jarak kamera (meter, horizontal) di bawah ini = rak digambar PENUH.
     7 m kira-kira "rak yang sedang dikerjakan". Default kamera gudang
     berjarak ~22 m, jadi tampilan keseluruhan tetap ringkas. */
  var DEKAT_M = 7;
  var MAKS_RINGKAS = 8;   /* rak jauh: produk sisanya digabung */
  if (typeof GK !== 'undefined' && GK.rakDim) { var D0 = GK.rakDim(); COLS = D0.COLS; RX = D0.RX; RZ = D0.RZ; GAPX = D0.GAPX; GAPZ = D0.GAPZ; LVL = D0.LVL; }
  var BOX = null, matCache = {};
  function mat(c) {
    return matCache[c] || (matCache[c] = new THREE.MeshLambertMaterial({ color: c }));
  }
  function basic(c, extra) {
    var k = 'b' + c + JSON.stringify(extra || {});
    return matCache[k] || (matCache[k] = new THREE.MeshBasicMaterial(Object.assign({ color: c }, extra || {})));
  }
  function box(w, h, d, color, x, y, z, m) {
    var b = new THREE.Mesh(BOX, m || mat(color));
    b.scale.set(w, h, d); b.position.set(x, y, z);
    b.castShadow = true; b.receiveShadow = true;
    return b;
  }
  /* ---- kepemilikan objek ----
     WAJIB: semua mesh rak / proxy pick / garis sorotYANG DITAMBAH PER-BUILD
     harus dicatat di S.punya, kalau tidak build() berikutnya hanya membuang
     S.root sehingga objek lama MENYISA di scene → rak & kerangka biru "lari"
     ke posisi lama dan menumpuk setiap rebuild. */
  function punya(o) { (S.punya || (S.punya = [])).push(o); return o; }
  function lepas(o) {
    if (!o) return;
    if (o.parent) o.parent.remove(o);
    var a = S.punya || [], i = a.indexOf(o);
    if (i >= 0) a.splice(i, 1);
  }
  function buangSemua() {
    (S.punya || []).slice().forEach(lepas);
    S.punya = [];
  }

  /* ---------- label 3D (canvas sprite) ---------- */
  function label(text, wpx, hpx, scale, fg, bg, border) {
    var cv = document.createElement('canvas');
    cv.width = wpx; cv.height = hpx;
    var tx = new THREE.CanvasTexture(cv);
    tx.magFilter = THREE.LinearFilter;
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthTest: false }));
    sp.scale.set(scale, scale * (hpx / wpx), 1);
    sp.userData = { cv: cv, ctx: cv.getContext('2d'), tx: tx };
    drawLabel(sp, text, fg || '#1d2b3a', bg || 'rgba(255,255,255,.9)', border || '#2d8fd5');
    return sp;
  }
  function drawLabel(sp, text, fg, bg, border) {
    var d = sp.userData, c = d.ctx, W = d.cv.width, H = d.cv.height;
    c.clearRect(0, 0, W, H);
    c.fillStyle = bg; c.strokeStyle = border; c.lineWidth = 4;
    var r = 10;
    c.beginPath();
    c.moveTo(r, 2); c.lineTo(W - r, 2); c.quadraticCurveTo(W, 2, W, 2 + r);
    c.lineTo(W, H - r); c.quadraticCurveTo(W, H, W - r, H);
    c.lineTo(r, H); c.quadraticCurveTo(0, H, 0, H - r);
    c.lineTo(0, 2 + r); c.quadraticCurveTo(0, 2, r, 2);
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = fg;
    c.font = 'bold ' + Math.round(H * .56) + 'px ui-monospace,Menlo,monospace';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, W / 2, H / 2 + 1);
    d.tx.needsUpdate = true;
  }

  /* ============================================================
     DATA — dari GK (live)
     ============================================================ */
  function lokasiAktif() {
    var id = null;
    try { id = GK.getLokasiAktif(); } catch (e) { id = null; }
    var list = GK.lokasiBoleh ? GK.lokasiBoleh() : GK.lokasiList();
    if (!list || !list.length) return null;
    var l = list.filter(function (x) { return x.id === id; })[0];
    return l || list[0];
  }
  function bangunData() {
    var lok = lokasiAktif();
    if (!lok) return null;
    var zona = GK.zonaList(lok.id) || [];
    var peta = GK.petaRak(lok.id) || [];
    var rakIds = {};
    peta.forEach(function (p) { rakIds[p.rak.id] = 1; });
    var rak = peta.map(function (p) {
      return {
        id: p.rak.id, kode: p.rak.kode, level_count: Number(p.rak.level_count) || 1,
        zona_id: p.rak.zona_id, label: p.label,
        tata: (typeof GK.rapikanTata === 'function') ? GK.rapikanTata(p.rak.tata) : null
      };
    });
    var isi = {};
    peta.forEach(function (p) {
      var per = {};
      p.isi.forEach(function (x) {
        var lv = Number(x.level) || 1;
        (per[lv] || (per[lv] = [])).push({
          produk_id: x.produk ? x.produk.id : null,
          sku: x.produk ? x.produk.sku : '?',
          nama: x.produk ? x.produk.nama : '(produk hilang)',
          varian: x.produk ? (x.produk.varian || '') : '',
          kategori: x.produk ? (x.produk.kategori || '') : '',
          qty: Number(x.qty) || 0, slot: x.slot || ''
        });
      });
      isi[p.rak.id] = per;
    });
    var zFix = zona.filter(function (z) {
      return Object.keys(rakIds).some(function (rid) {
        return peta.filter(function (p) { return p.rak.id === rid; })[0].rak.zona_id === z.id;
      });
    });
    var produk = (GK.produkList ? GK.produkList() : []).map(function (p) {
      return { id: p.id, sku: p.sku, nama: p.nama, varian: p.varian || '', kategori: p.kategori || '' };
    });
    var totalLevel = rak.reduce(function (s, r) { return s + r.level_count; }, 0);
    var totalUnit = 0, isiRak = 0;
    Object.keys(isi).forEach(function (rid) {
      var per = isi[rid], ada = false;
      Object.keys(per).forEach(function (lv) {
        per[lv].forEach(function (x) { totalUnit += x.qty; if (x.qty > 0) ada = true; });
      });
      if (ada) isiRak++;
    });
    return {
      lokasi: lok, zona: zFix.length ? zFix : zona, rak: rak, isi: isi, produk: produk,
      ringkasan: {
        lokasi: lok.kode + ' ' + lok.nama, totalRak: rak.length, totalLevel: totalLevel,
        totalProduk: produk.length, totalUnit: totalUnit, isiRak: isiRak
      }
    };
  }

  /* ============================================================
     BUILD SCENE
     ============================================================ */
  var totalW = 0, totalD = 0;

  function initGL() {
    if (S.renderer) return true;
    if (typeof THREE === 'undefined') { S.gagal = 'lib/three.min.js tidak termuat'; return false; }
    var stage = document.getElementById('s3dStage');
    if (!stage) { S.gagal = 'elemen #s3dStage tidak ada'; return false; }
    var r;
    try {
      r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      S.gagal = 'WebGL tidak bisa dipakai di perangkat ini';
      return false;
    }
    /* ---- KUALITAS ADAPTIF ----
       Tepat 2 / dpr 3 menghasilkan kanvas 780x1688 = 1,3 juta piksel per
       frame. Itu berat di HP kelas menengah. three.js r128 tidak punya
       WebGLRenderer.capabilities.maxTextureSize yang berguna di sini, jadi
       kita pilih dari lebar kanvas + jumlah inti CPU.
         · lebar > 1400 (tablet) → 2
         · 800..1400 (HP)         → 1.5
         · < 800 (HP kecil)       → 1.25
       Nilai bisa diturunkan lagi oleh monitorFrame() kalau fps jetset. */
    var lebarPx = stage.clientWidth || window.innerWidth || 390;
    S.pixelRatio = lebarPx > 1400 ? 2 : lebarPx > 800 ? 1.5 : 1.25;
    r.setPixelRatio(S.pixelRatio);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.outputEncoding = THREE.sRGBEncoding;
    stage.appendChild(r.domElement);

    S.renderer = r;
    S.scene = new THREE.Scene();
    S.scene.fog = new THREE.Fog('#e8f4fc', 34, 130);
    S.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
    S.camera.position.set(18, 14, 22);
    try {
      S.controls = new THREE.OrbitControls(S.camera, r.domElement);
      S.controls.enableDamping = true;
      S.controls.dampingFactor = 0.08;
      S.controls.target.set(0, 1.2, 0);
      S.controls.minDistance = 3;
      S.controls.maxDistance = 90;
      S.controls.maxPolarAngle = Math.PI * 0.492;
      /* User ambil alih kamera saat sedang terbang = batalkan perjalanan.
         Kalau tidak, gerakan tidak sinkron antara gesture dan kamera berebut. */
      if (typeof S.controls.addEventListener === 'function') {
        S.controls.addEventListener('start', function () { berhentiTerbang(); });
      }
    } catch (e) { S.controls = null; }

    BOX = new THREE.BoxGeometry(1, 1, 1);

    S.amb = new THREE.AmbientLight('#b3d3f0', 0.6); S.scene.add(S.amb);
    S.hemi = new THREE.HemisphereLight('#e6f5ff', '#c0b8ab', 0.95); S.scene.add(S.hemi);
    S.sun = new THREE.DirectionalLight('#fffaf0', 1.4);
    S.sun.castShadow = true;
    S.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(S.sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 });
    S.sun.shadow.bias = -0.0006;
    S.scene.add(S.sun);

    /* langit: sphere besar di belakang (latar, BUKAN objekBuildings) */
    var sky = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 16),
      new THREE.MeshBasicMaterial({ color: '#e8f4fc', side: THREE.BackSide, fog: false }));
    S.scene.add(sky);
    S.skyMesh = sky;

    /* AWAN KOTAK-KOTAK DIHAPUS (6 Okt 2026).
       Sebelumnya 14 group kotak putih melayang y=34..60 sampai +-77 dari pusat
       — jauh di luar gudang dan dari dalam ruangan terlihat seperti gedung/blok
       asing. Sekarang langit polos saja; ruangan tetap terang dari sun+hemi. */
    S.awan = null;

    setJam(S.jam);
    return true;
  }

  function setJam(jam) {
    S.jam = Math.max(6, Math.min(18, Number(jam) || 13));
    var p = palet(S.jam);
    if (S.amb) { S.amb.color.set(p.amb); S.amb.intensity = p.ambI; }
    if (S.hemi) { S.hemi.color.set(p.hemiS); S.hemi.groundColor.set(p.hemiG); S.hemi.intensity = p.hemiI; }
    if (S.sun) { S.sun.color.set(p.dir); S.sun.intensity = p.dirI; }
    if (S.scene && S.scene.fog) S.scene.fog.color.set(p.fog);
    if (S.skyMesh) S.skyMesh.material.color.set(p.hor);
    /* posisi matahari: timur → barat, ketinggian noon maksimum */
    var t = (S.jam - 6) / 12;                         /* 0..1 */
    var az = Math.PI * (0.08 + t * 0.84);              /* timur -> barat */
    var elv = (0.12 + Math.sin(t * Math.PI) * 1.02);   /* rad */
    var R2 = 34;
    if (S.sun) S.sun.position.set(Math.cos(az) * R2 * Math.cos(elv), Math.sin(elv) * R2 + 6, Math.sin(az) * R2 * Math.cos(elv));
    if (S.renderer) S.renderer.toneMappingExposure = p.exp;
    /* latar gradien di belakang canvas */
    var stage = document.getElementById('s3dStage');
    if (stage) stage.style.background = 'linear-gradient(180deg,' + p.sky + ' 0%,' + mix(p.sky, p.hor, 0.55) + ' 52%,' + p.hor + ' 100%)';
    var lab = document.getElementById('s3dJamLabel');
    if (lab) lab.textContent = jamFmt(S.jam);
  }
  function jamFmt(j) {
    var h = Math.floor(j), m = Math.round((j - h) * 60);
    if (m === 60) { h += 1; m = 0; }
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  /* ============================================================
     LOGO iNOX + LINGKUNGAN GUDANG
     Logo diambil dari gambar/logo-inox-data.js (data URI → tetap jalan
     di file:// dan 100% offline).
     ============================================================ */
  var logoImg = null, logoTex = null, logoGagal = false;
  function muatLogo(cb) {
    if (logoTex || logoGagal) { cb(); return; }
    var sumber = (typeof window !== 'undefined' && window.LOGO_INOX) || 'gambar/logo-inox.png';
    if (!logoImg) {
      logoImg = new Image();
      logoImg.onload = function () {
        var c = document.createElement('canvas');
        c.width = logoImg.width || 512; c.height = logoImg.height || 512;
        c.getContext('2d').drawImage(logoImg, 0, 0, c.width, c.height);
        logoTex = new THREE.CanvasTexture(c);
        logoTex.needsUpdate = true;
        cb();
      };
      logoImg.onerror = function () { logoGagal = true; cb(); };
      logoImg.src = sumber;
      return;
    }
    var tries = 0;
    var t = setInterval(function () { if (logoTex || logoGagal || ++tries > 80) { clearInterval(t); cb(); } }, 50);
  }

  /* bidang bertekstur (papan / cat lantai / jendela) */
  function bidang(tex, w, h, x, y, z, rx, ry, opts) {
    /* polygonOffset WAJIB: semua papan (logo, subjudul, 2 papan riwayat) adalah
       PlaneGeometry yang menempel pada kotak bingkai.Plane dan muka kotak yang
       coplanar → z-fighting → logo berkedip/bergaris (glitch yang dilutionggukan
       user). OffsetWS → bidang selalu digambar DI DEPAN kotak pakusnya. */
    var m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial(Object.assign({
        map: tex, transparent: true, side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4
      }, opts || {}))
    );
    m.position.set(x, y, z);
    m.rotation.set(rx || 0, ry || 0, 0);
    m.castShadow = false; m.receiveShadow = false;
    return m;
  }
  /* papan teks (bukan sprite — menempel di dinding/lantai) */
  function teksPapan(teks, wWorld, hWorld, opts) {
    var cv = document.createElement('canvas');
    cv.width = opts && opts.px || 512; cv.height = Math.round(cv.width * hWorld / wWorld);
    var c = cv.getContext('2d');
    if (opts && opts.bg) { c.fillStyle = opts.bg; c.fillRect(0, 0, cv.width, cv.height); }
    if (opts && opts.border) { c.strokeStyle = opts.border; c.lineWidth = Math.round(cv.height * 0.06); c.strokeRect(c.lineWidth / 2, c.lineWidth / 2, cv.width - c.lineWidth, cv.height - c.lineWidth); }
    c.fillStyle = (opts && opts.fg) || '#ffffff';
    c.font = 'bold ' + Math.round(cv.height * (opts && opts.skala || 0.5)) + 'px ' + ((opts && opts.font) || 'ui-monospace,Menlo,monospace');
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(teks, cv.width / 2, cv.height / 2 + 2);
    var t = new THREE.CanvasTexture(cv);
    t.needsUpdate = true;
    return bidang(t, wWorld, hWorld, 0, 0, 0, 0, 0, opts);
  }

  /* deterministic pseudo-random supaya scene selalu sama tiap dibuka */
  var seed = 20261006;
  function R() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }

  /* InstancedMesh dari daftar posisi — dipakai untuk geometry berulang
     (dinding, atap, marka) supaya hundreds draw call jadi beberapa saja. */
  /* Batas area rak yang BENAR-BENAR dipakai. Dipakai lantai, dinding, dock,
     dan framing kamera supaya semuanya konsisten — kalau masing-masing
     memakai totalW/2 (8 kolom) sementara hanya 5 rak terisi, ruang jadi
     jauh lebih besar dari isinya dan rak terdorong ke tepi layar. */
  /* ============================================================
     DETAIL ON DEMAND — kapan sebuah rak digambar PENUH (semua produk
     satu-satu, tata 2D) vs ringkas (digabung jadi maksimal 8 kubus).

     Aturannya sederhana dan bisa ditebak user:
       · rak yang SEDANG DIPILIH  → selalu penuh
       · rak yang lagi di-FOKUS   → selalu penuh
       · semua rak lain           → ringkas, karena mustahil dibaca
                                   dari jarak sekarang

     Alasannya: dari 22 m satu kubus 0,9 cm hanya 0,2 piksel. Menambah
     ribuan mesh di sana memperlambat tanpa menambah informasi.
     ============================================================ */
  /* LEVEL yang sedang dibuka (hasil pencarian). Beda dari detailRak():
     yang ini hanya satu level, bukan seluruh rak — supaya user langsung
     tahu barangnya ada di level berapa, bukan cuma "di rak ini". */
  function levelDibuka(rakId, lv) {
    return !!(S.bukaLv && S.bukaLv.rak === rakId && S.bukaLv.lv === lv);
  }
  function detailRak(rakId) {
    if (S.sel && rakId === S.sel) return true;
    if (S.fokus && rakId === S.fokus) return true;
    if (S.bukaLv && S.bukaLv.rak === rakId) return true;
    /* Kamera dekat → readi, jadi rak di bawahnya juga digambar penuh. */
    if (S.camera && S.D && S.D.rak) {
      var r = S.D.rak.filter(function (x) { return x.id === rakId; })[0];
      if (r && r._x !== undefined) {
        var dx = S.camera.position.x - r._x, dz = S.camera.position.z - r._z;
        if (Math.sqrt(dx * dx + dz * dz) < DEKAT_M) return true;
      }
    }
    return false;
  }

  function batasRak(rak) {
    var rs = rak || [];
    if (!rs.length) {
      return { minX: -totalW / 2 - RX, maxX: totalW / 2 + RX, minZ: -totalD / 2 - RZ, maxZ: totalD / 2 + RZ };
    }
    /* Pakai _sx/_sz (footprint SEHARUSNYA setelah rotate), bukan RX/RZ.
       Kalau masih pakai RX/RZ, rak yang diputar 90° membuat kamera & dinding
       terlalu sempit → rak sisi terpotong. */
    var xs = rs.map(function (r) { return r._x; });
    var zs = rs.map(function (r) { return r._z; });
    var hx = rs.map(function (r) { return (r._sx || RX) / 2; });
    var hz = rs.map(function (r) { return (r._sz || RZ) / 2; });
    var minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (var i = 0; i < rs.length; i++) {
      minX = Math.min(minX, xs[i] - hx[i]); maxX = Math.max(maxX, xs[i] + hx[i]);
      minZ = Math.min(minZ, zs[i] - hz[i]); maxZ = Math.max(maxZ, zs[i] + hz[i]);
    }
    return { minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ };
  }

  /* ---------- TATA LETAK RAK ----------
     Rak tanpa `tata` → grid otomatis (perilaku lama, tidak berubah).
     Rak dengan `tata` → posisi manual dalam meter, rot 0/1 (0°/90°).

     SATU fungsi ini yang menetapkan _x/_z/_rot/_sx/_sz. Denah 2D, geser di
     3D, fitCam, pad zona, dan proxy pick semua membaca hasilnya, jadi tidak
     mungkin antar bagian berbedaOpinions.

     Slot grid memakai indeks rak SEBAGIAN pun (bukan indeks rak otomatis
     saja) — jadi menggeser satu rak tidak membuat rak lain ikut melompat.
     Yang automatik kalau satu rak dipindah = ada satu slot kosong di sana. */
  function hitungTata(rak, tataById) {
    /* SEMUA perhitungan posisi lewat rakTataHitung() di store - sama dengan
       yang dipakai denah 2D dan pengecekan bentrok. Sebelumnya scene3d punya
       rumus sendiri; begitu rumus denah menyimpang sedikit, dua tampilan
       menunjukkan hal berbeda tanpa error apa pun. */
    var hit = GK.rakTataHitung(rak);
    rak.forEach(function (r, i) {
      var h = hit[i];
      r._i = i;
      r._x = h.x; r._z = h.z; r._rot = h.rot; r._manual = h.manual;
      r._sx = h.sx; r._sz = h.sz;
    });
    return rak;
  }
  /* Tumpang tindih: definisinya di store (satu tempat).
     Objek rak DI DALAM scene3d memakai _x/_z/_sx/_sz, sedangkan store & denah
     memakai x/z/sx/sz. Adapter di sini, dan TIDAK longgarkan rakTumpang di
     store: kalau rakTumpang dibuat mau membaca dua nama sekaligus, dia
     kembali menjadi tempat rumus yang ambigu - persis jebakan yang pernah
     terjadi, ketika denah dan 3D diam-diam punya definisi berbeda. */
  function rakBentrok(a, b) {
    var n = function (r) {
      if (!r) return r;
      return { id: r.id, x: r.x != null ? r.x : r._x, z: r.z != null ? r.z : r._z,
               sx: r.sx != null ? r.sx : r._sx, sz: r.sz != null ? r.sz : r._sz };
    };
    return GK.rakTumpang(n(a), n(b));
  }

  /* ============================================================
     RUANG GUDANG — satu sumber kebenaran untuk geometri ruangan.
    _dumpatan_: versi lama menghitung dinding dari titik asal (0,0) tetapi
     lantai & rak dari pusat bbox rak. Kalau rak tidak simetris terhadap 0
     (mis. hanya 5 rak → pusatnya bukan x=0), dinding meleset jauh dan
     lantai terlihat "nempel"/melimpah. Semua sekarang diukur daripusat rak.
     ============================================================ */
  function ruangGudang() {
    var B = batasRak((S.D && S.D.rak) || []);
    var cx = (B.minX + B.maxX) / 2, cz = (B.minZ + B.maxZ) / 2;
    var W = Math.max(4, B.maxX - B.minX), D = Math.max(3, B.maxZ - B.minZ);
    var MX = 3.2, MZ = 3.2;                 /* jarak rak ke dinding */
    return {
      cx: cx, cz: cz, W: W, D: D,
      kiri: cx - W / 2 - MX, kanan: cx + W / 2 + MX,
      belakang: cz - D / 2 - MZ, depan: cz + D / 2 + MZ
    };
  }

  function batch(posisi, warna, opsi) {
    if (!posisi.length) return null;
    var im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), basic(warna, opsi || {}), posisi.length);
    var d = new THREE.Object3D();
    posisi.forEach(function (p, k) {
      d.position.set(p[0], p[1], p[2]);
      d.rotation.set(0, 0, 0); d.scale.set(p[3] || 1, p[4] || 1, p[5] || 1);
      d.updateMatrix(); im.setMatrixAt(k, d.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = false; im.receiveShadow = true;
    return im;
  }

  /* ============================================================
     KEPUTUSAN PENEMPATAN PAPAN RIWAYAT (fungsi MURNI, tanpa three.js)
     Dipisah supaya bisa diuji langsung. Logika ini sudah dua kali
     menyesatkan, jadi tidak boleh terkubur di dalam builder.
     ------------------------------------------------------------
     kembalikan {
       mode: 'samping-logo' | 'dinding-samping',
       sisiPapan, tinggiP, xKiri, xKanan, ruangKiri, ruangKanan,
       zTengah, alasan (kenapa memilih mode itu)
     }
     ============================================================ */
  function keputusanPapan(opt) {
    var sisiLogo = 3.15;                 /* 5,9 / 2 + margin kecil */
    var MIN_PAPAN = 1.5;                 /* di bawah ini tak terbaca */
    var batasKiri = opt.batasKiri, batasKanan = opt.batasKanan;
    var cx = opt.cx;
    /* RUANG KIRI & KANAN DIHITUNG TERPISAH. Jangan pakai (lebar / 2): logo
       berpusat di R.cx (pusat rak), yang belum tentu tengah dinding. Kalau
       dipisah, ruang kosong di satu sisi tidak lagi terhitung dua kali. */
    var ruangKiri = (cx - sisiLogo - 0.35) - batasKiri;
    var ruangKanan = batasKanan - (cx + sisiLogo + 0.35);
    var muat = ruangKiri >= MIN_PAPAN && ruangKanan >= MIN_PAPAN;
    /* Lebar papan mengikuti ruang TERKECIL, dikurangi SELISIH AMAN.
       Tanpa pengurangan itu papan pas-pasan menyentuh batas dinding (selisih
       cuma 0,01 m), lalu pemeriksaan "menimpa logo"naz tweaked sedikit
       menyentuh batas dan mode-nya berubah —mgrnpapan jatuh ke dinding
       samping padahal ruangnya cukup. Persis gejala yang dilaporkan user.
       0,03 m jauh di bawah jarak minimum (0,35 m) dan tidak terlihat. */
    var SELISIH_AMAN = 0.03;
    var sisiPapan = muat
      ? Math.max(MIN_PAPAN, Math.min(4.2, ruangKiri, ruangKanan) - SELISIH_AMAN)
      : Math.max(1.3, Math.min(3.4, opt.panjangDinding * 0.45));
    var tinggiP = sisiPapan * 0.92;
    var geser = sisiLogo + sisiPapan / 2 + 0.35;
    var xKiri = cx - geser, xKanan = cx + geser;
    /* PEMERIKSAAN TERAKHIR — jangan percaya hitungan sendiri */
    var menimpa = muat && (
      xKiri + sisiPapan / 2 > cx - sisiLogo + 0.02 ||
      xKanan - sisiPapan / 2 < cx + sisiLogo - 0.02 ||
      xKiri - sisiPapan / 2 < batasKiri ||
      xKanan + sisiPapan / 2 > batasKanan
    );
    var alasan = muat ? 'cukup ruang di kedua sisi logo'
                      : 'salah satu sisi < ' + MIN_PAPAN + ' m';
    if (menimpa) { muat = false; alasan = 'hasil hitung menimpa logo → dinding samping'; }
    return {
      mode: muat ? 'samping-logo' : 'dinding-samping',
      sisiLogo: sisiLogo, MIN_PAPAN: MIN_PAPAN,
      ruangKiri: ruangKiri, ruangKanan: ruangKanan,
      sisiPapan: sisiPapan, tinggiP: tinggiP,
      xKiri: xKiri, xKanan: xKanan,
      zTengah: opt.zBelakang + Math.min(opt.panjangDinding * 0.45, sisiPapan * 0.9 + 1.4),
      batasKiri: batasKiri, batasKanan: batasKanan,
      menimpaLogo: menimpa, alasan: alasan
    };
  }

  /* ============================================================
     ENVIRONMENT — MINIMALIS, BERWARNA, AESTETIK
     Prinsip: gudang harus terbaca sebagai RUANG, bukan dekorasi.
     · tidak ada atap → cahaya masuk, ruangan terasa lapang & terang
     · dinding polos 2 nada (bukan_grid kotak-kotak)
     · warna datang dari ZONA: lantai & pilar memakai warna zona,
       jadi peta warna = peta gudang (fungsional, bukan hiasan)
     · satu papan logo sebagai titik fokus
     · perabot dipangkas drastis (cuma 2 pallet) supaya tidak ramai
     ============================================================ */
  /* ============================================================
     PAPAN DINDING — RIWAYAT STOK
     Dua panel yang selalu ter-update dari GK:
       · kiri  : pergerakan stok terbaru PER PRODUK
       · kanan : pergerakan terbaru PER RAK
     Data diambil live setiap build() → papan tidak pernah basi.
     ============================================================ */
  function canvasPapan(wpx, hpx, judul) {
    var cv = document.createElement('canvas');
    cv.width = wpx; cv.height = hpx;
    var c = cv.getContext('2d');
    c.fillStyle = '#0b0e12'; c.fillRect(0, 0, wpx, hpx);
    c.strokeStyle = '#1f2937'; c.lineWidth = 4; c.strokeRect(2, 2, wpx - 4, hpx - 4);
    c.fillStyle = '#5b8def';
    c.font = 'bold ' + Math.round(hpx * 0.075) + 'px Arial Black, Arial, sans-serif';
    c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillText(judul, wpx * 0.05, hpx * 0.075);
    c.strokeStyle = '#243040'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(wpx * 0.05, hpx * 0.125); c.lineTo(wpx * 0.95, hpx * 0.125); c.stroke();
    return { cv: cv, c: c, w: wpx, h: hpx };
  }
  /* tulis daftar baris: [{a:'SKU / nama', b:'+12', warna:'#3ddc84'}] */
  function tulisBaris(p, baris) {
    var c = p.c, y = p.h * 0.19, lh = p.h * 0.072, i;
    c.textAlign = 'left';
    c.font = Math.round(p.h * 0.048) + 'px Arial, sans-serif';
    if (!baris.length) {
      c.fillStyle = '#5b6472';
      c.font = Math.round(p.h * 0.05) + 'px Arial, sans-serif';
      c.fillText('Belum ada riwayat', p.w * 0.05, y + lh);
      return;
    }
    for (i = 0; i < baris.length && i < 7; i++) {
      var b = baris[i];
      c.fillStyle = '#e6edf5';
      var t = String(b.a);
      while (c.measureText(t).width > p.w * 0.60 && t.length > 6) t = t.slice(0, -4) + '…';
      c.fillText(t, p.w * 0.05, y);
      c.textAlign = 'right';
      c.fillStyle = b.warna || '#9aa5b1';
      c.font = 'bold ' + Math.round(p.h * 0.05) + 'px Arial, sans-serif';
      c.fillText(String(b.b), p.w * 0.95, y);
      c.textAlign = 'left';
      c.font = Math.round(p.h * 0.048) + 'px Arial, sans-serif';
      y += lh;
    }
  }
  /* kumpulkan N pergerakan terakhir per produk */
  function riwayatProduk(n) {
    var m = (GK.mutasiList ? GK.mutasiList(200) : []) || [];
    var prod = {};
    try { (GK.produkList ? GK.produkList() : []).forEach(function (p) { prod[p.id] = p; }); } catch (e) { }
    var acc = {};
    m.forEach(function (x) {
      var k = x.produk_id;
      if (!k) return;
      if (!acc[k]) acc[k] = { q: 0, tipe: x.tipe, n: 0, terakhir: x.waktu };
      var d = Number(x.qty) || 0;
      if (x.tipe === 'Masuk') acc[k].q += d;
      else if (x.tipe === 'Keluar' || x.tipe === 'Rusak' || x.tipe === 'Servis') acc[k].q -= d;
      acc[k].n++;
      if (x.waktu > acc[k].terakhir) acc[k].terakhir = x.waktu;
    });
    return Object.keys(acc).map(function (k) {
      var p = prod[k];
      /* Produk yang sudah dihapus (mutasi yatim) DULU ditulis sebagai id mentah
         — di papan 3D mucul seperti "muvyrw9s6zmfql · ?" yang tidak ada
         artinya bagi user. Sekarang ditandai jelas dan DITARUH DI BAWAH, supaya
         papan tetap berguna dan masalahnya kelihatan. */
      var hilang = !p;
      return {
        a: hilang ? '⚠️ produk terhapus (' + String(k).slice(-6) + ')'
                  : (p.sku + ' · ' + (p.nama || '')),
        b: (acc[k].q > 0 ? '+' : '') + acc[k].q,
        hilang: hilang,
        warna: hilang ? '#f59e0b' : (acc[k].q >= 0 ? '#3ddc84' : '#ff6b6b')
      };
    }).sort(function (x, y) {
      if (x.hilang !== y.hilang) return x.hilang ? 1 : -1;      /* yang utuh di atas */
      return Math.abs(parseInt(y.b, 10)) - Math.abs(parseInt(x.b, 10));
    }).slice(0, n);
  }
  /* kumpulkan N pergerakan terakhir per rak */
  function riwayatRak(n) {
    var m = (GK.mutasiList ? GK.mutasiList(200) : []) || [];
    var acc = {};
    m.forEach(function (x) {
      var k = x.rak_id;
      if (!k) return;
      if (!acc[k]) acc[k] = { q: 0, n: 0, terakhir: x.waktu, label: '' };
      var d = Number(x.qty) || 0;
      if (x.tipe === 'Masuk') acc[k].q += d;
      else if (x.tipe === 'Keluar' || x.tipe === 'Rusak' || x.tipe === 'Servis') acc[k].q -= d;
      else if (x.tipe === 'Pindah Rak') { if (x.rak_tujuan === k) acc[k].q += d; }
      acc[k].n++;
      if (x.waktu > acc[k].terakhir) acc[k].terakhir = x.waktu;
    });
    Object.keys(acc).forEach(function (k) {
      var lab = k;
      try { lab = GK.rakLengkap(k).label; } catch (e) { }
      acc[k].label = lab;
    });
    return Object.keys(acc).map(function (k) {
      return {
        a: acc[k].label, b: (acc[k].q > 0 ? '+' : '') + acc[k].q,
        warna: acc[k].q >= 0 ? '#3ddc84' : '#ff6b6b'
      };
    }).sort(function (x, y) { return Math.abs(parseInt(y.b, 10)) - Math.abs(parseInt(x.b, 10)); }).slice(0, n);
  }
  /* dua papan pada dinding, kiri & kanan papan logo */
  function bangunLingkungan(g) {
    /* Dinding & dock mengikuti area rak yang dipakai — kalau tidak, ruang
       terlihat jauh lebih besar dari isinya dan rak jadi kecil di layar. */
    var R = ruangGudang();
    var B0 = batasRak((S.D && S.D.rak) || []);
    var W = R.W, D = R.D;
    var zBelakang = Math.round(R.belakang);
    var xDinding = Math.round(R.kanan);
    var xKiri = Math.round(R.kiri);
    var zDepan = Math.round(R.depan);
    /* SEMUA papan (logo, riwayat) menempel di MUKA dinding belakang.
       Dinding belakang dibuat dari blok BoxGeometry(1,1,1) yang pusatnya di
       zBelakang → muka depannya di zBelakang + 0.5. Papan yang diletakkan
       di zBelakang + 0.04..0.16 artinya TERANAM DI DALAM blok dinding dan
       tidak pernah terlihat. Offset dihitung dari muka dinding, bukan dari
       titik pusatnya, jadi kalau ketebalan dinding berubah papan tetap
       menempel di permukaannya. */
    var mukaDinding = zBelakang + 0.5;
    var H = 5.6;
    var i, k;

    /* ---- palet ruangan ----
       Dinding hitam matte (ruang gudang modern, kontras dengan isi rak).
       Lantai concrete — abu hangat, sedikit variation antar ubin. */
    var DINDING = '#15181d', DINDING2 = '#0e1116';

    /* ================= DINDING POLOS (2 nada, instanced) ================= */
    /* Tiga sisi tertutup (belakang, kiri, kanan); depan dibuka untuk masuk —
       persis gudang sungguhan yang pintunya menghadap dok.
       Semua sisi Persis menyentuh tepi lantai (tidak ada celah / tidak melimpah). */
    var zs = [], zd = [], zb = [];
    for (i = xKiri; i <= xDinding; i++)
      for (k = 0; k < H; k++) (k < 2 ? zb : zd).push([i, k + 0.5, zBelakang, 1, 1, 1]);
    for (i = zBelakang; i <= zDepan; i++)
      for (k = 0; k < H; k++) (k < 2 ? zb : zs).push([xDinding, k + 0.5, i, 1, 1, 1]);
    for (i = zBelakang; i <= zDepan; i++)
      for (k = 0; k < H; k++) (k < 2 ? zb : zd).push([xKiri, k + 0.5, i, 1, 1, 1]);
    var mB = batch(zb, DINDING2), mD = batch(zd, DINDING);
    if (mB) g.add(mB); if (mD) g.add(mD);
    var mS = batch(zs, DINDING);
    if (mS) { mS.castShadow = false; g.add(mS); }

    /* ================= PILAR SUDUT: DIHAPUS =================
       Dulu ada 4 pilar berwarna (warna zona) di sudut ruangan. selain
       Partners dekoratif, pilar di x = R.kiri + 0.6 (lebar 0,34 →
       0,43..0,77) TEPAT menutupi papan riwayat yang ditempel di dinding
       samping kiri pada x ≈ 0,56. Akibatnya papan hanya terlihat
       setengah — persis laporan user: "bagian papannya hanya setengah
       tampil, kehalang dinding".
       Jadi dihapus, bukan cuma dipindah. Warna zona tetap terbaca lewat
       pad lantai + label rak, jadi informasi tidak hilang. */

    /* ================= ZONA DI LANTAI: warna = peta ================= */
    S.D.zona.forEach(function (zn, zi) {
      var rs = S.D.rak.filter(function (r) { return r.zona_id === zn.id; });
      if (!rs.length) return;
      var cx, cz, halfW, halfD;
      /* Batas zona ikut rak yang digeser / diputar. Dulu dihitung dari
         "rs.length * (RX + GAPX)" — cuma benar saat semua rak grid rapat.
         Begitu ada tata manual, pad melebar ke ruang kosong dan menutupi
         rak tetangga. */
      var BZ = batasRak(rs);
      cx = (BZ.minX + BZ.maxX) / 2;
      cz = (BZ.minZ + BZ.maxZ) / 2;
      halfW = (BZ.maxX - BZ.minX) / 2 + GAPX * 0.45;
      halfD = (BZ.maxZ - BZ.minZ) / 2 + GAPZ * 0.45;
      var wc = zonaWarna(zn.kode, zi);
      /* alas warna lembut di bawah zona */
      var pad = box(halfW * 2, 0.05, halfD * 2, null, cx, 0.03, cz,
        basic(wc, { transparent: true, opacity: 0.16 }));
      pad.castShadow = false;
      g.add(pad);
      /* garis batas tipis — memisahkan zona dengan tegas, tetapsederhana */
      var garis = [];
      garis.push([cx, 0.06, cz - halfD, halfW * 2, 0.012, 0.06]);
      garis.push([cx, 0.06, cz + halfD, halfW * 2, 0.012, 0.06]);
      garis.push([cx - halfW, 0.06, cz, 0.06, 0.012, halfD * 2]);
      garis.push([cx + halfW, 0.06, cz, 0.06, 0.012, halfD * 2]);
      var mG = batch(garis, wc);
      if (mG) { mG.castShadow = false; g.add(mG); }
      /* huruf zona besar di lantai */
      var t = teksPapan(zn.kode, 2.2, 2.2, { px: 256, fg: wc, font: 'Arial Black, Arial, sans-serif', skala: 0.72 });
      t.position.set(cx, 0.05, cz);
      t.rotation.set(-Math.PI / 2, 0, 0);
      g.add(t);

      /* ---- GAUGE PROGRES OPNAME (hanya saat ada sesi berjalan) ----
         Panjang bar = persentase zone yang sudah dihitung. Warna:
         hijau = semua cocok, kuning = masih ada belum dihitung, merah = selisih. */
      var pg = zonaProgres(zn.id);
      if (pg) {
        var lebarBar = halfW * 1.6, tinggiBar = 0.22;
        g.add(box(lebarBar, 0.04, tinggiBar, '#10161f', cx, 0.09, cz + halfD - 0.55));
        var isiW = Math.max(0.05, lebarBar * pg.persen / 100);
        var wBar = pg.selisih > 0 ? '#e5484d' : (pg.persen >= 100 ? '#3ddc84' : '#f5b342');
        g.add(box(isiW, 0.05, tinggiBar * 0.72, wBar, cx - lebarBar / 2 + isiW / 2, 0.12, cz + halfD - 0.55));
        var lbl = teksPapan(pg.persen + '% · ' + pg.sudah + '/' + pg.total, 1.9, 0.42,
          { px: 256, fg: '#ffffff', bg: wBar, font: 'Arial, sans-serif', skala: 0.4 });
        lbl.rotation.set(-Math.PI / 2, 0, 0);
        lbl.position.set(cx + lebarBar / 2 + 1.3, 0.06, cz + halfD - 0.55);
        g.add(lbl);
      }
    });

    /* ================= JALUR (gangway) tipis ================= */
    var jalan = [];
    jalan.push([0, 0.015, D / 2 - 0.35, W + 1, 0.02, 0.7]);
    var rows = Math.ceil(S.D.rak.length / COLS);
    for (i = 1; i < rows; i++) {
      var zz = (i - (rows - 1) / 2) * (RZ + GAPZ) - (RZ + GAPZ) / 2;
      jalan.push([0, 0.015, zz, W + 1, 0.02, 0.55]);
    }
    var mJ = batch(jalan, '#f0f3f8');
    if (mJ) { mJ.castShadow = false; g.add(mJ); }

    /* ================= PAPAN LOGO iNOX (satu titik fokus) ================= */
    var papan = new THREE.Group();
    var zPapan = mukaDinding + 0.02;   /* semuanya menempel di muka dinding */
    /* bingkai putih tipis supaya logo terbaca jelas di dinding hitam */
    /* Bingkai LUAR terang, panel DALAM gelap. Logo iNOX berwarna putih
       (dirancang untuk latar gelap) — kalau panelnya putih, logonya
       putih-di-atas-putih dan praktis tak terbaca. */
    papan.add(box(5.9, 5.9, 0.12, '#e8edf4', R.cx, 2.9, zPapan + 0.08));
    papan.add(box(5.6, 5.6, 0.16, '#0b1220', R.cx, 2.9, zPapan + 0.12));
    papan.add(box(6.3, 0.12, 0.2, '#2d8fd5', R.cx, 5.95, zPapan + 0.12));
    papan.add(box(6.3, 0.12, 0.2, '#2d8fd5', R.cx, -0.15, zPapan + 0.12));
    if (logoTex) {
      /* Logo diperkecil (5,0 → 4,3) lalu DIGESER NAIK. Aslinya 5,0 m sehingga
         tulisan "REPAIR" yang sudah tercetak di gambar logo menimpa
         subjudul "GUDANG · SPAREPART & LAYER" di bawahnya — dua tulisan
         bertumpuk dan sama-sama tak terbaca. */
      var lg = bidang(logoTex, 4.3, 4.32, R.cx, 3.28, zPapan + 0.26);
      papan.add(lg);
    } else {
      var fb = teksPapan('iNOX', 5.0, 2.1, { px: 512, fg: '#ffffff', font: 'Arial Black, Arial, sans-serif', skala: 0.6 });
      fb.position.set(R.cx, 3.7, zPapan + 0.26);
      papan.add(fb);
    }
    var sub = teksPapan('GUDANG · SPAREPART & LAYER', 5.2, 0.54, { px: 768, fg: '#8fc6f0', font: 'Arial, sans-serif', skala: 0.4 });
    /* Subjudul tadinya di zPanan + 0.19 — itu DI DALAM panel gelap yang
       membentang 0.04..0.20, jadi teksnya tertimpa panel. */
    sub.position.set(R.cx, 0.5, zPapan + 0.24);
    papan.add(sub);
    g.add(papan);

    /* ===== PAPAN RIWAYAT STOK: kiri = per produk, kanan = per rak =====
       Dua mode penempatan:

       1. RUANG LEGAS -> di samping papan logo iNOX, di dinding belakang.
       2. RUANG SEMPIT -> dinding SAMPING kiri & kanan, menghadap ke dalam.

       PENTING: keputusan dihitung dari RUANG KIRI dan RUANG KANAN secara
       TERPISAH. Rumus lama memakai `(ruang / 2) - sisiLogo`, yang
       mengasumsikan logo PERSIS DI TENGAH dinding. Padahal pusat papan logo
       adalah `R.cx` (pusat rak) - belum tentu sama dengan tengah dinding.
       Akibatnya ruang kosong di satu sisi ikut terhitung dua kali, dan di
       sisi yang sempit papan justru jatuh ke dinding samping PADAHAL masih
       muat di samping logo. Persis laporan user: "untuk dinding yang lebar,
       papannya malah masih di sudut samping".

       Rumus lama juga mengunci lebar papan DULUAN (dibatasi `ruang / 5.4`
       dan `R.D * 0.42`) sementara cek "cukup ruang" juga bergantung pada
       lebar itu - dua-duanya saling bergantung, hasilnya tidak stabil.

       Sekarang:
       - ruang kiri & kanan dihitung TERPISAH terhadap R.cx yang sebenarnya
       - lebar papan ditentukan SESUDAH diketahui ruang terkecil yang tersedia
       - ada PEMERIKSAAN terakhir: kalau hitungan masih menimpa logo,
         langsung pindah ke mode dinding samping
       ------------------------------------------------------------------ */
    var KP = keputusanPapan({
      cx: R.cx, batasKiri: R.kiri + 0.3, batasKanan: xDinding - 0.3,
      panjangDinding: R.D, zBelakang: zBelakang
    });
    var muatDiSampingLogo = KP.mode === 'samping-logo';
    var sisiPapan = KP.sisiPapan;
    var tinggiP = KP.tinggiP;
    var zTengahPapan = KP.zTengah;
    var xKiriPapan = KP.xKiri, xKananPapan = KP.xKanan;

    [
      { judul: 'RIWAYAT STOK \u00b7 PRODUK', kiri: true, data: riwayatProduk(7) },
      { judul: 'PERGERAKAN \u00b7 PER RAK', kiri: false, data: riwayatRak(7) }
    ].forEach(function (def) {
      var p = canvasPapan(512, Math.round(512 * tinggiP / sisiPapan), def.judul);
      tulisBaris(p, def.data);
      var tx = new THREE.CanvasTexture(p.cv);
      tx.needsUpdate = true;

      /* Satu group per papan \u2192 bingkai + teks ikut berputar sekali jalan. */
      var grp = new THREE.Group();
      var zTeks = 0.08;
      grp.add(box(sisiPapan + 0.16, tinggiP + 0.16, 0.1, '#2b3542', 0, 0, 0));
      grp.add(bidang(tx, sisiPapan, tinggiP, 0, 0, zTeks));
      grp.add(box(sisiPapan, 0.09, 0.16, '#5b8def', 0, tinggiP / 2 + 0.12, zTeks));
      grp.add(box(sisiPapan, 0.09, 0.16, '#5b8def', 0, -tinggiP / 2 - 0.12, zTeks));

      if (muatDiSampingLogo) {
        grp.position.set(def.kiri ? xKiriPapan : xKananPapan, 2.9, zPapan);
      } else {
        /* Dinding samping \u2014 dipakai HANYA kalau memang tidak muat di samping
           logo. Jarak dari muka dinding 0,17 (bukan 0,06) supaya bingkai tidak
           nempel dan terpotong dinding. */
        var mukaKiri = xKiri + 0.5, mukaKanan = xDinding - 0.5;
        grp.position.set(def.kiri ? mukaKiri + 0.17 : mukaKanan - 0.17, 2.9, zTengahPapan);
        grp.rotation.y = def.kiri ? Math.PI / 2 : -Math.PI / 2;
      }
      g.add(grp);
    });
    S.papanRiwayat = KP.mode;
    /* angka keputusan disimpan supaya bisa diperiksa dari luar tanpa
       menggambar ulang scene */
    S.papanInfo = {
      cx: +R.cx.toFixed(2), kiri: +KP.batasKiri.toFixed(2), kanan: +KP.batasKanan.toFixed(2),
      ruangKiri: +KP.ruangKiri.toFixed(2), ruangKanan: +KP.ruangKanan.toFixed(2),
      sisiPapan: +sisiPapan.toFixed(2), MIN_PAPAN: KP.MIN_PAPAN,
      xKiriPapan: +xKiriPapan.toFixed(2), xKananPapan: +xKananPapan.toFixed(2),
      menimpaLogo: !!KP.menimpaLogo, alasan: KP.alasan
    };

    /* ================= DOCK (satu, di kanan) ================= */
    var dock = new THREE.Group();
    var dw = zonaWarna('B', 1);
    var zDock = R.cz + R.D / 2 - 2.4;
    dock.add(box(0.28, 4.2, 4.2, dw, xDinding - 0.14, 2.1, zDock));
    dock.add(box(0.42, 0.26, 4.6, '#ffffff', xDinding - 0.2, 4.32, zDock));
    var dsign = teksPapan('DOCK', 1.3, 0.42, { px: 384, fg: '#0b1220', bg: dw, font: 'Arial Black, Arial, sans-serif', skala: 0.46 });
    dsign.position.set(xDinding - 0.34, 4.72, zDock);
    dsign.rotation.y = -Math.PI / 2;
    dock.add(dsign);
    g.add(dock);

    /* ================= 2 PALLET (bukti skala, tidakberagam) ================= */
    [[R.cx - R.W / 2 - 1.7, R.cz - R.D / 2 + 1.6, 3], [R.cx + R.W / 2 + 1.9, R.cz + R.D / 2 - 2.0, 2]].forEach(function (p3) {
      var grp = new THREE.Group();
      for (i = 0; i < 4; i++) grp.add(box(1.1, 0.05, 0.16, '#c9a26b', 0, 0.02, -0.36 + i * 0.24));
      for (i = 0; i < p3[2]; i++) grp.add(box(1.0, 0.4, 0.86, i % 2 ? '#dcc3a2' : '#e8d3b4', 0, 0.25 + i * 0.42, 0));
      grp.position.set(p3[0], 0, p3[1]);
      grp.rotation.y = 0.18;
      g.add(grp);
    });

    return g;
  }

  function build(jagaKamera) {
    /* logo belum siap → tunggu lalu bangun ulang (penting untuk offline & file://) */
    if (!logoTex && !logoGagal) { muatLogo(function () { build(jagaKamera); }); return; }
    /* simpan kamera supaya refresh ringan (perubahan data) tidak membuat layar melompat */
    var kx = 0, ky = 0, kz = 0, tx = 0, ty = 0, tz = 0, adaKamera = false;
    if (jagaKamera && S.camera) {
      kx = S.camera.position.x; ky = S.camera.position.y; kz = S.camera.position.z;
      if (S.controls) { tx = S.controls.target.x; ty = S.controls.target.y; tz = S.controls.target.z; }
      adaKamera = true;
    }
    var D = S.D;
    if (!D) return;
    if (S.root) { S.scene.remove(S.root); S.root = null; }
    buangSemua();
    S.rak = {}; S.pick = []; S.hit = []; S.kub = []; S.selKub = null; S.garis = [];
    var g = new THREE.Group();
    S.root = g;
    S.scene.add(g);

    var i = 0;
    hitungTata(D.rak);
    var B0 = batasRak(D.rak);
    totalW = B0.maxX - B0.minX;
    totalD = B0.maxZ - B0.minZ;

    /* ---- lantai beton terang ---- */
    var tiles = new THREE.BoxGeometry(0.98, 0.2, 0.98);
    /* Concrete: abu hangat, variation halus antar ubin supaya tidak terlihatratu */
    var cols = ['#b6b3ac', '#bfbcb5', '#adaba4', '#c4c1ba'];
    /* Lantai mengikuti AREA RAK YANG DIPAKAI + margin. Versi lama selalu
       totalW+8 (8 kolom) → kalau baru 5 rak, lantai melebar ke kanan dan
       rak jadi terdorong ke tepi layar. */
    /* Lantai TEPAT sampai tepi dinding (ruangGudang) — tidak melimpah,
       tidak ada celah. floors dan dinding satu sumber kebenaran. */
    var R = ruangGudang();
    var ox = R.cx, oz = R.cz;
    var w = Math.max(6, Math.round(R.kanan - R.kiri));
    var d = Math.max(6, Math.round(R.depan - R.belakang));
    var buckets = [[], [], [], []], fake = { v: 0 };
    for (var x = 0; x < w; x++) for (var z = 0; z < d; z++) {
      fake.v = (fake.v * 1103515245 + 12345) % 2147483648;
      buckets[Math.floor((fake.v % 4000) / 1000)].push([ox + x - w / 2 + 0.5, oz + z - d / 2 + 0.5]);
    }
    var dummy = new THREE.Object3D();
    buckets.forEach(function (arr, ci) {
      if (!arr.length) return;
      var im = new THREE.InstancedMesh(tiles, mat(cols[ci]), arr.length);
      im.receiveShadow = true;
      arr.forEach(function (p, k) {
        dummy.position.set(p[0], -0.1, p[1]); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
        dummy.updateMatrix(); im.setMatrixAt(k, dummy.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      g.add(im);
    });
    /* marka jalan (pita kuning) — satu pita per BARIS rak yang masih di
       grid otomatis. Dulu dihitung dari index/COLS, jadi begitu ada rak
       digeser ke tempat lain, pitanya masih di baris lama (melayang di
       ruang kosong). Sekarang diturunkan dari _z baris yang benar-benar ada. */
    var barisUnik = [];
    D.rak.forEach(function (r) { if (barisUnik.indexOf(r._z) < 0) barisUnik.push(r._z); });
    barisUnik.sort(function (a, b) { return a - b; });
    var gang = barisUnik.map(function (zz) { return zz - (RZ + GAPZ) / 2; });
    gang.forEach(function (zz) {
      var strip = box(totalW * 0.96, 0.03, 0.16, basic('#f2c94c'), B0.minX + totalW / 2, 0.02, zz);
      strip.castShadow = false;
      g.add(strip);
    });

    /* ---- zona: pad lantai + papan nama ---- */
    D.zona.forEach(function (zn, zi) {
      var rs = D.rak.filter(function (r) { return r.zona_id === zn.id; });
      if (!rs.length) return;
      /* Ukuran pad dari BOUNDING BOX rak zona ini, bukan jumlah rak.
         Dulu boleh karena semua rak grid rapat; begitu ada rak digeser /
         diputar, "rs.length * (RX+GAPX)" jadi melebar ke ruang kosong dan
         pad menutupi rak lain. */
      var BZ = batasRak(rs);
      var cx = (BZ.minX + BZ.maxX) / 2;
      var cz = (BZ.minZ + BZ.maxZ) / 2;
      var wc = zonaWarna(zn.kode, zi);
      var pad = box((BZ.maxX - BZ.minX) + GAPX * 0.9, 0.06, (BZ.maxZ - BZ.minZ) + GAPZ * 0.9, null, cx, 0.03, cz,
        basic(wc, { transparent: true, opacity: 0.16 }));
      pad.castShadow = false;
      g.add(pad);
      /* Tidak ada banner zona melayang — penanda sudah ada di lantai (huruf
         besar + pad + garis batas). Sprite yang dulu scale 4,6 menutupi rak. */
    });

    /* ---- opname: warna kubus ikut hasil hitung ---- */
    muatOpname();

    /* ---- rak ---- */
    var zonaIdx = {};
    D.zona.forEach(function (zn, zi) { zonaIdx[zn.id] = zi; });
    D.rak.forEach(function (r) {
      var zc = zonaWarna((D.zona.filter(function (q) { return q.id === r.zona_id; })[0] || {}).kode,
        zonaIdx[r.zona_id] || 0);
      var H = r.level_count * LVL + 0.28;
      var node = new THREE.Group();
      node.position.set(r._x, 0, r._z);
      /* Rotate 90° = memutar seluruh group, bukan tiap mesh. Semua anak
         (tiang, papan, isi, label) ikut berputar tanpa duplikasi kode.
         Footprint (_sx/_sz) sudah ditukar di hitungTata(). */
      if (r._rot) node.rotation.y = Math.PI / 2;

      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) {
        node.add(box(0.13, H, 0.13, '#7d8894', p[0] * (RX / 2 - 0.07), H / 2, p[1] * (RZ / 2 - 0.07)));
      });
      node.add(box(RX, 0.1, RZ, '#a7b1bc', 0, 0.05, 0));
      node.add(box(RX, 0.09, RZ, '#98a3ae', 0, H, 0));
      node.add(box(RX * 0.99, 0.05, 0.04, zc, 0, H + 0.07, RZ / 2 - 0.03));
      var lb = label(r.kode, 128, 96, 0.62, '#1d2b3a', 'rgba(255,255,255,.94)', zc);
      lb.position.set(0, H + 0.46, 0);
      node.add(lb);

      var per = S.D.isi[r.id] || {};
      var levelBoxes = [];
      /* Label kecil L1..Ln di tepi kiri tiap papan. Hanya rak TERPILIH yang
         labelnya terlihat — kalau semua rak diberi label, numpuk dan berat.
         `labelRak(penuh)` yang memutuskan, dipanggil dari showRak(). */
      var lvLabels = [];
      for (var lv = 1; lv <= r.level_count; lv++) {
        var y = 0.28 + (lv - 1) * LVL;
        node.add(box(RX - 0.1, 0.06, RZ - 0.08, '#9aa5b0', 0, y, 0));
        var lbLv = label('L' + lv, 64, 48, 0.17, '#0f2b46', 'rgba(255,255,255,.92)', zc);
        lbLv.position.set(-(RX / 2) - 0.13, y + 0.02, RZ / 2 - 0.16);
        lbLv.visible = false;
        node.add(lbLv);
        lvLabels.push(lbLv);
        var isi = per[lv] || [];
        var total = isi.reduce(function (s, p) { return s + p.qty; }, 0);
        /* satu kubus per PRODUK (bukan per kategori) → bisa diketuk & disorot */
        var groups = {};
        isi.forEach(function (p) {
          var k = p.produk_id || p.sku;
          if (!groups[k]) groups[k] = { pid: p.produk_id, sku: p.sku, nama: p.nama, varian: p.varian, kategori: p.kategori, qty: 0, gabung: 0 };
          groups[k].qty += p.qty;
        });
        var gl = Object.keys(groups).map(function (k) { return groups[k]; })
          .sort(function (a, b) { return b.qty - a.qty; });
        var MAKS = (detailRak(r.id) || levelDibuka(r.id, lv)) ? 999999 : MAKS_RINGKAS;
        if (gl.length > MAKS) {
          /* Gabungkan sisa ke kotak TERAKHIR yang ada. Dulu `splice(MAKS-1)`
             menghapus 8 elemen terakhir termasuk kotak terakhir itu sendiri,
             jadi gl[MAKS-1] jadi undefined — lalu `gl[MAKS-1].qty += ...`
             melempar TypeError. Effectnya FATAL: exception menghentikan build()
             di tengah, seluruh rak setelahnya tidak digambar sama sekali —
             user cuma lihat lantai. Baru terjadi mulai 9 produk per level.
             Fix: sisakan MAKS-1 kotak, gabungkan sisanya ke kotak terakhir
             yang benar-benar ada (pakai push, bukan indeks buta). */
          var sisakan = gl.slice(0, MAKS - 1);
          var sisa = gl.slice(MAKS - 1);
          var totalSisa = sisa.reduce(function (s, x) { return s + x.qty; }, 0);
          var gabung = sisa.length;
          var labelGabung = sisa.map(function (x) { return x.sku; }).slice(0, 3).join(', ');
          if (labelGabung && sisa.length > 3) labelGabung += '…';
          sisakan.push({
            pid: '__gabung__', sku: 'lainnya', nama: 'Lainnya (' + gabung + ' produk)',
            varian: '', kategori: '', qty: totalSisa, gabung: gabung,
            gabungLabel: labelGabung
          });
          gl = sisakan;
        }
        var n = gl.length;
        var bx = -(RX - 0.34) / 2;
        var perBaris = n ? isi.reduce(function (s, p) { return s + p.qty; }, 0) : 0;
        /* 🔴 TATA 2D. Dulu semua kubus ditumpuk SATU BARIS di lebar rak,
           padahal tiap level punya kedalaman (RZ * 0.62) yang terbuang.
           Untuk 40-60 produk per level itu membuat kubus sangat kecil
           (0,19 px = tak kasat mata). Sekarang dibagi jadi kolom x baris
           memakai seluruh volume rak.
           Detail on demand: rak yang SEDANG DIPILIH (atau kameranya dekat)
           menampilkan SETIAP produk satu-satu; rak lain tetap ringkas. */
        var lebar = RX - 0.34;
        var dalam = RZ * 0.62;
        var detail = detailRak(r.id);
        var nKol = n, nBar = 1;
        if (n > 8) {
          /* Rasio rak ~1,21 x 0,50 m. Kolom = sqrt(n * w/d) supaya proporsinya
             tetap watches. Grid HANYA untuk rak yang memang penuh — rak berisi
             8 atau kurang tetap satu baris persis seperti sebelumnya, supaya
             tampilan yang sudah familiar tidak berubah. */
          nKol = Math.max(1, Math.round(Math.sqrt(n * lebar / dalam)));
          nBar = Math.max(1, Math.ceil(n / nKol));
          /* Kalau baris terlalu banyak, kubus jadi pipih — turunkan kolomnya. */
          if (nBar > 3) {
            nBar = 3;
            nKol = Math.ceil(n / nBar);
          }
        }
        var wKub = (lebar / nKol) * 0.82;
        var dKub = Math.min(dalam, (dalam / nBar) * 0.82);
        gl.forEach(function (g, k2) {
          var share = perBaris ? g.qty / perBaris : 0;
          var hh = Math.min(LVL - 0.12, 0.15 + share * (LVL - 0.18));
          var kol = k2 % nKol, bar = Math.floor(k2 / nKol);
          var mx = bx + lebar * ((kol + 0.5) / nKol);
          /* Baris paling depan (bar = 0) di z terbesar — dari kamera default
             isi rak terbaca dari depan ke belakang. */
          var mz = nBar > 1 ? (dalam / 2) - dalam * ((bar + 0.5) / nBar) : 0;
          var mc = box(wKub, hh, dKub, null, mx, y + 0.03 + hh / 2, mz,
            new THREE.MeshLambertMaterial({ color: katWarna(g.kategori) }));
          /* bila ada sesi opname berjalan → warna kubus menunjukkan hasil hitung:
             hijau = cocok, merah = selisih, biru pudih = belum dihitung. */
          var om = statusOpname(r.id, g.pid, lv, slotProduk(isi, g.pid));
          if (om !== null) mc.material.color.set(om === 1 ? '#2e9e63' : om === -1 ? '#d64545' : '#5b8def');
          mc.userData = {
            rak: r.id, level: lv, pid: g.pid, sku: g.sku, nama: g.nama,
            varian: g.varian, qty: g.qty, gabung: g.gabung, om: om,
            gabungLabel: g.gabungLabel || '', detail: !!detail
          };
          levelBoxes.push(mc);
          S.kub.push(mc);
          node.add(mc);
        });
        var kotaks = {};
        isi.forEach(function (p) { if (p.slot) kotaks[p.slot] = 1; });
        var ks = Object.keys(kotaks);
        ks.forEach(function (sk, si) {
          var dv = box(0.05, LVL - 0.1, RZ - 0.1, basic('#f2a93b'), bx + (RX - 0.34) * ((si + 0.5) / ks.length), y + LVL / 2 - 0.04, 0);
          dv.castShadow = false;
          node.add(dv);
        });
      }
      S.scene.add(punya(node));
      S.rak[r.id] = { rak: r, group: node, levelBoxes: levelBoxes, label: lb, lvLabels: lvLabels, H: H, zc: zc };
    });

    /* Dinding sudah dibangun di bangunLingkungan() dengan gaya minimalis
       (2 nada, InstancedMesh) — tidak dibuat dua kali di sini. */

    /* ---- environment: atap, pilar, cat lantai, papan logo, pintu, props ---- */
    bangunLingkungan(g);
    /* Disimpan untuk TES: satu-satunya cara membuktikan tidak ada papan
       yang terkubur di dalam blok dinding. Rak tidak termasuk di sini, jadi
       yang dihitung benar-benar hanya isi lingkungan. */
    S.ling = g;

    /* ---- proxy pick per rak ---- */
    D.rak.forEach(function (r) {
      var H = r.level_count * LVL + 0.28;
      var p = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ visible: false }));
      /* skalanya _sx/_sz, bukan RX/RZ — kalau rak diputar, kotak pick harus
         ikut membesar memanjang, kalau tidak rak yang diputar jadi tidak
         bisa diketuk (atau kepakai batas rak sebelah). */
      p.scale.set(r._sx || RX, H, r._sz || RZ);
      p.position.set(r._x, H / 2, r._z);
      p.userData.rakId = r.id;
      S.scene.add(punya(p));
      S.pick.push(p);
    });

    if (adaKamera) {
      S.camera.position.set(kx, ky, kz);
      if (S.controls) S.controls.target.set(tx, ty, tz);
    } else {
      fitCam();
    }
    /* sidik jari rak: dipakai perbarui() untuk tahu apakah layout berubah */
    S.sigRak = D.rak.map(function (r) { return r.id + ':' + r.level_count; }).join('|');
    S.filterZona = null;   /* zona bisa berubah saat pindah lokasi */
    window.__S3D_OK = true;
  }

  /* Ambil sesi opname yang sedang berjalan + semua hitungannya (untuk warna kubus).
     Status di store = 'Berjalan' (kapital B). Gagal baca = tidak ada sesi. */
  function muatOpname() {
    S.omSesi = null; S.omItem = []; S.omZona = [];
    try {
      var list = (GK.opnameList && GK.opnameList()) || [];
      var s = list.filter(function (o) { return o.status === 'Berjalan'; })[0];
      if (!s) return;
      S.omSesi = s;
      S.omItem = (GK.opnameItem && GK.opnameItem(s.id)) || [];
      /* opnameProgres() mengembalikan {zona:[], total, persen} — scene butuh array */
      if (GK.opnameProgres) { var pg = GK.opnameProgres(s.id); S.omZona = (pg && pg.zona) || []; }
    } catch (e) { S.omSesi = null; S.omItem = []; S.omZona = []; }
  }
  /* persen progres satu zona (untuk gauge di lantai & legenda) */
  function zonaProgres(zonaId) {
    var z = (S.omZona || []).filter(function (x) { return x.zona_id === zonaId; })[0];
    if (!z || !z.total) return null;
    return { persen: Math.round(100 * z.sudah / z.total), sudah: z.sudah, total: z.total, cocok: z.cocok, selisih: z.selisih };
  }

  /* ============================================================
     SEGarkan tanpa mengubah tampilan (dipakai sinkron menu → 3D)
     · lokasi berubah        → bangun ulang penuh
     · hanya data isi berubah → bangun ulang, kamera TETAP
     · bukan halaman 3D      → tandai saja, bangun saat dibuka
     ============================================================ */
  function perbarui() {
    var D;
    try { D = bangunData(); } catch (e) { return false; }
    if (!D) return false;
    S.D = D;
    var rakBaru = D.rak.map(function (r) { return r.id + ':' + r.level_count; }).join('|');
    var gantiLokasi = rakBaru !== S.sigRak;
    S.sigRak = rakBaru;
    if (!S.ok || !S.root) { S.pending = true; return true; }   /* bangun nanti saat buka() */
    build(true);
    hud();
    return true;
  }

  /* dengarkan setiap GK.save() — dari mana saja (menu, 3D, scanner) */
  var jedaSync = null;
  function sinkronSegera() {
    if (jedaSync) clearTimeout(jedaSync);
    jedaSync = setTimeout(function () {
      jedaSync = null;
      if (!S.aktif) { S.pending = true; return; }
      if (!S.ok || !S.root) { if (!API.buka()) return; }
      else perbarui();
    }, 450);
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('gk:simpan', sinkronSegera);
  }

  /* ============================================================
     HUD
     ============================================================ */
  function $(id) { return document.getElementById(id); }
  function num(n) { return String(n == null ? 0 : n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function hud() {
    var r = S.D && S.D.ringkasan;
    if (!r) return;
    if ($('s3dRak')) $('s3dRak').textContent = num(r.totalRak);
    if ($('s3dLevel')) $('s3dLevel').textContent = num(r.totalLevel);
    if ($('s3dSku')) $('s3dSku').textContent = num(r.totalProduk);
    if ($('s3dPcs')) $('s3dPcs').textContent = num(r.totalUnit);
    if ($('s3dIsi')) $('s3dIsi').textContent = r.isiRak + '/' + r.totalRak;
    if ($('s3dLokasi')) $('s3dLokasi').textContent = r.lokasi;
    var ll = $('s3dLegend');
    if (ll) {
      ll.innerHTML = '';
      S.D.zona.forEach(function (zn, zi) {
        var rs = S.D.rak.filter(function (q) { return q.zona_id === zn.id; });
        var lv = rs.reduce(function (s, q) { return s + q.level_count; }, 0);
        var d = document.createElement('div');
        d.className = 'lg';
        d.setAttribute('data-zona', zn.id);
        d.title = 'Ketuk untuk menyaring zona ini';
        var pg = zonaProgres(zn.id);
        var ket = rs.length + ' rak / ' + lv + ' L';
        if (S.omSesi && pg) ket += ' · ✓' + pg.persen + '%';
        d.innerHTML = '<i style="background:' + zonaWarna(zn.kode, zi) + '"></i>' +
          esc(zn.kode + ' · ' + zn.nama) + '<b>' + ket + '</b>';
        ll.appendChild(d);
      });
    }
    /* JANGAN showRak(null): hud() jalan setiap build, dan build bisa selesai
       SETELAH fokus rak (mis. hasil scan) — panel jadi kosong lagi.
       Tampilkan sesuai rak yang sedang terpilih. */
    showRak(S.sel);
  }

  /* ============================================================
     FILTER ZONA — ketuk legenda untuk menyorot satu zona.
     Gudang 48 rak tidak mungkin di-scroll satu per satu; menyaring
     per zona membuat peta jauh lebih cepat dipakai.
     ============================================================ */
  function setFilterZona(zonaId) {
    S.filterZona = (S.filterZona === zonaId) ? null : zonaId;
    var ada = S.filterZona;
    Object.keys(S.rak).forEach(function (k) {
      var n = S.rak[k];
      var tampil = !ada || n.rak.zona_id === ada;
      n.group.visible = !!tampil && (!S.onlyFilled ||
        n.levelBoxes.some(function (m) { return m.userData.qty > 0; }) || k === (S.sel || ''));
      n.label.visible = !!tampil && S.labels;
      n.pickProxy && (n.pickProxy.visible = !!tampil);
    });
    /* pick proxy disembunyikan supaya rak tersaring tidak bisa diketuk */
    S.pick.forEach(function (p) {
      if (!p.userData || p.userData.rakId == null) return;
      var r = S.D.rak.filter(function (x) { return x.id === p.userData.rakId; })[0];
      p.visible = !ada || !r || r.zona_id === ada;
    });
    var lgd = $('s3dLegend');
    if (lgd && lgd.children) {
      Array.prototype.forEach.call(lgd.children, function (el) {
        if (el.getAttribute) el.style.opacity = (!ada || el.getAttribute('data-zona') === ada) ? '1' : '0.35';
      });
    }
    return S.filterZona;
  }

  /* ---------- highlight ---------- */
  function clearSorot() {
    (S.garis || []).forEach(lepas);
    S.garis = [];
    (S.pancaran || []).forEach(lepas);
    S.pancaran = [];
    /* Kubus yang diredupkan harus dikembalikan lagi — kalau tidak,
       setelah mengetik di kolom cari rak yang tadinya würstupid gelap
       dan tidak pernah kembali normal sampai halaman dimuat ulang. */
    if (S.kub) S.kub.forEach(function (m) {
      var mt = m && m.material;
      if (mt && mt.transparent === true && mt.opacity < 1) { mt.opacity = 1; }
      if (mt && mt.emissive && typeof mt.emissive.set === 'function') mt.emissive.set('#000000');
    });
    S.selKub = null;
    var b = $('s3dBody');
    if (b && b.querySelectorAll) b.querySelectorAll('.brg.aktif').forEach(function (e) { e.classList.remove('aktif'); });
  }
  /* garis kawat di sekeliling kubus produk.
     PENTING: kubus produk berada DI DALAM group rak, jadi mesh.position itu LOKAL.
     Garis kawat ditambahkan ke scene (world) → posisinya wajib dikonversi dulu,
     kalau tidak garisnya "lari" ke tempat lain.
     Fallback: kalau getWorldPosition tidak ada (stub test), hitung manual
     dengan menjumlahkan position sepanjang rantai parent. */
  function posisiDunia(mesh) {
    var v = new THREE.Vector3();
    if (typeof mesh.getWorldPosition === 'function') {
      mesh.getWorldPosition(v);
      return v;
    }
    /* fallback: jumlahkan komponen secara manual (stub V3 tidak punya add) */
    var x = mesh.position.x, y = mesh.position.y, z = mesh.position.z;
    var p = mesh.parent, d = 0;
    while (p && d++ < 32) {
      if (p.position) { x += p.position.x; y += p.position.y; z += p.position.z; }
      p = p.parent;
    }
    v.set ? v.set(x, y, z) : null;
    v.x = x; v.y = y; v.z = z;
    return v;
  }
  function sorot(mesh, warna) {
    /* Kotak kawat dibuat sebagai SAUDARA di group yang sama dengan kubus
       produk, pada posisi LOKAL yang sama. Dulu ia ditambahkan ke scene
       (ruang DUNIA) memakai posisiDunia() tapi ukuran dari skala LOKAL
       kubusnya — begitu rak diputar 90°, sumbu X dan Z-nya tertukar,
       jadi kotak melintang dan tidak lagi menempel pada produknya.
       Sebagai saudara di dalam group, posisi DAN orientasi ikut otomatis
       berapa pun rotasi rak, tanpa perlu menghitung quaternion. */
    var parent = mesh.parent;
    if (!parent) return null;
    var g = box(mesh.scale.x + 0.05, mesh.scale.y + 0.05, mesh.scale.z + 0.05, null,
      mesh.position.x, mesh.position.y, mesh.position.z,
      basic(warna || '#00c2ff', { wireframe: true, transparent: true, opacity: 1 }));
    g.castShadow = false; g.receiveShadow = false;
    /* Simpan skala asal supaya denyut di frame() hanya mengubah proporsi,
       bukan Menumpuk tiap frame. */
    g.userData.skalaDasar = 1;
    parent.add(punya(g));
    (S.garis = S.garis || []).push(g);
    return g;
  }
  /* ============================================================
     SOROT SPESIFIK — bikin jelas WHICH box yang sedang dicari.

     Sorot lama cuma membuat kotak kawat kuning di sekeliling kubus.
     itu belum cukup kalau rak itu bercabang: dari kamera jauh, 20 kubus
    sama-sama punya kawat kuning dan user tidak tahu mana yang
     benar-benar ia cari.

     Ditambah tiga hal:
       · PANCAR  — kolom cahaya tegak di atas kubus. Terlihat dari mana saja,
                   bahkan ketika kubusnya kecil.
       · LABEL   — SKU + jumlah, melayang tepat di atas barang.
       · REDUP   — kubus lain di level yang sama diredupkan, jadi mata
                   langsung jatuh ke satu barang yang dicari.
     ============================================================ */
  function sorotSpesifik(mesh) {
    var parent = mesh.parent;
    if (!parent) return null;
    /* Kawat kuning (sorot yang sudah ada).
       🔴 YANG DIKEMBALIKAN HARUS KAWAT INI, BUKAN mesh produk.
       highlight() memasukkan nilai balik ke S.hitKub, dan pada
       panggilan berikutnya isinya dibuang dengan lepas() — yang
       menghapus dari parent. Kalau yang dikembalikan mesh produk,
       setiap pencarian berikutnya mencabut kotak barang itu dari rak.
       Gejalanya persis seperti yang dilaporkan: kotak di dalam rak
       berhenti tampil, padahal produknya ada. */
    var kawat = sorot(mesh, '#ffcf33');
    var gx = mesh.position.x, gy = mesh.position.y, gz = mesh.position.z;
    var w = Math.max(0.02, mesh.scale.x), d = Math.max(0.02, mesh.scale.z);
    /* PANCAR: kolom cahaya, sengaja dibuat lebih tinggi dari level di atasnya
       supaya tetap terlihat walau barangnya tertutup papan rak. */
    var pancar = box(Math.max(0.03, w * 0.5), 1.05, Math.max(0.03, d * 0.5), null,
      gx, gy + 0.55, gz, basic('#ffd24a', { transparent: true, opacity: 0.35, depthWrite: false }));
    pancar.castShadow = false; pancar.receiveShadow = false;
    parent.add(punya(pancar));
    /* LABEL: SKU + qty melayang di atas pancar */
    var ud = mesh.userData || {};
    var lb = label(ud.sku + '  x' + ud.qty, 300, 84, 0.46,
      '#3a2600', 'rgba(255,224,130,.96)', '#e0a800');
    lb.position.set(gx, gy + 1.18, gz);
    parent.add(punya(lb));
    (S.pancaran = S.pancaran || []).push(pancar, lb);
    redupkanLain(mesh);
    return kawat;   /* dekorasi, bukan mesh produk */
  }
  /* Redupkan semua kubus lain pada rak+level yang sama supaya satu barang
     benar-benar menonjol. Mesh/material tiap kubus dibuat sendiri di build(),
     jadi aman diubah tanpa mengganggu kubus lain. */
  function redupkanLain(terpilih) {
    var rakId = terpilih.userData && terpilih.userData.rak;
    var lv = terpilih.userData && terpilih.userData.level;
    if (!S.kub) return;
    S.kub.forEach(function (m) {
      if (m === terpilih || !m.userData) return;
      if (m.userData.rak !== rakId || m.userData.level !== lv) return;
      var mat = m.material;
      if (!mat) return;
      if (mat.transparent !== true) { mat.transparent = true; }
      if (mat.opacity === undefined || mat.opacity > 0.30) mat.opacity = 0.30;
      if (mat.emissive && typeof mat.emissive.set === 'function') mat.emissive.set('#202020');
    });
  }
  /* sorot semua kubus satu produk di dalam rak */
  function sorotProduk(rakId, pid, warna) {
    clearSorot();
    S.kub.forEach(function (m) {
      if (m.userData.rak === rakId && m.userData.pid === pid) sorot(m, warna);
    });
  }
  /*Ketuk satu produk di panel → sorot kubusnya di 3D */
  /* Level/kotak tempat produk yang dipilih — supaya form operasi (masuk,
     pindah level, opname) bisa langsung terisi sesuai yang diketuk user. */
  function detailPilih(rakId, pid) {
    var kub = null;
    S.kub.forEach(function (m) {
      if (m.userData.rak === rakId && m.userData.pid === pid) kub = m;
    });
    if (kub) return { pid: pid, level: kub.userData.level, slot: kub.userData.slot || '' };
    var per = (S.D.isi[rakId] || {});
    for (var l = per && Object.keys(per).length ? Object.keys(per).length : 1; l >= 1; l--) {
      var arr = per[l] || [];
      for (var i = 0; i < arr.length; i++) {
        if (arr[i].produk_id === pid || arr[i].sku === pid) {
          return { pid: pid, level: Number(l), slot: arr[i].slot || '' };
        }
      }
    }
    return { pid: pid, level: 0, slot: '' };
  }

  function pilihProduk(rakId, pid, level) {
    /* NOTE: sorotProduk() memanggil clearSorot() yang mengosongkan S.selKub,
       jadi baru tandai produk terpilih SESUDAH sorot digambar. */
    sorotProduk(rakId, pid, '#00c2ff');
    S.selKub = pid;
    var d = detailPilih(rakId, pid);
    S.pilih = { rak: rakId, pid: pid, level: level || d.level, slot: d.slot };
    setBadgeKunci();
    var b = $('s3dBody');
    if (b && b.querySelectorAll) {
      b.querySelectorAll('.brg').forEach(function (e) {
        e.classList.toggle('aktif', e.dataset.pid === String(pid));
      });
      var el = b.querySelector('.brg.aktif');
      if (el && el.scrollIntoView) try { el.scrollIntoView({ block: 'nearest' }); } catch (e2) {}
    }
  }

  /* Blok "barang terpilih + kunci" — digambar ulang setiap kali pilihan berubah.
     Dipisah supaya pilihProduk() bisa memperbarui blok ini tanpa menggambar
     ulang seluruh daftar (yang bikin scroll & sorot hilang). */
  function gambarTerpilih() {
    var b = $('s3dBody');
    if (!b || !b.querySelector) return;
    var lama = b.querySelector('.s3d-terpilih');
    var rakId = S.sel;
    var p = S.pilih;
    var dipakai = (p && p.pid && rakId && (p.rak === rakId || S.kunci));
    var html;
    if (dipakai) {
      var pr = (S.D.produk || []).filter(function (x) { return x.id === p.pid; })[0];
      html = '<div class="s3d-terpilih">' +
        '<span>Terpilih: <b>' + esc(pr ? pr.sku : p.pid) + '</b> · ' +
        (p.level ? 'L' + p.level : 'rak') + (p.slot ? ' / kotak ' + esc(p.slot) : '') + '</span>' +
        '<button type="button" data-aksi="kunci" data-rak="' + rakId + '">' +
        (S.kunci ? '🔒 Terkunci' : '🔒 Kunci') + '</button></div>';
    } else {
      html = '<div class="s3d-terpilih kosong">Ketuk satu barang di daftar atau langsung di 3D untuk mengisi form operasi.</div>';
    }
    if (!lama) {
      var aksi = b.querySelector('.s3d-aksi');
      if (!aksi) { b.innerHTML = html + b.innerHTML; return; }
      aksi.parentNode ? aksi.parentNode.insertBefore(parseHTML(html), aksi) : null;
      if (!aksi.parentNode) { b.innerHTML = html + b.innerHTML; return; }
    } else {
      lama.outerHTML = html;
    }
  }
  /* parse HTML sederhana tanpa innerHTML pada elemen yang sudah ada */
  function parseHTML(html) {
    var t = document.createElement('div');
    t.innerHTML = html;
    return t.firstElementChild || t;
  }

  /* Perbarui label tombol kunci saja (dipakai saat status kunci berubah). */
  function setBadgeKunci() { gambarTerpilih(); }

  /* ============================================================
     PANEL ISI RAK — daftar barang, bisa diketuk
     ============================================================ */
  function showRak(rakId) {
    var ganti = (S.sel || null) !== (rakId || null);
    S.sel = rakId || null;
    /* Rak terpilih digambar penuh — bangun ulang kalau pindah rak. */
    if (ganti) perbaruiDetail();
    clearSorot();
    /* Label level L1..Ln hanya menyala untuk rak yang sedang dipilih.
       Semua rak sekaligus = numpuk + mahal. */
    Object.keys(S.rak).forEach(function (id) {
      var ls = S.rak[id].lvLabels;
      if (!ls) return;
      var on = (id === S.sel);
      ls.forEach(function (l) { l.visible = on; });
    });
    /* Pilihan barang lama tetap dipakai kalau dikunci; kalau tidak dikunci
       dan pindah rak, pilihan ikut pindah rak agar tidak salah operate. */
    if (S.pilih && rakId && S.pilih.rak !== rakId) {
      if (S.kunci) S.pilih.rak = rakId;
      else S.pilih = null;
    }
    var t = $('s3dTitle'), g = $('s3dTag'), b = $('s3dBody');
    if (!t || !b) return;
    if (!rakId) {
      t.textContent = 'PILIH RAK'; if (g) g.textContent = '—';
      b.innerHTML = '<div class="hint">Ketuk satu rak di 3D untuk melihat isi per level (L1 paling bawah).</div>';
      return;
    }
    var n = S.rak[rakId];
    if (!n) return;
    var r = n.rak;
    var per = S.D.isi[rakId] || {};
    var semua = [], jml = 0;
    for (var lv = 1; lv <= r.level_count; lv++) (per[lv] || []).forEach(function (p) { semua.push(p); jml += p.qty; });
    t.textContent = r.kode + '  ·  ' + r.label;
    if (g) g.textContent = r.level_count + ' level · ' + jml + ' pcs';

    var html = '';
    /* baris status opname kalau ada sesi berjalan */
    var sesi = S.omSesi;
    if (sesi) {
      var itSesi = S.omItem.filter(function (x) { return x.rak_id === rakId; });
      var cOk = 0, cSel = 0;
      itSesi.forEach(function (x) { if (Number(x.qty_fisik) === Number(x.qty_sistem)) cOk++; else cSel++; });
      html += '<div id="s3dOtomatis">✓ Opname <b>' + esc(sesi.kode) + '</b> berjalan · rak ini: ' +
        cOk + ' cocok, ' + cSel + ' selisih · ketuk <b>✓ Opname</b> untuk menghitung</div>';
    }
    /* ringkasan jumlah jenis */
    html += '<div class="s3d-ringkas"><b>' + semua.length + '</b> jenis · <b>' + jml + '</b> pcs</div>';
    /* ===== PILIHAN AKTIF + KUNCI =====
       · ketuk barang → form operasi terisi otomatis (barang + level)
       · 🔒 kunci → pilihan barang tetap dipakai walau pindah rak
       · 🔓 lepas → kembali mengikuti rak yang diketuk */
    /* blok "terpilih + kunci" disisipkan terpisah supaya bisa di-update
       tanpa menggambar ulang daftar (lihat gambarTerpilih()) */
    html += '<span id="s3dSlotTerpilih"></span>';
    /* ===== BARIS AKSI: semua operasi menulis lewat GK.* (satu jalur) ===== */
    html += '<div class="s3d-aksi">' +
      '<button type="button" data-aksi="pindah" data-rak="' + rakId + '">↔ Pindah</button>' +
      '<button type="button" data-aksi="level" data-rak="' + rakId + '">⇅ Level</button>' +
      '<button type="button" data-aksi="masuk" data-rak="' + rakId + '">＋ Masuk</button>' +
      '<button type="button" data-aksi="retur" data-rak="' + rakId + '">↩ Retur</button>' +
      '<button type="button" data-aksi="keluar" data-rak="' + rakId + '">− Keluar</button>' +
      '<button type="button" data-aksi="opname" data-rak="' + rakId + '">✓ Opname</button>' +
      '<button type="button" data-aksi="peta" data-rak="' + rakId + '">🗺 Peta</button>' +
      '</div>';
    if (!semua.length) {
      html += '<div class="hint">Rak ini masih kosong.</div>';
      b.innerHTML = html;
      gambarTerpilih();
      return;
    }
    /* tampil dari level TERATAS ke bawah, sama seperti urutan rak sungguhan */
    for (var l = r.level_count; l >= 1; l--) {
      var arr = (per[l] || []).slice().sort(function (a, c) { return String(a.sku).localeCompare(String(c.sku)); });
      var tot = arr.reduce(function (s, p) { return s + p.qty; }, 0);
      html += '<div class="lv"><em>L' + l + '</em> · ' + (tot ? tot + ' pcs' : '<i>kosong</i>') + '</div>';
      arr.forEach(function (p) {
        /* CATATAN: jangan tampilkan "total rak" di tiap baris. Satu produk yang
           ada di 2 level akan menampilkan ANGKA YANG SAMA pada dua baris
           (L1 7 pcs total 19 / L2 12 pcs total 19) → terbaca duplikat.
           quantity per level sudah terpisah; total sudah ada di header. */
        html += '<button type="button" class="brg" data-rak="' + rakId + '" data-pid="' + (p.produk_id || '') + '" data-level="' + l + '" data-slot="' + esc(p.slot || '') + '">' +
          '<span class="sku">' + esc(p.sku) + '</span>' +
          '<span class="nm">' + esc(p.nama) + (p.varian ? ' <i>[' + esc(p.varian) + ']</i>' : '') +
          ' <em class="rw" data-rw="' + (p.produk_id || '') + '">🕘</em></span>' +
          (p.slot ? '<span class="slot">kotak ' + esc(p.slot) + '</span>' : '') +
          '<span class="qt">' + p.qty + '</span>' +
          badgeOpname(rakId, p.produk_id, p.qty, l, p.slot) +
          '</button>';
      });
    }
    html += '<div class="hint" style="margin-top:6px">Ketuk nama barang → disorot di 3D. Ketuk 2× rak → dekati kamera.</div>';
    b.innerHTML = html;
    gambarTerpilih();
  }

  /* badge hasil opname di panel daftar barang (hanya saat ada sesi berjalan) */
  function badgeOpname(rakId, pid, qtyLevel, lv, sl) {
    if (!S.omSesi) return '';
    var l = Number(lv) || 0, s2 = sl || '', it = null;
    for (var i = 0; i < S.omItem.length; i++) {
      var x = S.omItem[i];
      if (x.rak_id === rakId && x.produk_id === pid &&
        (Number(x.level) || 0) === l && (x.slot || '') === s2) { it = x; break; }
    }
    if (!it) return '<span class="omt belum">fisik —</span>';
    var f = Number(it.qty_fisik), s = Number(it.qty_sistem);
    if (f === s) return '<span class="omt ok">fisik ' + f + ' ✓</span>';
    var d = f - s;
    return '<span class="omt salah">fisik ' + f + ' (' + (d > 0 ? '+' : '') + d + ')</span>';
  }

  /* ---------- cari SKU ---------- */
  function cari(q) {
    q = String(q || '').trim().toLowerCase();
    if (!q) return [];
    var cocok = S.D.produk.filter(function (p) {
      return String(p.sku).toLowerCase().indexOf(q) >= 0 ||
        String(p.nama).toLowerCase().indexOf(q) >= 0 ||
        String(p.varian).toLowerCase().indexOf(q) >= 0;
    });
    /* 🔴 Produk yang SUDAH punya posisi didahulukan.
       Master user punya SKU dobel: INX1033-6 tercatat 2 kali, tapi hanya
       satu yang punya baris posisi. Tanpa pengurutan ini, hasil pertama
       bisa jadi entri kosong — kamera terbang ke rak yang salah dan
       user melihat "barangnya tidak ada di display". */
    var adaPosisi = {};
    Object.keys(S.D.isi || {}).forEach(function (rid) {
      var per = S.D.isi[rid];
      Object.keys(per).forEach(function (lv) {
        per[lv].forEach(function (x) { adaPosisi[x.produk_id] = 1; });
      });
    });
    cocok.sort(function (a, b) {
      return (adaPosisi[b.id] ? 1 : 0) - (adaPosisi[a.id] ? 1 : 0);
    });
    return cocok.slice(0, 40);
  }
  function rakDariProduk(produkId) {
    var out = [];
    Object.keys(S.D.isi).forEach(function (rid) {
      var per = S.D.isi[rid];
      Object.keys(per).forEach(function (lv) {
        per[lv].forEach(function (p) { if (p.produk_id === produkId) out.push({ rak_id: rid, level: Number(lv), qty: p.qty }); });
      });
    });
    return out;
  }
  function highlight(list, cariAktif) {
    S.hit.forEach(lepas);
    S.hit = [];
    (S.hitKub || []).forEach(lepas);
    S.hitKub = [];
    if (!list || !list.length) return;
    /* Mesh lokasi UTAMA hasil pencarian = mesh pada indeks cariIdx. */
    var lokUtama = null;
    if (cariAktif && S.cariPid) {
      /* SELALU dihitung ulang dari mesh yang hidup, tidak mempercayai
         S.lok. Menyimpan ptr mesh antar-build adalah sumber utama
         sorotan hilang: begitu build() mengganti mesh, ptr itu mati
         tanpa error apa pun — highlight terlihat "jalan" tapi tidak
         terjadi apa-apa. */
      var segar = lokasiProduk(S.cariPid);
      if (segar.length) {
        if (S.cariIdx >= segar.length) S.cariIdx = 0;
        S.lok = segar;
        var t = segar[S.cariIdx];
        lokUtama = t ? t.mesh : null;
      } else {
        S.lok = [];
      }
    }
    var rakIds = {};
    var pidSet = {};
    list.forEach(function (p) {
      pidSet[p.id] = 1;
      rakDariProduk(p.id).forEach(function (x) { rakIds[x.rak_id] = 1; });
    });
    /* Sorot juga KUBUS PRODUK-nya (bukan cuma kotak rak), warna kuning
       supaya beda dari kotak rak biru dan gampang terlihat saat scan. */
    if (S.kub) {
      S.kub.forEach(function (m) {
        if (!m.userData || m.userData.pid == null) return;
        if (pidSet[m.userData.pid]) {
          /* Pencarian: hanya lokasi UTAMA yang dapat perlakuan penuh
             (pancar + label + redup sibling). Lokasi lain dapat kawat
             tipis tanpa pancar — kalau semuanya sama Glow-nya, user
             tidak bisa membedakan mana yang lagi dicari, dan kamera
             terlihat meleset ke box yang salah. */
          var g;
          if (cariAktif && m === lokUtama) g = sorotSpesifik(m);
          else g = sorot(m, cariAktif ? '#7fb4e8' : '#ffcf33');
          if (g) S.hitKub.push(g);
        }
      });
    }
    Object.keys(rakIds).forEach(function (rid) {
      var n = S.rak[rid];
      if (!n) return;
      /* kotak sorot ikut rotate — kalau tidak, rak yang diputar disorot
         dengan kotak yang lebih panjang ke arah lain (melintang). */
      var h = box((n.rak._sx || RX) + 0.12, n.H + 0.12, (n.rak._sz || RZ) + 0.12, null, n.rak._x, n.H / 2, n.rak._z,
        basic('#1f8fd6', { wireframe: true, transparent: true, opacity: 0.95 }));
      if (n.rak._rot) h.rotation.y = Math.PI / 2;
      h.castShadow = false; h.receiveShadow = false;
      S.scene.add(punya(h));
      S.hit.push(h);
    });
  }

  /* ---------- kamera ---------- */
  /* Framing default: sudut pandang sedikit lebih rendah & lebih dekat
     supaya gudang terasa "di dalam" dan isi rak terbaca, bukan hanya melihat atap. */
  function fitCam() {
    if (!S.camera) return;
    var a = (window.innerWidth || 390) / (window.innerHeight || 844);
    /* PUSAT & UKURAN dari rak yang benar-benar dipakai — bukan totalW/D.
       Kalau baru 5 rak, totalW tetap 8 kolom sehingga kamera Excessive jauh
       dan rak tergeser ke tepi. */
    var rs = (S.D && S.D.rak) || [];
    var B = batasRak(rs);
    var minX = B.minX, maxX = B.maxX, minZ = B.minZ, maxZ = B.maxZ, hs = 0;
    if (rs.length) hs = Math.max.apply(null, rs.map(function (r) { return r.level_count * LVL + 0.3; }));
    var cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    var lebar = Math.max(4, maxX - minX), dalam = Math.max(2.5, maxZ - minZ);
    var k = a < 1 ? 1.06 : 1.0;
    /* Jarak mengikuti lebar footprint + margin supaya SEMUA rak muat,
       dan offset lateral kecil supaya rak tidak terdorong ke tepi layar. */
    var jauh = Math.max(lebar * 0.80, dalam * 1.1) * k + 5.2;
    S.camera.position.set(cx + lebar * 0.16 * k, hs * 1.6 + lebar * 0.26 * k + 2.6, cz + jauh);
    if (S.controls) S.controls.target.set(cx, hs * 0.45 + 0.45, cz);
  }
  /* ============================================================
     ZOOM SEAMLESS — kamera BERTERBANG ke barang, bukan lompat.
     Dulu hasil cari/scan melompat langsung: showRak() + focusRak()
     mengubah posisi kamera seketika. Dari sudut pandang user itu
     terasa seperti fault kamera (scene ikut bergeser karena controls
     ikut reposisi), dan terutama di HP terasa tidak mulus.

     Di sini posisi kamera diinterpolasi tiap frame dengan
     ease-in-out cubic: mulai pelan -> cepat di tengah -> melambat
     sampai target. Terlihat seperti zoom video, bukan cut.
     ============================================================ */
  var DUR_ZOOM = 820;              /* ms; cukup supaya terasa meluncur */
  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }
  function v3(x, y, z) {
    if (THREE.Vector3) return new THREE.Vector3(x, y, z);
    return { x: x, y: y, z: z };
  }
  function salinVektor(src) {
    if (src && typeof src.clone === 'function') return src.clone();
    return v3(src ? src.x : 0, src ? src.y : 0, src ? src.z : 0);
  }
  /* Pengguna yang minta gerak diminimalkan tetap dapat hasil akhir
     yang sama, tanpa perjalanan kamera. */
  function gerakTipis() {
    try {
      return typeof matchMedia === 'function' &&
        matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) { return false; }
  }
  function terbangKe(px, py, pz, tx, ty, tz, ms) {
    if (!S.camera || !S.controls) return false;
    if (!ms || ms <= 0 || gerakTipis()) {
      S.camera.position.set(px, py, pz);
      S.controls.target.set(tx, ty, tz);
      S.terbang = null;
      return false;
    }
    S.terbang = {
      t0: performance.now(), dur: ms,
      p0: salinVektor(S.camera.position), p1: v3(px, py, pz),
      q0: salinVektor(S.controls.target), q1: v3(tx, ty, tz)
    };
    /* controls dimatikan selama terbang supaya tidak melawan
       setting posisi per frame. */
    S.controls.enabled = false;
    return true;
  }
  function berhentiTerbang() {
    S.terbang = null;
    if (S.controls) S.controls.enabled = true;
  }
  /* ============================================================
     RESOLVER LOKASI PRODUK.

     🔴 MASALAH YANG DIPERBETULKAN:
     Satu produk bisa ada di BANYAK rak/level (user sungguhan punya
     INX1033-6 di 8 posisi: B1 L1/L2/L3, A1 L1/L2, RTR L1). Dulu
     `rakDariProduk()[0]` dan `S.kub.filter(pid)[0]` sama-sama
     "ambil yang pertama" tapi mengiterasi DUA urutan berbeda, sehingga
     level yang dibuka bisa berbeda dari kubus yang dituju kamera.

     Yang lebih merusak dari sisi tampilan: SEMUA lokasi ikut diberi pancar
     dan label IDENTIK. Hasilnya user melihat 4 kolom cahaya kuning di
     4 rak berbeda, kamera mendarat di rak berqty 2 sementara tumpukan
     qty 12 berdiri 2 meter di sebelahnya dengan pancar yang sama —
     persis nyata "zoom larinya ke box yang lain".

     Perbaikan: satu lokasi jadi sorotan UTAMA, sisanya hanya penanda
     samar, dan user bisa pindah lokasi sendiri.
     ============================================================ */
  function lokasiProduk(pid) {
    /* 🔴 Hanya mesh yang MASIH menempel di scene. Mesh yang sudah dilepas
       (parent null) bisa saja masih tertinggal di S.lok —build() mengganti
       seluruh mesh rak, dan ptr yang sudah usang akan membuat
       sorotSpesifik() keluar lebih awal tanpa efek apa pun. */
    var out = (S.kub || []).filter(function (m) {
      return m.userData && m.userData.pid === pid && m.parent;
    }).map(function (m) {
      return { rak: m.userData.rak, lv: m.userData.level, qty: m.userData.qty, mesh: m };
    });
    /* Urutan TETAP supaya tidak melompat-lompat antar build:
       stok terbanyak dulu (tumpukan utama itu yang biasanya dicari),
       lalu rak, lalu level. */
    out.sort(function (a, b) {
      return (b.qty - a.qty) || a.lv - b.lv;
    });
    return out;
  }
  /* Buka level yang memuat lokasi ke-i, lalu terbang ke sana.
     mesh di-resolve ULANG setelah build karena build() membuat mesh baru. */
  function fokusLokasi(idx, ms) {
    var lok = S.lok || [];
    if (!lok.length || !S.camera) return false;
    if (idx < 0) idx = lok.length - 1;
    if (idx >= lok.length) idx = 0;
    S.cariIdx = idx;
    var t = lok[idx];
    S.bukaLv = { rak: t.rak, lv: t.lv };
    perbaruiDetail();
    /* build() bikin mesh BARU — pointer lama sudah lepas dari scene. */
    lok = lokasiProduk(S.cariPid);
    S.lok = lok;
    if (idx >= lok.length) { S.cariIdx = 0; idx = 0; }
    var mesh = lok[idx] && lok[idx].mesh;
    if (!mesh) return false;
    var v = posisiDunia(mesh);
    var d = 2.6;
    return terbangKe(v.x + d * 0.5, v.y + d * 0.55, v.z + d, v.x, v.y, v.z, ms);
  }
  /* Batalkan pencarian sepenuhnya. Tanpa ini, ketika user mengetik SKU yang
     TIDAK ADA (atau produk yang belum dipetakan), tidak terjadi apa-apa:
     kunci lokasi masih menunjuk produk sebelumnya, S.cariPid masih hidup
     sehingga sorotan produk lama muncul lagi di build berikutnya, dan
     kamera tetap di rak lama. User mengira zoom-nya meleset. */
  function batalkanCari() {
    if (!S.cariPid && !(S.lok || []).length) return false;
    S.cariPid = null;
    S.lok = [];
    S.cariIdx = 0;
    S.bukaLv = null;
    berhentiTerbang();
    clearSorot();
    tampilkanKunciLokasi();
    perbaruiDetail();
    return true;
  }
  function lokasiBerikutnya() {
    if (!S.lok || S.lok.length < 2) return;
    fokusLokasi(S.cariIdx + 1, DUR_ZOOM * 0.7);
    tampilkanKunciLokasi();
  }
  function lokasiSebelumnya() {
    if (!S.lok || S.lok.length < 2) return;
    fokusLokasi(S.cariIdx - 1, DUR_ZOOM * 0.7);
    tampilkanKunciLokasi();
  }
  /* Kunci pindah lokasi: tanpa ini user tidak akan pernah tahu barangnya
     juga ada di rak lain. */
  function tampilkanKunciLokasi() {
    var el = $('s3dLok');
    if (!el) return;
    var lok = S.lok || [];
    if (lok.length < 2) { el.innerHTML = ''; el.style.display = 'none'; return; }
    el.style.display = '';
    var t = lok[S.cariIdx] || {};
    var kode = (S.D.rak || []).filter(function (r) { return r.id === t.rak; })[0];
    el.innerHTML = '<button type="button" class="lkb" data-lok="-1">◀</button>' +
      '<span>Lokasi <b>' + (S.cariIdx + 1) + '/' + lok.length + '</b> · ' +
      (kode ? kode.kode : '?') + ' L' + t.lv + ' · <b>' + t.qty + ' pcs</b></span>' +
      '<button type="button" class="lkb" data-lok="1">▶</button>';
  }
  function focusRak(rid) {
    var n = S.rak[rid];
    if (!n || !S.camera) return;
    /* Dipanggil dari ketukan (sengaja) — berhenti dulu kalau sedang
       terbang, lalu lompat. Ketukan = perintah, harus responsif. */
    berhentiTerbang();
    var k = (window.innerWidth || 390) / (window.innerHeight || 844) < 1 ? 4.4 : 3.4;
    if (S.controls) S.controls.target.set(n.rak._x, 1.4, n.rak._z);
    S.camera.position.set(n.rak._x + k * 0.8, k, n.rak._z + k);
    /* Rak yang difokus harus digambar PENUH. Kamera baru saja bergerak,
       jadi hitung ulang perlu dipicu eksplisit — detailRak() membaca
       jarak kamera, yang tidak berubah sendiri tanpa build(). */
    S.fokus = rid;
    perbaruiDetail();
  }
  /* Hitung ulang hanya kalau MODE DETAIL benar-benar berubah. Tanpa ini,
     build() dipanggil setiap ketuk → gudang 22 rak berkedip. */
  function perbaruiDetail() {
    if (!S.ok || !S.D) return;
    var sig = (S.sel || '') + '|' + (S.fokus || '') + '|' +
      (S.bukaLv ? S.bukaLv.rak + '@' + S.bukaLv.lv : '');
    if (sig === S.sigDetail) return;
    S.sigDetail = sig;
    try {
      build();
      /* build() mengganti seluruh mesh rak. Ptr lokasi yang lama jadi mati,
         jadi daftar harus disegarkan di sini juga. */
      if (S.cariPid) S.lok = lokasiProduk(S.cariPid);
    } catch (e) {
      if (window.console && console.warn) console.warn('[GudangKu3D] detail:', e);
    }
  }

  /* ---------- loop ---------- */
  function doResize(paksa) {
    var st = $('s3dStage');
    if (!st || !S.renderer) return;
    var w = st.clientWidth || window.innerWidth;
    var h = st.clientHeight || window.innerHeight;
    if (!w || !h) return;
    if (!paksa && w === S.lastW && h === S.lastH) return;
    S.lastW = w; S.lastH = h;
    S.camera.aspect = w / h;
    S.camera.updateProjectionMatrix();
    /* pakai rasio yang sudah dipilih initGL/adaptive — jangan set ulang ke
       devicePixelRatio, itu yang bikin kanvas jadi 1,3 juta piksel */
    if (S.pixelRatio) S.renderer.setPixelRatio(S.pixelRatio);
    S.renderer.setSize(w, h, false);
  }
  /* ---------- monitor frame: turunkan kualitas kalau fps jelek ----------
     HP kelas rendah sering tidak kuat di pixelRatio 2 + shadow + devicePixelRatio 3.
     Kalau fps < 45 selama 1,5 detik → turunkan rasio piksel satu tingkat
     (1.5 → 1.25 → 1) dan perkecil peta bayangan. Tidak pernah naik lagi supaya
     tidak oscillate. */
  var NILAI_PR = [2, 1.5, 1.25, 1];
  function keNilai(n) {
    var i = Math.max(0, NILAI_PR.indexOf(n));
    var bawah = NILAI_PR.filter(function (x) { return x < n; });
    return bawah.length ? bawah[bawah.length - 1] : n;
  }
  function monitorFrame(now) {
    S.frmN = (S.frmN || 0) + 1;
    if (S.frmN < 20) return;              /* abaikan frame awal (shader compile) */
    var fps = S.frmN / Math.max(0.001, (now - S.frmT0) / 1000);
    S.fps = S.fps ? (S.fps * 0.7 + fps * 0.3) : fps;
    S.frmN = 0; S.frmT0 = now;
    if (S.fps < 45 && S.pixelRatio > 1) {
      var baru = keNilai(S.pixelRatio);
      if (baru !== S.pixelRatio) {
        S.pixelRatio = baru;
        S.renderer.setPixelRatio(baru);
        doResize(true);
        if (S.sun && S.sun.shadow && S.sun.shadow.mapSize.width > 1024) {
          S.sun.shadow.mapSize.set(1024, 1024);
          if (S.sun.shadow.map) { S.sun.shadow.map.dispose(); S.sun.shadow.map = null; }
        }
        S.fpsDipantau = true;
      }
    }
  }
  function frame(now) {
    /* Halaman tidak terlihat → jangan render sama sekali. WebView mobile
       mematikan rAF, tapi jaring pengaman setInterval tetap berjalan — tanpa
       cek ini aplikasi tetap memakai CPU di belakang layar. */
    if (document.hidden || !S.aktif) return;
    doResize();
    var dt = Math.min(0.25, (now - S.last) / 1000 || 0.016);
    S.last = now; S.lastT = now;
    if (!S.frmT0) S.frmT0 = now;
    if (S.terbang) {
      var t = (now - S.terbang.t0) / S.terbang.dur;
      if (t >= 1) t = 1;
      var e = easeInOutCubic(t);
      S.camera.position.lerpVectors(S.terbang.p0, S.terbang.p1, e);
      S.controls.target.lerpVectors(S.terbang.q0, S.terbang.q1, e);
      if (t >= 1) berhentiTerbang();
    }
    if (S.controls) S.controls.update(dt);
    if (S.awan) S.awan.rotation.y += dt * 0.006;
    if (S.hit.length) {
      var k = 1 + Math.sin(now / 220) * 0.025;
      S.hit.forEach(function (h) { h.scale.x = (RX + 0.12) * k; h.scale.z = (RZ + 0.12) * k; });
    }
    /* Kubus produk hasil cari ikut denyut — kalau tidak, kamera sudah
       berhenti tepat di atas barang tapi tidak ada yang bergerak lagi,
       user sempat berpikir zoom-nya tidak sampai. */
    if (S.hitKub && S.hitKub.length) {
      var k2 = 1 + Math.sin(now / 200) * 0.07;
      S.hitKub.forEach(function (h) {
        if (h.userData && h.userData.skalaDasar) {
          var s0 = h.userData.skalaDasar;
          h.scale.set(s0 * k2, s0, s0 * k2);
        }
      });
    }
    S.renderer.render(S.scene, S.camera);
    monitorFrame(now);
  }
  function loop() {
    if (!S.running) return;
    frame(performance.now());
    /* halaman disembunyikan → berhenti total supaya tidak membakar baterai;
       dilanjutkan lagi dari event visibilitychange. */
    if (document.hidden) { S.jeda = true; return; }
    S.jeda = false;
    requestAnimationFrame(loop);
  }
  function lanjutkan() {
    if (S.running && S.jeda) { S.jeda = false; S.last = performance.now(); requestAnimationFrame(loop); }
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', lanjutkan);
  }
  function start() {
    if (S.running || !S.ok) return;
    S.running = true;
    S.last = performance.now();
    requestAnimationFrame(loop);
    if (S.tick) clearInterval(S.tick);
    S.tick = setInterval(function () {
      if (!document.hidden && performance.now() - S.lastT > 450) frame(performance.now());   /* jaring pengaman WebView minis:// */
    }, 120);
  }
  function stop() {
    S.running = false;
    if (S.tick) { clearInterval(S.tick); S.tick = null; }
  }

  /* ---------- pick ---------- */
  var ray = null, ndc = null, downXY = null;
  function ndcDari(cx, cy) {
    var st = $('s3dStage');
    var r = st ? st.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    return { x: ((cx - r.left) / r.width) * 2 - 1, y: -((cy - r.top) / r.height) * 2 + 1, r: r };
  }
  function pickAt(cx, cy) {
    if (!ray) { ray = new THREE.Raycaster(); ndc = new THREE.Vector2(); }
    var n = ndcDari(cx, cy);
    ndc.x = n.x; ndc.y = n.y;
    ray.setFromCamera(ndc, S.camera);
    var hit = ray.intersectObjects(S.pick, false);
    return hit.length ? hit[0].object.userData.rakId : null;
  }
  /* ketuk kubus barang langsung (bukan proxy rak) */
  function pickKubus(cx, cy) {
    if (!ray) { ray = new THREE.Raycaster(); ndc = new THREE.Vector2(); }
    if (!S.kub || !S.kub.length) return null;
    var n = ndcDari(cx, cy);
    ndc.x = n.x; ndc.y = n.y;
    ray.setFromCamera(ndc, S.camera);
    var hit = ray.intersectObjects(S.kub, false);
    return hit.length ? hit[0].object.userData : null;
  }

  /* ============================================================
     KETUK KANVAS — inilah yang bikin rak bisa diklik
     · 1 ketuk  → tampilkan isi rak di panel
     · 2 ketuk  → dekati rak (kamera)
     · ketuk kubus → tampilkan rak itu + sorot barang tsb
     ============================================================ */
  var tapTerakhir = 0, tapRakTerakhir = null;
  function bindKanvas() {
    var cv = S.renderer && S.renderer.domElement;
    if (!cv || cv.__gkBind) return;
    cv.__gkBind = true;
    cv.addEventListener('pointerdown', function (e) { downXY = [e.clientX, e.clientY]; }, { passive: true });
    cv.addEventListener('pointercancel', function () { downXY = null; }, { passive: true });
    cv.addEventListener('pointerup', function (e) {
      if (!downXY) return;
      var moved = Math.sqrt((e.clientX - downXY[0]) * (e.clientX - downXY[0]) + (e.clientY - downXY[1]) * (e.clientY - downXY[1]));
      downXY = null;
      if (moved > 8) return;                    /* itu geser kamera, bukan ketuk */

      var kubus = pickKubus(e.clientX, e.clientY);
      var id = kubus ? kubus.rak : pickAt(e.clientX, e.clientY);
      if (!id) { showRak(null); return; }

      var now = e.timeStamp || Date.now();
      if (S.sel === id && tapRakTerakhir === id && now - tapTerakhir < 450) {
        focusRak(id);                           /* ketuk 2× → dekati */
        tapTerakhir = 0; tapRakTerakhir = null;
        return;
      }
      tapTerakhir = now; tapRakTerakhir = id;
      showRak(id);
      if (kubus && kubus.pid) pilihProduk(id, kubus.pid, kubus.level);
    }, { passive: true });
  }

  /* ============================================================
     API
     ============================================================ */
  function bangunUlang() {
    if (!initGL()) { tampilGagal(); return false; }
    try {
      S.D = bangunData();
    } catch (e) {
      S.gagal = 'Gagal baca data: ' + (e && e.message);
      tampilGagal(); return false;
    }
    if (!S.D) { S.gagal = 'Belum ada lokasi/rak. Buat Master Rak dulu.'; tampilGagal(); return false; }
    /* Bangun scene di try/catch. DULU build() dipanggil polos — kalau satu rak
      ikin exception (mis. kubus produk di rak yang isinya > MAKS), seluruh
       rak berikutnya TIDAK digambar dan user cuma melihat lantai tanpa
       penjelasan apa pun. Sekarang yang gagal ditampilkan sebagai pesan,
       dan sisa rak tetap dibangun. */
    try {
      build();
    } catch (e) {
      S.gagal = 'Ada rak yang gagal digambar: ' + (e && e.message ? e.message : e);
      try { tampilGagal(); } catch (e2) { }
      if (window.console && console.warn) console.warn('[GudangKu3D] build gagal:', e);
    }
    hud();
    S.ok = true;
    /* 🔴 SOROTAN HARUS HIDUP SETELAH BUILD ULANG.
       Setiap GK.save() (dari menu, scanner, atau tab lain) memicu
       sinkronSegera() -> perbarui() -> build(), dan build() membuat ulang
       semua mesh rak. Tanpa langkah ini, pancar + label + redupkan yang
       baru saja dibuat untuk hasil pencarian HANGUS diam-diam — user
       mengetik SKU, lalu barangnya tiba-tiba tidak lagi disorot tanpa
       ada yang berubah di layar. */
    if (S.cariPid) {
      try {
        var pDicari = (S.D.produk || []).filter(function (x) { return x.id === S.cariPid; })[0];
        /* lokasiProduk() harus dihitung dari mesh BARU — daftar lama
           menunjuk ke mesh yang sudah lepas dari scene. */
        S.lok = lokasiProduk(S.cariPid);
        if (pDicari) highlight([pDicari], true);
        tampilkanKunciLokasi();
      } catch (e) {
        if (window.console && console.warn) console.warn('[GudangKu3D] sorot ulang:', e);
      }
    }
    var boot = $('s3dBoot');
    if (boot) boot.className = 'hide';
    if ($('s3dPanel')) $('s3dPanel').classList.add('siang');
    bindKanvas();
    return true;
  }
  function tampilGagal() {
    var b = $('s3dBoot');
    if (b) { b.className = 'bad'; b.textContent = '3D tidak bisa dibuka\n' + (S.gagal || 'tidak diketahui'); }
  }

  var API = {
    buka: function () {
      var pg = $('page-3d');
      if (pg) pg.classList.add('active');
      if (document.body) document.body.classList.add('mode-3d');
      S.aktif = true;
      /* kalau cabang aktif berubah → bangun ulang scene */
      var lok = S.D && S.D.lokasi ? S.D.lokasi.id : null;
      var lokNow = (GK.getLokasiAktif && GK.getLokasiAktif()) || lok;
      if (!S.ok || !S.root || lokNow !== lok || S.pending) {
        S.pending = false;
        if (!bangunUlang()) return;
      } else {
        doResize();
      }
      start();
    },
    tutup: function () {
      S.aktif = false;
      if (document.body) document.body.classList.remove('mode-3d');
      stop();
    },
    aktif: function () { return S.aktif; },
    /* dipanggil pindahPage() */
    onPage: function (nama) {
      if (nama === '3d') API.buka(); else if (S.aktif) API.tutup();
    },
    bangunUlang: function () {
      if (!S.ok) return API.buka();
      return bangunUlang();
    },
    setJam: function (v) { setJam(v); },
    filterZona: function (z) { return setFilterZona(z); },
    /* mulai sesi opname bercakupan satu zona, lalu alihkan ke 3D */
    opnameZona: function (zonaId) {
      if (!zonaId) return null;
      var z = (S.D.zona || []).filter(function (x) { return x.id === zonaId; })[0];
      var o = GK.opnameMulai((S.D.lokasi || {}).id, 'Zona ' + (z ? z.kode + ' · ' + z.nama : zonaId), 'Dari 3D', zonaId);
      if (S.omSesi) S.omSesi = null;
      perbarui();
      return o;
    },
    progresZona: function () { return S.omZona || []; },
    filterAktif: function () { return S.filterZona; },
    /* segarkan isi 3D setelah data berubah dari mana pun (menu, scanner, 3D) */
    perbarui: function () { return perbarui(); },
    /* buka 3D lalu kamera fokus ke satu rak (dipakai menu Peta / Laporan) */
    fokus: function (rakId) {
      API.buka();
      showRak(rakId);
      focusRak(rakId);
      return true;
    },
    /* Denah 2D (app.js) memakai DIMENSI YANG SAMA PERSIS dengan 3D.
       Kalau app.js menyalin angka sendiri, denah dan 3D diam-diam berbeda
       begitu RX/GAPX diubah — rak terlihat cocok di denah tapi meleset di 3D. */
    dimRak: function () { return { COLS: COLS, RX: RX, RZ: RZ, GAPX: GAPX, GAPZ: GAPZ, LVL: LVL }; },
    /* hitungTata dipakai denah supaya posisi grid di denah == posisi grid di 3D */
    tataGrid: function (rak) { return hitungTata(rak.slice()); },
    bentrok: function (a, b) { return rakBentrok(a, b); },
    /* untuk uji headless */
    _S: S, _palet: palet, _bangunData: bangunData, _pickAt: pickAt, _showRak: showRak, _pilihProduk: pilihProduk, _pickKubus: pickKubus, _perbarui: perbarui,
    _sorotProduk: sorotProduk, _sorot: sorot, _hitungTata: hitungTata, _keputusanPapan: keputusanPapan,
    _frame: frame, _terbangKe: terbangKe, _fokusLokasiJepit: function (i, ms) { return fokusLokasi(i, ms); },
    _lokasiProduk: lokasiProduk, _fokusLokasi: fokusLokasi, _kunciLokasi: tampilkanKunciLokasi, _berhentiTerbang: berhentiTerbang, _ease: easeInOutCubic
  };
  window.Scene3D = API;

  /* ---------- event UI (didelegasi, sekali jalan) ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    var mb = $('s3dMenu');
    if (mb) {
      mb.addEventListener('click', function () {
        if (typeof bukaDrawer === 'function') bukaDrawer(true);
      });
    }
    var jam = $('s3dJam');
    if (jam) {
      jam.addEventListener('input', function () { setJam(jam.value); });
    }
    var elLok = $('s3dLok');
    if (elLok) {
      elLok.addEventListener('click', function (e) {
        var b = e.target && e.target.closest ? e.target.closest('[data-lok]') : null;
        if (!b) return;
        var d = Number(b.getAttribute('data-lok'));
        if (d > 0) lokasiBerikutnya(); else if (d < 0) lokasiSebelumnya();
      });
    }
    var q = $('s3dCari');
    if (q) {
      q.addEventListener('input', function () {
        var l = cari(q.value);
        var ketik = q.value.trim();
        if ($('s3dHits')) {
          $('s3dHits').textContent = ketik.length > 1
            ? (l.length ? l.length + ' SKU' : '✕ tidak ditemukan')
            : '';
        }
        /* KOLOM DIKOSONGKAN = pengguna membatalkan pencarian.
           Dulu state dibiarkan utuh: S.cariPid tetap terisi, jadi ketika
           SKU yang sama di-scan ulang guard `pidBaru !== S.cariPid`
           menahannya — tidak ada zoom, tidak ada pancar, tidak ada box
           yang muncul. Rasanya "sekali jalan, lalu mati". */
        if (!ketik && l.length === 0) {
          batalkanCari();
          var te = $('s3dTitle'), ge = $('s3dTag'), be = $('s3dBody');
          if (te) te.textContent = '';
          if (ge) ge.textContent = '';
          if (be) be.innerHTML = '';
        }
        /* TIDAK KETEMU — bersihkan semuanya. Ini jalur yang paling sering
           terjadi di usage nyata: user mengetik SKU dari iNOX yang belum
           pernah diimpor ke GudangKu. */
        if (!l.length && ketik.length > 1) {
          batalkanCari();
          var tt = $('s3dTitle'), gg = $('s3dTag'), bb = $('s3dBody');
          if (tt) tt.textContent = ketik;
          if (gg) gg.textContent = 'tidak ada di GudangKu';
          if (bb) {
            bb.innerHTML = '<div class="hint">' +
              'SKU <b>' + ketik.replace(/</g, '&lt;') + '</b> tidak ada di daftar produk GudangKu. ' +
              'GudangKu hanya berisi <b>' + (S.D.produk ? S.D.produk.length : 0) +
              ' produk</b> — bukan seluruh katalog iNOX.<br><br>' +
              'Kalau SKU ini benar-benar ada di iNOX, produknya belum pernah ' +
              'diimpor ke sini. Impor dulu di menu <b>Produk → Impor Produk Saja</b> ' +
              '(bisa dari CSV/Excel), atau daftarkan langsung di menu Produk.' +
              '</div>';
          }
          return;
        }
        /* showRak() memanggil clearSorot() — jadi panggil DULU, sorot sesudahnya.
           Kalau highlight dulu, kotak kuning produk langsung terhapus lagi. */
        if (l.length) {
          var pos = rakDariProduk(l[0].id);
          /* Guard: jangan mulai ulang perjalanan yang sama. Tanpa ini setiap
             huruf yang diketik mengulang perjalanan kamera dari nol dan
             geraknya bergetar, bukan mulus. */
          var pidBaru = pos.length ? l[0].id : null;
          if (pos.length) {
            showRak(pos[0].rak_id);
            if (pidBaru !== S.cariPid) {
              S.cariPid = pidBaru;
              /* Resolver lokasi dipakai SEBELUM menentukan level yang
                 dibuka, supaya level yang dibuka dan kubus yang dituju
                 kamera dijamin berasal dari daftar yang sama. */
              S.lok = lokasiProduk(pidBaru);
              if (!S.lok.length) { focusRak(pos[0].rak_id); }
              else if (!fokusLokasi(0, DUR_ZOOM)) focusRak(pos[0].rak_id);
              /* Kunci harus tampil SEKARANG juga — kalau hanya di
                 bangunUlang(), user tidak pernah melihatnya karena
                 pencarian tidak selalu memicu build. */
              tampilkanKunciLokasi();
              /* Kunci harus tampil SEKARANG juga — kalau hanya di
                 bangunUlang(), user tidak pernah melihatnya karena
                 pencarian tidak selalu memicu build. */
              tampilkanKunciLokasi();
            }
          }
          else {
            /* Produk ADA di master tapi belum punya baris posisi. Sama
               berbahaya dengan "tidak ditemukan": kalau state pencarian
               lama dibiarkan, kamera tetap parked di rak produk
               sebelumnya dan kunci lokasi masih menunjuk ke sana — user
               mengira aplikasinya mengantar ke box yang salah. */
            batalkanCari();
            var t = $('s3dTitle'), g = $('s3dTag'), b = $('s3dBody');
            if (t) t.textContent = l[0].sku + ' · ' + l[0].nama;
            if (g) g.textContent = 'belum dipetakan';
            if (b) {
              var lokNama = '';
              try {
                var lAktif = (typeof GK !== 'undefined' && GK.getLokasiAktif) ? GK.getLokasiAktif() : null;
                var rLok = (S.D.lokasi || []).filter(function (x) { return x.id === lAktif; })[0];
                lokNama = rLok ? (rLok.nama || rLok.kode || '') : '';
              } catch (e) { }
              b.innerHTML = '<div class="hint">' +
                '<b>' + String(l[0].sku).replace(/</g, '&lt;') + '</b> ada di daftar produk, ' +
                'tapi <b>tidak ada stoknya</b> di lokasi yang sedang dibuka' +
                (lokNama ? ' (<b>' + lokNama + '</b>)' : '') + '.<br><br>' +
                'Artinya produk ini tercatat, tetapi belum ada baris <i>posisi</i> ' +
                'di rak mana pun pada lokasi ini — jadi memang tidak ada yang bisa ' +
                'ditunjukkan di 3D. Kalau barangnya sebenarnya ada di rak, masukkan lewat ' +
                'menu <b>Stok → Tambah Stok</b>, atau pindah lokasi dulu di menu Peta.' +
                '</div>';
            }
          }
        }
        highlight(l, true);
      });
    }
    var ctrls = $('s3dCtrls');
    if (ctrls) {
      ctrls.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('button') : null;
        if (!b) return;
        var a = b.dataset.act;
        if (a === 'reset') { fitCam(); showRak(null); highlight([]); S.cariPid = null; S.bukaLv = null; S.lok = []; S.cariIdx = 0; tampilkanKunciLokasi(); perbaruiDetail(); }
        if (a === 'top') { S.camera.position.set(0.1, Math.max(totalW, totalD) * 1.6, 0.01); if (S.controls) S.controls.target.set(0, 0, 0); }
        if (a === 'iso') { fitCam(); }
        if (a === 'isi') {
          S.onlyFilled = !S.onlyFilled;
          b.classList.toggle('off', S.onlyFilled);
          Object.keys(S.rak).forEach(function (k) {
            var n = S.rak[k];
            var filled = n.levelBoxes.some(function (m) { return m.userData.qty > 0; });
            n.group.visible = !S.onlyFilled || filled || k === (S.sel || '');
          });
        }
        if (a === 'label') {
          S.labels = !S.labels;
          b.classList.toggle('off', S.labels);
          Object.keys(S.rak).forEach(function (k) { S.rak[k].label.visible = S.labels; });
        }
        if (a === 'rebuild') { API.bangunUlang(); }
      });
    }
    var clr = $('s3dClear');
    if (clr) {
      clr.addEventListener('click', function () {
        if (q) q.value = '';
        if ($('s3dHits')) $('s3dHits').textContent = '';
        /* Sama seperti kolom dikosongkan: reset penuh. Dulu hanya
           highlight([]) + showRak(null) — cariPid & bukaLv tetap hidup
           sehingga scan berikutnya tidak bereaksi. */
        batalkanCari();
        showRak(null);
      });
    }
    /* ketuk legenda zona → filter zona */
    var lgd = $('s3dLegend');
    if (lgd) {
      lgd.addEventListener('click', function (e) {
        var el = e.target.closest ? e.target.closest('[data-zona]') : null;
        if (!el) return;
        var z = setFilterZona(el.getAttribute('data-zona'));
        if (z) toast('🎯 Disaring: ' + el.textContent.replace(/\s+/g, ' ').trim());
        else toast('🎯 Semua zona tampil');
      });
    }
    /* ketuk barang di panel isi rak → sorot kubusnya di 3D */
    var body = $('s3dBody');
    if (body) {
      /* 1) tombol aksi rak (pindah/level/masuk/keluar/opname/peta) */
      body.addEventListener('click', function (e) {
        var a = e.target.closest ? e.target.closest('[data-aksi]') : null;
        if (!a) return;
        var aksi = a.getAttribute('data-aksi');
        var rakId = a.getAttribute('data-rak') || S.sel;
        if (!rakId) return;
        e.stopPropagation();
        if (aksi === 'kunci') {
          S.kunci = !S.kunci;
          toast(S.kunci ? '🔒 Pilihan barang dikunci' : '🔓 Kunci dilepas');
          showRak(rakId);
          return;
        }
        /* kirim barang+level yang sedang dipilih supaya form terisi otomatis */
        var p = S.pilih;
        var pilihan = (p && p.pid && (p.rak === rakId || S.kunci))
          ? { pid: p.pid, level: p.level, slot: p.slot } : null;
        if (window.Scene3DOps && window.Scene3DOps.buka) window.Scene3DOps.buka(aksi, rakId, pilihan);
      });
      /* 2) ketuk ikon 🕘 di baris barang → buka riwayat barang */
      body.addEventListener('click', function (e) {
        var rw = e.target.closest ? e.target.closest('[data-rw]') : null;
        if (!rw) return;
        e.stopPropagation();
        if (window.GKAlur) window.GKAlur.riwayatBarang(rw.getAttribute('data-rw'));
        else toast('Riwayat belum siap');
      });
      /* 3) ketuk barang → sorot di 3D */
      body.addEventListener('click', function (e) {
        var t = e.target.closest ? e.target.closest('.brg') : null;
        if (!t) return;
        pilihProduk(t.dataset.rak, t.dataset.pid, Number(t.dataset.level) || 0);
      });
    }
    /* tombol fokus di panel */
    var fk = $('s3dFokus');
    if (fk) fk.addEventListener('click', function () { if (S.sel) focusRak(S.sel); });
    /* resize: WebView minis:// sering tidak fire resize */
    window.addEventListener('resize', doResize);
    if (window.visualViewport && window.visualViewport.addEventListener) window.visualViewport.addEventListener('resize', doResize);
  });
})();