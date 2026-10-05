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
    D: null, rak: {}, pick: [], hit: [],
    sel: null, labels: true, onlyFilled: false, jam: 13,
    sun: null, amb: null, hemi: null,
    lastW: 0, lastH: 0, last: 0, lastT: 0, tick: null, dog: null
  };

  var ZONE_COL = { A: '#2d8fd5', B: '#22a06b', C: '#e0872a', D: '#8b5cd6' };
  var ZONE_FALLBACK = ['#2d8fd5', '#22a06b', '#e0872a', '#8b5cd6', '#d1435b', '#0f8f9c', '#7a7f2a', '#4a5b8c'];
  var KAT_COL = { SPAREPART: '#f0821e', ACCESORIS: '#63b83a', AKSESORIS: '#63b83a', LCD: '#2f7fd1', BATTERY: '#c94f2e' };
  function zonaWarna(kode, i) { return ZONE_COL[kode] || ZONE_FALLBACK[i % ZONE_FALLBACK.length]; }
  function katWarna(k) { return KAT_COL[k] || '#f0821e'; }

  /* ---------- geometri ---------- */
  var COLS = 8, RX = 1.55, RZ = 0.8, GAPX = 0.42, GAPZ = 1.5, LVL = 0.44;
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
        zona_id: p.rak.zona_id, label: p.label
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
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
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

    /* langit: sprite besar di belakang + awan tipis */
    var sky = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 16),
      new THREE.MeshBasicMaterial({ color: '#e8f4fc', side: THREE.BackSide, fog: false }));
    S.scene.add(sky);
    S.skyMesh = sky;

    var awan = new THREE.Group();
    var cm = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, fog: false });
    var rnd = 20261006;
    function R() { rnd = (rnd * 1103515245 + 12345) % 2147483648; return rnd / 2147483648; }
    for (var i = 0; i < 14; i++) {
      var g = new THREE.Group();
      var n = 3 + Math.floor(R() * 3);
      for (var j = 0; j < n; j++) {
        var s = 6 + R() * 9;
        var b = new THREE.Mesh(BOX, cm);
        b.scale.set(s, s * 0.42, s * 0.7);
        b.position.set(j * s * 0.62, Math.sin(j) * 1.6, 0);
        g.add(b);
      }
      g.position.set((R() - 0.5) * 150, 34 + R() * 26, (R() - 0.5) * 150);
      awan.add(g);
    }
    S.scene.add(awan);
    S.awan = awan;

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

  function build() {
    var D = S.D;
    if (!D) return;
    if (S.root) { S.scene.remove(S.root); S.root = null; }
    S.rak = {}; S.pick = []; S.hit = []; S.kub = []; S.selKub = null;
    var g = new THREE.Group();
    S.root = g;
    S.scene.add(g);

    var i = 0;
    D.rak.forEach(function (r) {
      r._i = i++;
      var col = r._i % COLS, row = Math.floor(r._i / COLS);
      r._x = (col - (COLS - 1) / 2) * (RX + GAPX);
      r._z = (row - (Math.ceil(D.rak.length / COLS) - 1) / 2) * (RZ + GAPZ);
    });
    totalW = COLS * (RX + GAPX);
    totalD = Math.ceil(D.rak.length / COLS) * (RZ + GAPZ);

    /* ---- lantai beton terang ---- */
    var tiles = new THREE.BoxGeometry(0.98, 0.2, 0.98);
    var cols = ['#c9ced4', '#d0d5db', '#c3c8cf', '#d6dade'];
    var buckets = [[], [], [], []], fake = { v: 0 }, w = Math.round(totalW + 8), d = Math.round(totalD + 8);
    for (var x = 0; x < w; x++) for (var z = 0; z < d; z++) {
      fake.v = (fake.v * 1103515245 + 12345) % 2147483648;
      buckets[Math.floor((fake.v % 4000) / 1000)].push([x - w / 2 + 0.5, z - d / 2 + 0.5]);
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
    /* marka jalan (pita kuning) */
    var gang = [];
    for (var rr = 0; rr < Math.ceil(D.rak.length / COLS); rr++) {
      var zz = (rr - (Math.ceil(D.rak.length / COLS) - 1) / 2) * (RZ + GAPZ) - (RZ + GAPZ) / 2;
      gang.push(zz);
    }
    gang.forEach(function (zz) {
      var strip = box(totalW * 0.96, 0.03, 0.16, basic('#f2c94c'), 0, 0.02, zz);
      strip.castShadow = false;
      g.add(strip);
    });

    /* ---- zona: pad lantai + papan nama ---- */
    D.zona.forEach(function (zn, zi) {
      var rs = D.rak.filter(function (r) { return r.zona_id === zn.id; });
      if (!rs.length) return;
      var cx = rs.reduce(function (s, r) { return s + r._x; }, 0) / rs.length;
      var cz = rs.reduce(function (s, r) { return s + r._z; }, 0) / rs.length;
      var wc = zonaWarna(zn.kode, zi);
      var pad = box(rs.length * (RX + GAPX) * 0.95, 0.06, (RZ + GAPZ) * 0.86, null, cx, 0.03, cz,
        basic(wc, { transparent: true, opacity: 0.16 }));
      pad.castShadow = false;
      g.add(pad);
      var sign = label(zn.kode + ' · ' + String(zn.nama).toUpperCase(), 512, 72, 4.6, '#ffffff', wc, wc);
      sign.position.set(cx, 1.15, cz + (RZ + GAPZ) * 0.62);
      g.add(sign);
    });

    /* ---- rak ---- */
    var zonaIdx = {};
    D.zona.forEach(function (zn, zi) { zonaIdx[zn.id] = zi; });
    D.rak.forEach(function (r) {
      var zc = zonaWarna((D.zona.filter(function (q) { return q.id === r.zona_id; })[0] || {}).kode,
        zonaIdx[r.zona_id] || 0);
      var H = r.level_count * LVL + 0.28;
      var node = new THREE.Group();
      node.position.set(r._x, 0, r._z);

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
      for (var lv = 1; lv <= r.level_count; lv++) {
        var y = 0.28 + (lv - 1) * LVL;
        node.add(box(RX - 0.1, 0.06, RZ - 0.08, '#9aa5b0', 0, y, 0));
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
        var MAKS = 8;
        if (gl.length > MAKS) {
          var sisa = gl.splice(MAKS - 1);
          gl[MAKS - 1].qty += sisa.reduce(function (s, x) { return s + x.qty; }, 0);
          gl[MAKS - 1].gabung += sisa.length;
        }
        var n = gl.length;
        var bx = -(RX - 0.34) / 2;
        var perBaris = n ? isi.reduce(function (s, p) { return s + p.qty; }, 0) : 0;
        gl.forEach(function (g, k2) {
          var share = perBaris ? g.qty / perBaris : 0;
          var hh = Math.min(LVL - 0.12, 0.15 + share * (LVL - 0.18));
          var mx = bx + (RX - 0.34) * ((k2 + 0.5) / n);
          var mc = box((RX - 0.34) / n * 0.82, hh, RZ * 0.62, null, mx, y + 0.03 + hh / 2, 0,
            new THREE.MeshLambertMaterial({ color: katWarna(g.kategori) }));
          mc.userData = {
            rak: r.id, level: lv, pid: g.pid, sku: g.sku, nama: g.nama,
            varian: g.varian, qty: g.qty, gabung: g.gabung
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
      S.scene.add(node);
      S.rak[r.id] = { rak: r, group: node, levelBoxes: levelBoxes, label: lb, H: H, zc: zc };
    });

    /* ---- dinding gudang terang + pintu + atap gentar ---- */
    var wall = new THREE.Group();
    var Hw = 5;
    for (var xx = -Math.round(totalW / 2) - 4; xx <= Math.round(totalW / 2) + 4; xx++)
      for (var yy = 0; yy < Hw; yy++)
        wall.add(box(1, 1, 1, ((xx + yy) % 2) ? '#dde2e8' : '#d4dae1', xx, yy + 0.5, -Math.round(totalD / 2) - 4));
    for (var zq = -Math.round(totalD / 2) - 3; zq <= Math.round(totalD / 2) + 3; zq++)
      for (var y2 = 0; y2 < Hw; y2++)
        wall.add(box(1, 1, 1, y2 < 2 ? '#c3d6e6' : '#d9dee4', Math.round(totalW / 2) + 4, y2 + 0.5, zq));
    /* pita garis SAFETY di dinding */
    for (var yy3 = 1; yy3 < 2; yy3++)
      wall.add(box(totalW + 9, 0.18, 0.06, basic('#f2c94c'), 0, yy3 + 0.5, -Math.round(totalD / 2) - 3.5));
    S.scene.add(wall);

    /* ---- proxy pick per rak ---- */
    D.rak.forEach(function (r) {
      var H = r.level_count * LVL + 0.28;
      var p = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ visible: false }));
      p.scale.set(RX, H, RZ);
      p.position.set(r._x, H / 2, r._z);
      p.userData.rakId = r.id;
      S.scene.add(p);
      S.pick.push(p);
    });

    fitCam();
    window.__S3D_OK = true;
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
        d.innerHTML = '<i style="background:' + zonaWarna(zn.kode, zi) + '"></i>' +
          esc(zn.kode + ' · ' + zn.nama) + '<b>' + rs.length + ' rak / ' + lv + ' L</b>';
        ll.appendChild(d);
      });
    }
    showRak(null);
  }

  /* ---------- highlight ---------- */
  function clearSorot() {
    (S.garis || []).forEach(function (g) { S.scene.remove(g); });
    S.garis = [];
    S.selKub = null;
    var b = $('s3dBody');
    if (b && b.querySelectorAll) b.querySelectorAll('.brg.aktif').forEach(function (e) { e.classList.remove('aktif'); });
  }
  /* garis kawat di sekeliling kubus produk */
  function sorot(mesh, warna) {
    var g = box(mesh.scale.x + 0.05, mesh.scale.y + 0.05, mesh.scale.z + 0.05, null,
      mesh.position.x, mesh.position.y, mesh.position.z,
      basic(warna || '#00c2ff', { wireframe: true, transparent: true, opacity: 1 }));
    g.castShadow = false; g.receiveShadow = false;
    S.scene.add(g);
    (S.garis = S.garis || []).push(g);
    return g;
  }
  /* sorot semua kubus satu produk di dalam rak */
  function sorotProduk(rakId, pid, warna) {
    clearSorot();
    S.kub.forEach(function (m) {
      if (m.userData.rak === rakId && m.userData.pid === pid) sorot(m, warna);
    });
  }
  /*Ketuk satu produk di panel → sorot kubusnya di 3D */
  function pilihProduk(rakId, pid) {
    /* NOTE: sorotProduk() memanggil clearSorot() yang mengosongkan S.selKub,
       jadi baru tandai produk terpilih SESUDAH sorot digambar. */
    sorotProduk(rakId, pid, '#00c2ff');
    S.selKub = pid;
    var b = $('s3dBody');
    if (b && b.querySelectorAll) {
      b.querySelectorAll('.brg').forEach(function (e) {
        e.classList.toggle('aktif', e.dataset.pid === String(pid));
      });
      var el = b.querySelector('.brg.aktif');
      if (el && el.scrollIntoView) try { el.scrollIntoView({ block: 'nearest' }); } catch (e2) {}
    }
  }

  /* ============================================================
     PANEL ISI RAK — daftar barang, bisa diketuk
     ============================================================ */
  function showRak(rakId) {
    S.sel = rakId || null;
    clearSorot();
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
    /* ringkasan jumlah jenis */
    html += '<div class="s3d-ringkas"><b>' + semua.length + '</b> jenis · <b>' + jml + '</b> pcs</div>';
    if (!semua.length) {
      html += '<div class="hint">Rak ini masih kosong.</div>';
      b.innerHTML = html;
      return;
    }
    /* tampil dari level TERATAS ke bawah, sama seperti urutan rak sungguhan */
    for (var l = r.level_count; l >= 1; l--) {
      var arr = (per[l] || []).slice().sort(function (a, c) { return String(a.sku).localeCompare(String(c.sku)); });
      var tot = arr.reduce(function (s, p) { return s + p.qty; }, 0);
      html += '<div class="lv"><em>L' + l + '</em> · ' + (tot ? tot + ' pcs' : '<i>kosong</i>') + '</div>';
      arr.forEach(function (p) {
        html += '<button type="button" class="brg" data-rak="' + rakId + '" data-pid="' + (p.produk_id || '') + '">' +
          '<span class="sku">' + esc(p.sku) + '</span>' +
          '<span class="nm">' + esc(p.nama) + (p.varian ? ' <i>[' + esc(p.varian) + ']</i>' : '') + '</span>' +
          (p.slot ? '<span class="slot">kotak ' + esc(p.slot) + '</span>' : '') +
          '<span class="qt">' + p.qty + '</span></button>';
      });
    }
    html += '<div class="hint" style="margin-top:6px">Ketuk nama barang → disorot di 3D. Ketuk 2× rak → dekati kamera.</div>';
    b.innerHTML = html;
  }

  /* ---------- cari SKU ---------- */
  function cari(q) {
    q = String(q || '').trim().toLowerCase();
    if (!q) return [];
    return S.D.produk.filter(function (p) {
      return String(p.sku).toLowerCase().indexOf(q) >= 0 ||
        String(p.nama).toLowerCase().indexOf(q) >= 0 ||
        String(p.varian).toLowerCase().indexOf(q) >= 0;
    }).slice(0, 40);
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
  function highlight(list) {
    S.hit.forEach(function (h) { S.scene.remove(h); });
    S.hit = [];
    if (!list || !list.length) return;
    var rakIds = {};
    list.forEach(function (p) { rakDariProduk(p.id).forEach(function (x) { rakIds[x.rak_id] = 1; }); });
    Object.keys(rakIds).forEach(function (rid) {
      var n = S.rak[rid];
      if (!n) return;
      var h = box(RX + 0.12, n.H + 0.12, RZ + 0.12, null, n.rak._x, n.H / 2, n.rak._z,
        basic('#1f8fd6', { wireframe: true, transparent: true, opacity: 0.95 }));
      h.castShadow = false; h.receiveShadow = false;
      S.scene.add(h);
      S.hit.push(h);
    });
  }

  /* ---------- kamera ---------- */
  function fitCam() {
    if (!S.camera) return;
    var a = (window.innerWidth || 390) / (window.innerHeight || 844);
    var k = a < 1 ? 1.95 : 1.35;
    S.camera.position.set(totalW * 0.42 * k, totalW * 0.78 * k, totalD * 1.15 * k);
    if (S.controls) S.controls.target.set(0, 0.9, 0);
  }
  function focusRak(rid) {
    var n = S.rak[rid];
    if (!n || !S.camera) return;
    var k = (window.innerWidth || 390) / (window.innerHeight || 844) < 1 ? 4.4 : 3.4;
    if (S.controls) S.controls.target.set(n.rak._x, 1.4, n.rak._z);
    S.camera.position.set(n.rak._x + k * 0.8, k, n.rak._z + k);
  }

  /* ---------- loop ---------- */
  function doResize() {
    var st = $('s3dStage');
    if (!st || !S.renderer) return;
    var w = st.clientWidth || window.innerWidth;
    var h = st.clientHeight || window.innerHeight;
    if (!w || !h) return;
    if (w === S.lastW && h === S.lastH) return;
    S.lastW = w; S.lastH = h;
    S.camera.aspect = w / h;
    S.camera.updateProjectionMatrix();
    S.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    S.renderer.setSize(w, h, false);
  }
  function frame(now) {
    doResize();
    var dt = Math.min(0.25, (now - S.last) / 1000 || 0.016);
    S.last = now; S.lastT = now;
    if (S.controls) S.controls.update(dt);
    if (S.awan) S.awan.rotation.y += dt * 0.006;
    if (S.hit.length) {
      var k = 1 + Math.sin(now / 220) * 0.025;
      S.hit.forEach(function (h) { h.scale.x = (RX + 0.12) * k; h.scale.z = (RZ + 0.12) * k; });
    }
    S.renderer.render(S.scene, S.camera);
  }
  function loop() {
    if (!S.running) return;
    frame(performance.now());
    requestAnimationFrame(loop);
  }
  function start() {
    if (S.running || !S.ok) return;
    S.running = true;
    S.last = performance.now();
    requestAnimationFrame(loop);
    if (S.tick) clearInterval(S.tick);
    S.tick = setInterval(function () {
      if (performance.now() - S.lastT > 450) frame(performance.now());   /* jaring pengaman WebView minis:// */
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
      if (kubus && kubus.pid) pilihProduk(id, kubus.pid);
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
    build();
    hud();
    S.ok = true;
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
      if (!S.ok || !S.root || lokNow !== lok) {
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
    /* untuk uji headless */
    _S: S, _palet: palet, _bangunData: bangunData, _pickAt: pickAt, _showRak: showRak, _pilihProduk: pilihProduk, _pickKubus: pickKubus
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
    var q = $('s3dCari');
    if (q) {
      q.addEventListener('input', function () {
        var l = cari(q.value);
        if ($('s3dHits')) $('s3dHits').textContent = q.value.trim().length > 1 ? l.length + ' SKU' : '';
        highlight(l);
        if (l.length) {
          var pos = rakDariProduk(l[0].id);
          if (pos.length) { showRak(pos[0].rak_id); focusRak(pos[0].rak_id); }
          else {
            var t = $('s3dTitle'), g = $('s3dTag'), b = $('s3dBody');
            if (t) t.textContent = l[0].sku + ' · ' + l[0].nama;
            if (g) g.textContent = 'belum dipetakan';
            if (b) b.innerHTML = '<div class="hint">SKU ini ada di daftar produk, tapi belum ada baris <i>posisi</i> — belum dipetakan ke rak mana pun.</div>';
          }
        }
      });
    }
    var ctrls = $('s3dCtrls');
    if (ctrls) {
      ctrls.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('button') : null;
        if (!b) return;
        var a = b.dataset.act;
        if (a === 'reset') { fitCam(); showRak(null); highlight([]); }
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
        highlight([]); showRak(null);
      });
    }
    /* ketuk barang di panel isi rak → sorot kubusnya di 3D */
    var body = $('s3dBody');
    if (body) {
      body.addEventListener('click', function (e) {
        var t = e.target.closest ? e.target.closest('.brg') : null;
        if (!t) return;
        pilihProduk(t.dataset.rak, t.dataset.pid);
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