/* ============================================================
   GudangKu by iNOX — supa.js (sync online gratis via Supabase)
   Tanpa SDK, tanpa build: fetch() ke PostgREST langsung.
   Offline-first: tulis lokal dulu, antre, kirim saat online.
   Opname multi-HP aman: scan dicatat sebagai DELTA (+1),
   bukan angka absolut — tidak saling timpa.
   app.js & store.js TIDAK disentuh. Semua via API publik GK.*.
   ============================================================ */
(() => {
  'use strict';
  const CFG_KEY = 'gk_supa_cfg', ST_KEY = 'gk_supa_state',
        SCAN_KEY = 'gk_supa_scan', APPLIED_KEY = 'gk_supa_applied';
  // Koleksi yang disync baris-per-baris. opname_item DIKELUARKAN:
  // ia diturunkan dari gk_scan_log (delta), bukan LWW.
  const KINDS = ['lokasi', 'zona', 'rak', 'produk', 'posisi', 'mutasi',
    'opname', 'transfer', 'transfer_item', 'jadwal_opname', 'notif',
    'log', 'stok_sistem', 'stok_sistem_meta', 'users'];
  const keyOf = (kind, r) => (kind === 'stok_sistem_meta' ? r.batch : r.id);
  const $ = (id) => document.getElementById(id);
  const jload = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? fb; } catch { return fb; } };
  const jsave = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const stable = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v))
    ? Object.fromEntries(Object.keys(v).sort().map(x => [x, v[x]])) : v);

  let cfg = jload(CFG_KEY, null);
  let st = jload(ST_KEY, null) || {};
  if (!st.device) { st.device = uid(); jsave(ST_KEY, st); }
  let applying = false, syncing = false, pushTimer = null;

  const on = () => !!(cfg && cfg.url && cfg.key);
  function pill(txt, cls) {
    const p = $('syncPill'); if (p) { p.textContent = txt; p.className = 'badge ' + cls; }
    const i = $('syncInfo'); if (i && !on()) i.textContent = 'Isi URL + Key Supabase di Pengaturan untuk sync.';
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

  /* ---------- SCAN LOG (delta opname, anti-timpa) ---------- */
  function catatScan(opname_id, produk_id, rak_id, qty_sistem, delta, alasan, reset) {
    if (applying || !opname_id) return; // catat selalu (offline pun); terkirim saat ada config.
    const q = jload(SCAN_KEY, []) || [];
    q.push({ id: uid(), opname_id, produk_id, rak_id, qty_sistem: Number(qty_sistem) || 0,
      delta: Number(delta) || 0, alasan: String(alasan || '').slice(0, 120),
      reset: !!reset, device: st.device, ts: new Date().toISOString() });
    jsave(SCAN_KEY, q.slice(-2000)); // ponytail: ceiling 2000 antre; lebih tua dibuang, sync manual.
    status('ok');
  }

  /* ---------- PUSH: lokal → server ---------- */
  async function push() {
    if (!on() || syncing) return;
    syncing = true; status('kerja');
    try {
      const db = JSON.parse(GK.eksporSemua());
      const snap = snapGet(), ups = [], del = [];
      for (const kind of KINDS) {
        const rows = db[kind] || [], seen = {};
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
      st = jload(ST_KEY, {}); jsave(ST_KEY, st);
      status('ok');
    } catch (e) { console.error('push gagal', e); status('gagal'); }
    syncing = false;
  }
  function pushDebounce() { clearTimeout(pushTimer); pushTimer = setTimeout(push, 2000); }

  /* ---------- PULL: server → lokal ---------- */
  async function pull(manual) {
    if (!on() || syncing) return false;
    syncing = true; if (manual) status('kerja');
    try {
      const t0 = new Date().toISOString(), db = JSON.parse(GK.eksporSemua());
      let changed = false;
      // 1) baris generik (server menang)
      let page = 0, rows;
      const since = st.lastPull ? `&updated_at=gt.${encodeURIComponent(st.lastPull)}` : '';
      do {
        rows = await api(`/gk_rows?select=*${since}&order=updated_at.asc&limit=1000&offset=${page * 1000}`) || [];
        for (const r of rows) {
          if (!KINDS.includes(r.kind)) continue;
          const arr = db[r.kind] || (db[r.kind] = []);
          const k = r.kind === 'stok_sistem_meta' ? r.data.batch : r.data.id;
          const i = arr.findIndex(x => String(keyOf(r.kind, x)) === String(k ?? r.id));
          if (r.data && r.data._deleted) { if (i >= 0) { arr.splice(i, 1); changed = true; } }
          else if (i < 0) { arr.push(r.data); changed = true; }
          else if (stable(arr[i]) !== stable(r.data)) { arr[i] = r.data; changed = true; }
        }
        page++;
      } while (rows.length === 1000);
      // 2) scan log baru → terapkan sebagai delta
      const sSince = st.lastScanPull ? `&ts=gt.${encodeURIComponent(st.lastScanPull)}` : '';
      let sp = 0, logs, ap = new Set(jload(APPLIED_KEY, []) || []), apNew = false;
      applying = true;
      try {
        do {
          logs = await api(`/gk_scan_log?select=*${sSince}&order=ts.asc&limit=1000&offset=${sp * 1000}`) || [];
          for (const l of logs) {
            if (ap.has(l.id)) continue;
            ap.add(l.id); apNew = true;
            const items = GK.opnameItem(l.opname_id);
            const it = items.find(x => x.produk_id === l.produk_id && x.rak_id === l.rak_id);
            if (l.reset) { if (it) GK.opnameItemHapus([it.id]); }
            else if (it) GK.opnameItemSet(l.opname_id, l.produk_id, l.rak_id, l.qty_sistem, Number(it.qty_fisik) + Number(l.delta), l.alasan);
            else { GK.opnameItemTambah(l.opname_id, l.produk_id, l.rak_id, l.qty_sistem, Math.max(0, Number(l.delta)), l.alasan); }
            changed = true;
          }
          sp++;
        } while (logs.length === 1000);
      } finally { applying = false; }
      if (apNew) jsave(APPLIED_KEY, [...ap].slice(-2000));
      st = jload(ST_KEY, {}); st.lastPull = t0; st.lastScanPull = t0; jsave(ST_KEY, st);
      if (changed) { // tulis gabungan sekali, tanpa picu push ulang
        applying = true;
        try { GK.imporSemua(JSON.stringify({ ...db, opname_item: JSON.parse(GK.eksporSemua()).opname_item })); }
        finally { applying = false; }
        segarkanTampilan();
      }
      // selaraskan snap agar push berikut tidak kirim ulang yang baru ditarik
      const s2 = snapGet(), db2 = JSON.parse(GK.eksporSemua());
      for (const kind of KINDS) { s2[kind] = s2[kind] || {}; for (const r of (db2[kind] || [])) s2[kind][String(keyOf(kind, r))] = hash(stable(r)); }
      snapSet(s2);
      status('ok'); syncing = false;
      return changed;
    } catch (e) { console.error('pull gagal', e); syncing = false; status('gagal'); return false; }
  }
  // NOTE imporSemua menimpa opname_item dari argumen; opname_item lokal sudah
  // benar (basis + delta log), jadi pertahankan versi lokal di sini.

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
    GK.opnameItemTambahSatu = function (op, pr, rk, qs, al) {
      const r = oSatu.apply(this, arguments);
      catatScan(op, pr, rk, qs, 1, al, false); return r;
    };
    GK.opnameItemSet = function (op, pr, rk, qs, qf, al) {
      let lama = 0;
      try { const it = GK.opnameItem(op).find(x => x.produk_id === pr && x.rak_id === rk); if (it) lama = Number(it.qty_fisik); } catch {}
      const r = oSet.apply(this, arguments);
      const d = Number(qf) - lama;
      if (d !== 0) catatScan(op, pr, rk, qs, d, al, false);
      return r;
    };
    GK.opnameItemTambah = function (op, pr, rk, qs, qf, al) {
      const r = oAdd.apply(this, arguments);
      if (Number(qf)) catatScan(op, pr, rk, qs, Number(qf), al, false); return r;
    };
    GK.opnameItemHapus = function (id) {
      const ids = Array.isArray(id) ? id : [id];
      let trips = [];
      try {
        const db = JSON.parse(GK.eksporSemua());
        trips = db.opname_item.filter(x => ids.includes(x.id));
      } catch {}
      const r = oDel.apply(this, arguments);
      trips.forEach(t => catatScan(t.opname_id, t.produk_id, t.rak_id, 0, 0, '__reset__', true));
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
  // via hash db tiap 4 detik (murah, lokal saja).
  let lastHash = null;
  setInterval(() => {
    if (!on() || syncing || applying || document.visibilityState !== 'visible') return;
    try {
      const h = hash(GK.eksporSemua());
      if (lastHash === null) lastHash = h;
      else if (h !== lastHash) { lastHash = h; pushDebounce(); }
    } catch {}
  }, 4000);
  const ingatHash = () => { try { lastHash = hash(GK.eksporSemua()); } catch {} };

  document.addEventListener('DOMContentLoaded', () => {
    bungkus(); initUI();
    if (on()) setTimeout(() => syncNow(false).then(ingatHash), 1500);
    setInterval(() => {
      if (on() && document.visibilityState === 'visible' && navigator.onLine)
        syncNow(false).then((c) => { if (c) ingatHash(); });
    }, 15000);
    window.addEventListener('online', () => on() && syncNow(false));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && on()) pull(false); });
  });
  window.SUPA = { push, pull, syncNow, status: () => on() };
  window.__supa = { hash, stable, keyOf, KINDS }; // test hooks
})();
