/* ============================================================
   GudangKu by iNOX — supa.js (sync online gratis via Supabase)
   Tanpa SDK, tanpa build: fetch() ke PostgREST langsung.
   Offline-first: tulis lokal dulu, antre, kirim saat online.
   Opname multi-HP aman: scan dicatat sebagai DELTA (+1 per
   level+slot), bukan angka absolut — tidak saling timpa.
   app.js & store.js TIDAK disentuh. Semua via API publik GK.*.
   Kompatibel store 3D: identitas item = (opname,produk,rak,level,slot).
   ============================================================ */
(() => {
  'use strict';
  const CFG_KEY = 'gk_supa_cfg', ST_KEY = 'gk_supa_state',
        SCAN_KEY = 'gk_supa_scan', APPLIED_KEY = 'gk_supa_applied';
  // Koleksi yang disync baris-per-baris. opname_item DIKELUARKAN:
  // ia diturunkan dari gk_scan_log (delta), bukan LWW.
  // meta/user_aktif/sesi tidak ikut (per-device). users ikut PENUH
  // (pakai sertaAkun, karena ekspor default menyensor PIN).
  const KINDS = ['lokasi', 'zona', 'rak', 'produk', 'posisi', 'mutasi',
    'opname', 'retur', 'transfer', 'transfer_item', 'jadwal_opname', 'notif',
    'log', 'stok_sistem', 'stok_sistem_meta', 'users'];
  const keyOf = (kind, r) => (kind === 'stok_sistem_meta' ? r.batch : r.id);
  const $ = (id) => document.getElementById(id);
  const jload = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? fb; } catch { return fb; } };
  const jsave = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const stable = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v))
    ? Object.fromEntries(Object.keys(v).sort().map(x => [x, v[x]])) : v);
  // db lokal apa adanya (PIN utuh) + sidik NORMAL (hanya KINDS array).
  // eksporSemua() biasa menyensor PIN & menambah backup_dibuat tiap
  // panggil — tidak boleh dipakai untuk sync/hash.
  const dbLokal = () => JSON.parse(GK.eksporSemua({ sertaAkun: true }));
  const sidik = (db) => { const o = {}; for (const k of KINDS) if (Array.isArray(db[k])) o[k] = db[k]; return hash(stable(o)); };

  let cfg = jload(CFG_KEY, null);
  let st = jload(ST_KEY, null) || {};
  if (!st.device) { st.device = uid(); jsave(ST_KEY, st); }
  let applying = false, syncing = false, pushTimer = null;

  const on = () => !!(cfg && cfg.url && cfg.key);
  function pill(txt, cls) {
    const p = $('syncPill'); if (p) { p.textContent = txt; p.className = 'badge ' + cls; }
  }
  function antreN() { return (jload(SCAN_KEY, []) || []).length; }
  function status(seg) {
    if (!on()) return pill('Offline', 'badge-abu');
    if (seg === 'ok') { const n = antreN(); return pill(n ? `Antre ${n}` : 'Tersambung', n ? 'badge-kuning' : 'badge-hijau'); }
    if (seg === 'kerja') return pill('Sync…', 'badge-biru');
    return pill('Gagal sync', 'badge-merah');
  }

  async function api(path, opt = {}) {
    const r = await fetch(cfg.url.replace(/\/$/, '') + '/rest/v1' + path, {
      ...opt,
      headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, 'Content-Type': 'application/json', ...(opt.headers || {}) }
    });
    if (!r.ok) throw new Error('Supabase ' + r.status + ': ' + (await r.text()).slice(0, 120));
    return r.status === 204 ? null : r.json();
  }
  const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
  const snapGet = () => jload(ST_KEY, {}).snap || {};
  const snapSet = (s) => { st = jload(ST_KEY, {}); st.snap = s; jsave(ST_KEY, st); };
  const lvOf = (v) => Number(v) || 0, slOf = (v) => v || '';
  // cari item lokal dengan identitas lengkap (pakai API baru bila ada)
  function cariItem(op, pr, rk, lv, sl) {
    try {
      if (GK.opnameItemCari) return GK.opnameItemCari(op, pr, rk, lv, sl) || null;
      return GK.opnameItem(op).find(x => x.produk_id === pr && x.rak_id === rk &&
        (Number(x.level) || 0) === lvOf(lv) && (x.slot || '') === slOf(sl)) || null;
    } catch { return null; }
  }

  /* ---------- SCAN LOG (delta opname per level+slot, anti-timpa) ---------- */
  function catatScan(opname_id, produk_id, rak_id, qty_sistem, delta, alasan, reset, level, slot) {
    if (applying || !opname_id) return; // catat selalu (offline pun); terkirim saat ada config.
    const q = jload(SCAN_KEY, []) || [];
    q.push({ id: uid(), opname_id, produk_id, rak_id, qty_sistem: Number(qty_sistem) || 0,
      delta: Number(delta) || 0, alasan: String(alasan || '').slice(0, 120),
      reset: !!reset, level: lvOf(level), slot: slOf(slot), device: st.device, ts: new Date().toISOString() });
    jsave(SCAN_KEY, q.slice(-2000)); // ponytail: ceiling 2000 antre; lebih tua dibuang, sync manual.
    status('ok');
    if (on()) pushDebounce(); // jalur cepat: scan langsung antre kirim (~2 dtk), tanpa tunggu timer.
  }

  /* ---------- PUSH: lokal → server ---------- */
  async function push() {
    if (!on() || syncing) return;
    syncing = true; status('kerja');
    try {
      const db = dbLokal();
      const snap = snapGet(), ups = [], del = [];
      for (const kind of KINDS) {
        const rows = db[kind];
        if (!Array.isArray(rows)) continue;
        const seen = {};
        for (const r of rows) {
          const k = keyOf(kind, r); if (k === undefined) continue;
          seen[k] = 1;
          const h = hash(stable(r));
          if (!snap[kind] || snap[kind][k] !== h)
            ups.push({ kind, id: String(k), data: r, device: st.device, updated_at: new Date().toISOString(), _h: h, _k: kind, _id: String(k) });
        }
        for (const k of Object.keys(snap[kind] || {}))
          if (!seen[k]) del.push({ kind, id: String(k), data: { _deleted: true }, device: st.device, updated_at: new Date().toISOString(), _h: 'x', _k: kind, _id: String(k) });
      }
      for (const c of chunk(ups.concat(del), 200)) {
        await api('/gk_rows', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' },
          body: JSON.stringify(c.map(({ _h, _k, _id, ...r }) => r)) });
        const s2 = snapGet(); // catat yang sudah terkirim saja
        for (const r of c) { s2[r._k] = s2[r._k] || {}; s2[r._k][r._id] = r._h; }
        snapSet(s2);
      }
      // kirim antrean scan, tandai applied agar tidak dihitung ganda
      const q = jload(SCAN_KEY, []) || [];
      if (q.length) {
        for (const c of chunk(q, 200))
          await api('/gk_scan_log', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify(c) });
        const ap = new Set(jload(APPLIED_KEY, []) || []);
        q.forEach(l => ap.add(l.id));
        jsave(APPLIED_KEY, [...ap].slice(-2000));
        jsave(SCAN_KEY, []);
      }
      status('ok');
    } catch (e) { console.error('push gagal', e); status('gagal'); }
    syncing = false;
  }
  function pushDebounce() { clearTimeout(pushTimer); pushTimer = setTimeout(push, 2000); }

  /* ---------- PULL: server → lokal ---------- */
  // Cek ringan (~1KB): ambil 1 baris terbaru saja. Kalau tidak ada yang
  // lebih baru dari terakhir tarik → lewati unduh penuh (~100KB).
  // Hemat bandwidth 5GB/bulan (reset tiap bulan).
  async function adaBaru() {
    try {
      const r = await api('/gk_rows?select=updated_at&order=updated_at.desc&limit=1');
      const l = await api('/gk_scan_log?select=ts&order=ts.desc&limit=1');
      const tR = (r && r[0] && r[0].updated_at) || '';
      const tL = (l && l[0] && l[0].ts) || '';
      if (!st.lastPull || !st.lastScanPull) return true; // pertama kali → tarik penuh
      return tR > st.lastPull || tL > st.lastScanPull;
    } catch { return true; } // gagal cek → tarik penuh (aman, bukan hemat)
  }
  async function pull(manual) {
    if (!on() || syncing) return false;
    if (!manual && !(await adaBaru())) { status('ok'); return false; }
    syncing = true; if (manual) status('kerja');
    try {
      const t0 = new Date().toISOString(), db = dbLokal();
      let changed = false;
      // Overlap 60 dtk ke belakang: jam antar-HP bisa miring + tulis
      // milidetik sama. Duplikat aman: merge baris idempoten,
      // scan log ada applied-set.
      const mundur = (iso) => { try { return new Date(Date.parse(iso) - 60000).toISOString(); } catch { return iso; } };
      // 1) baris generik (server menang)
      let page = 0, rows;
      const since = st.lastPull ? `&updated_at=gte.${encodeURIComponent(mundur(st.lastPull))}` : '';
      do {
        rows = await api(`/gk_rows?select=*${since}&order=updated_at.asc&limit=1000&offset=${page * 1000}`) || [];
        for (const r of rows) {
          if (!KINDS.includes(r.kind)) continue;
          if (!Array.isArray(db[r.kind])) db[r.kind] = [];
          const arr = db[r.kind];
          const k = r.kind === 'stok_sistem_meta' ? r.data.batch : (r.data.id ?? r.id);
          const i = arr.findIndex(x => String(keyOf(r.kind, x)) === String(k));
          if (r.data && r.data._deleted) { if (i >= 0) { arr.splice(i, 1); changed = true; } }
          else if (i < 0) { arr.push(r.data); changed = true; }
          else if (stable(arr[i]) !== stable(r.data)) { arr[i] = r.data; changed = true; }
        }
        page++;
      } while (rows.length === 1000);
      // 2) scan log baru → terapkan sebagai delta per (opname,produk,rak,level,slot)
      const sSince = st.lastScanPull ? `&ts=gte.${encodeURIComponent(mundur(st.lastScanPull))}` : '';
      let sp = 0, logs, ap = new Set(jload(APPLIED_KEY, []) || []), apNew = false, terima = 0, tolak = 0;
      applying = true;
      try {
        do {
          logs = await api(`/gk_scan_log?select=*${sSince}&order=ts.asc&limit=1000&offset=${sp * 1000}`) || [];
          for (const l of logs) {
            if (ap.has(l.id)) continue;
            ap.add(l.id); apNew = true;
            const it = cariItem(l.opname_id, l.produk_id, l.rak_id, l.level, l.slot);
            let r = null;
            if (l.reset) { if (it) GK.opnameItemHapus([it.id]); }
            else if (it) r = GK.opnameItemSet(l.opname_id, l.produk_id, l.rak_id, l.qty_sistem, Number(it.qty_fisik) + Number(l.delta), l.alasan, l.level, l.slot);
            else r = GK.opnameItemTambah(l.opname_id, l.produk_id, l.rak_id, l.qty_sistem, Math.max(0, Number(l.delta)), l.alasan, l.level, l.slot);
            // penjaga lokasi bisa menolak (data rak beda antar HP) — jangan diam.
            if (r && r.ok === false) { tolak++; console.warn('scan ditolak:', r.pesan, l); }
            else terima++;
            changed = true;
          }
          sp++;
        } while (logs.length === 1000);
      } finally { applying = false; }
      // Kabari hanya bila penting: sync manual, atau user TIDAK di halaman
      // opname/3D (di halaman opname daftarnya sudah refresh sendiri;
      // toast tiap 6 dtk + bunyi = spam).
      const hal = document.querySelector('.page.active');
      const diOpname = hal && (hal.id === 'page-opname' || hal.id === 'page-3d');
      const kabari = manual || !diOpname;
      if (terima > 0 && kabari && typeof toast === 'function' && document.visibilityState === 'visible') toast(`↓ ${terima} scan masuk`);
      if (tolak > 0) {
        console.warn(`sync: ${tolak} scan ditolak penjaga lokasi`);
        if (typeof toast === 'function' && document.visibilityState === 'visible') toast(`⚠️ ${tolak} scan ditolak (rak beda lokasi)`);
      }
      if (apNew) jsave(APPLIED_KEY, [...ap].slice(-2000));
      st = jload(ST_KEY, {}); st.lastPull = t0; st.lastScanPull = t0; jsave(ST_KEY, st);
      if (changed) { // tulis gabungan sekali, tanpa picu push ulang
        // NOTE imporSemua menimpa opname_item dari argumen; opname_item lokal
        // sudah benar (basis + delta log), jadi pertahankan versi lokal.
        applying = true;
        try { GK.imporSemua(JSON.stringify({ ...db, opname_item: dbLokal().opname_item })); }
        finally { applying = false; }
        segarkanTampilan();
      }
      // selaraskan snap agar push berikut tidak kirim ulang yang baru ditarik
      const s2 = snapGet(), db2 = dbLokal();
      for (const kind of KINDS) {
        if (!Array.isArray(db2[kind])) continue;
        s2[kind] = s2[kind] || {};
        for (const r of db2[kind]) { const k = keyOf(kind, r); if (k !== undefined) s2[kind][String(k)] = hash(stable(r)); }
      }
      snapSet(s2);
      status('ok'); syncing = false;
      return changed;
    } catch (e) { console.error('pull gagal', e); syncing = false; status('gagal'); return false; }
  }

  async function syncNow(manual) { await push(); return pull(manual); }
  function segarkanTampilan() {
    try {
      const aktif = document.querySelector('.page.active');
      if (aktif && typeof pindahPage === 'function') pindahPage(aktif.id.replace('page-', ''));
    } catch {}
  }

  /* ---------- Bungkus API GK (tanpa ubah store.js) ---------- */
  function bungkus() {
    if (!window.GK || GK.__supa) return;
    const oSave = GK.save, oSatu = GK.opnameItemTambahSatu,
          oSet = GK.opnameItemSet, oAdd = GK.opnameItemTambah, oDel = GK.opnameItemHapus;
    GK.save = function (...a) { const r = oSave.apply(this, a); if (!applying && on()) pushDebounce(); return r; };
    GK.opnameItemTambahSatu = function (op, pr, rk, qs, al, lv, sl) {
      const r = oSatu.apply(this, arguments);
      if (r && r.ok !== false) catatScan(op, pr, rk, qs, 1, al, false, lv, sl);
      return r;
    };
    GK.opnameItemSet = function (op, pr, rk, qs, qf, al, lv, sl) {
      const lama = cariItem(op, pr, rk, lv, sl);
      const r = oSet.apply(this, arguments);
      if (r && r.ok !== false) {
        const d = Number(qf) - (lama ? Number(lama.qty_fisik) : 0);
        if (d !== 0) catatScan(op, pr, rk, qs, d, al, false, lv, sl);
      }
      return r;
    };
    GK.opnameItemTambah = function (op, pr, rk, qs, qf, al, lv, sl) {
      const r = oAdd.apply(this, arguments);
      if (r && r.ok !== false && Number(qf)) catatScan(op, pr, rk, qs, Number(qf), al, false, lv, sl);
      return r;
    };
    GK.opnameItemHapus = function (id) {
      const ids = Array.isArray(id) ? id : [id];
      let trips = [];
      try { trips = dbLokal().opname_item.filter(x => ids.includes(x.id)); } catch {}
      const r = oDel.apply(this, arguments);
      trips.forEach(t => catatScan(t.opname_id, t.produk_id, t.rak_id, 0, 0, '__reset__', true, t.level, t.slot));
      return r;
    };
    GK.__supa = true;
  }

  /* ---------- UI ---------- */
  function initUI() {
    if ($('supaUrl') && cfg) { $('supaUrl').value = cfg.url || ''; $('supaKey').value = cfg.key || ''; }
    if ($('btnSimpanSupa')) $('btnSimpanSupa').onclick = () => {
      const url = ($('supaUrl').value || '').trim().replace(/\/$/, ''), key = ($('supaKey').value || '').trim();
      if (!url || !key) { if (typeof toast === 'function') toast('Isi URL + Key dulu'); return; }
      cfg = { url, key }; jsave(CFG_KEY, cfg);
      if (typeof toast === 'function') toast('Config tersimpan. Sync…');
      syncNow(true);
    };
    if ($('btnPutusSupa')) $('btnPutusSupa').onclick = () => {
      localStorage.removeItem(CFG_KEY); cfg = null; status();
      if (typeof toast === 'function') toast('Sync dimatikan. Data lokal aman.');
    };
    if ($('btnSyncSekarang')) $('btnSyncSekarang').onclick = async () => {
      if (!on()) { if (typeof toast === 'function') toast('Isi config Supabase di Pengaturan'); return; }
      await syncNow(true);
      if (typeof toast === 'function') toast('Sync selesai');
    };
    status();
  }

  // NOTE: fungsi dalam store.js memanggil save() internal (closure),
  // bukan GK.save — jadi wrapper GK.save tidak cukup. Pantau perubahan
  // via sidik KINDS tiap 4 detik (murah, lokal saja; meta diabaikan
  // karena backup_dibuat berubah tiap ekspor).
  let lastSidik = null;
  setInterval(() => {
    if (!on() || syncing || applying || document.visibilityState !== 'visible' || !window.GK) return;
    try {
      const h = sidik(dbLokal());
      if (lastSidik === null) lastSidik = h;
      else if (h !== lastSidik) { lastSidik = h; pushDebounce(); }
    } catch {}
  }, 4000);
  const ingatSidik = () => { try { if (window.GK) lastSidik = sidik(dbLokal()); } catch {} };

  document.addEventListener('DOMContentLoaded', () => {
    bungkus(); initUI();
    if (on()) setTimeout(() => syncNow(false).then(ingatSidik), 1500);
    // Timer adaptif: halaman opname/3D tarik tiap 6 dtk, lainnya 15 dtk.
    let lastAuto = 0;
    setInterval(() => {
      if (!on() || syncing || document.visibilityState !== 'visible' || !navigator.onLine) return;
      const ap = document.querySelector('.page.active');
      const cepat = ap && (ap.id === 'page-opname' || ap.id === 'page-3d');
      if (Date.now() - lastAuto >= (cepat ? 6000 : 15000)) {
        lastAuto = Date.now();
        syncNow(false).then((c) => { if (c) ingatSidik(); });
      }
    }, 3000);
    window.addEventListener('online', () => on() && syncNow(false));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && on()) pull(false); });
  });
  window.SUPA = { push, pull, syncNow, status: () => on() };
  window.__supa = { hash, stable, keyOf, sidik, KINDS }; // test hooks
})();
