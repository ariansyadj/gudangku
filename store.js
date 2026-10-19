/* ============================================================
   GudangKu by iNOX — store.js
   Lapisan data terpisah. Semua akses data lewat sini.
   Saat ini: localStorage (lokal, single-device).
   Nanti online: ganti isi fungsi2 ini dengan fetch() ke API.
   ============================================================ */

const GK = (() => {
  const KEY = 'gudangku_v1';

  const seed = {
    lokasi: [],      // {id, nama, kode}
    zona: [],        // {id, lokasi_id, nama, kode}
    rak: [],         // {id, zona_id, kode, nama, level_count, catatan}
    produk: [],      // {id, sku, nama, varian, kategori, satuan}
    posisi: [],      // {id, produk_id, rak_id, level, slot, qty}  slot="" kalau tanpa kotak
    mutasi: [],      // {id, produk_id, rak_id, tipe, qty, ref, oleh, alasan, waktu}
    opname: [],      // {id, kode, lokasi_id, status, mulai, selesai, oleh}
    /* RETUR — barang kembali ke gudang tapi belum tentu layak jual.
       Rak karantina = rak yang ditandai peran:'retur'.
       Siklus hidup: masuk (Menunggu cek) → Layak (balik ke rak normal)
                              → Cacat (tetap dikarantina, ditandai)
                              → Tolak (sisa dibuang lewat Keluar). */
    retur: [],       // {id, kode, produk_id, qty, kondisi, rak_asal, rak_karantina, level, slot, catatan, waktu, oleh, ditutup, hasil_rak_id}
    opname_item: [], // {id, opname_id, produk_id, rak_id, qty_sistem, qty_fisik, alasan}
    transfer: [],    // {id, kode, dari_lokasi, ke_lokasi, status, catatan, tgl_kirim, tgl_terima, oleh_kirim, oleh_terima}
    transfer_item: [], // {id, transfer_id, produk_id, rak_asal, rak_tujuan, qty_kirim, qty_terima, selisih}
    jadwal_opname: [], // {id, lokasi_id, nama, frekuensi, cakupan, target_berikut, aktif}
    notif: [],       // {id, jenis, judul, pesan, dibaca, waktu, ref}
    /* ===== HAK AKSES (CRUD per lokasi) =====
       Setiap user punya:
         peran     : 'Admin' | 'Kepala Gudang' | 'Staf Gudang'
         lokasi[]  : daftar id lokasi yang boleh diakses (kosong = semua)
         akses     : { cek, buat, ubah, hapus } → true/false per lokasi
       Prinsip: Admin bebas semua; lainnya dibatasi lokasinya.
       ======================================== */
    /* ===== STOK SISTEM (dari iNOX) =====
       Menyimpan angka stok resmi hasil ekspor iNOX.
       Dipakai sebagai pembanding saat opname.
       Terpisah total dari `posisi` (posisi rak fisik).
       {id, lokasi_id, sku, nama, varian, stok, diimpor, batch}
       ==================================== */
    stok_sistem: [],
    stok_sistem_meta: [], // {batch, lokasi_id, jumlah, waktu, oleh, sumber}

    users: [
      { id: 'u1', nama: 'Admin Gudang', username: 'admin', pin: '1234', peran: 'Admin',
        lokasi: [], akses: { cek: true, buat: true, ubah: true, hapus: true }, aktif: true }
    ],
    user_aktif: null,          // null = belum login
    sesi: null,                // { user_id, masuk, keluar }  → sesi login aktif
    meta: { version: 3, created: new Date().toISOString(), lokasi_aktif: '', user: 'admin' },
    log: []
  };

  let db = load();

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return JSON.parse(JSON.stringify(seed));
      const d = JSON.parse(raw);
      // pastikan semua kunci ada
      for (const k of Object.keys(seed)) if (d[k] === undefined) d[k] = seed[k];
      // migrasi: pastikan meta & user_aktif ada
      if (!d.meta) d.meta = seed.meta;
      if (!d.users || !d.users.length) d.users = seed.users;
      // setiap user wajib punya PIN (default 1234 kalau belum ada)
      d.users.forEach(u => {
        if (u.pin === undefined) u.pin = '1234';
        if (!u.akses) u.akses = { cek: true, buat: true, ubah: true, hapus: false };
        if (!u.lokasi) u.lokasi = [];
        if (!u.peran) u.peran = 'Staf Gudang';
      });
      if (d.sesi === undefined) d.sesi = null;
      return d;
    } catch (e) {
      console.error('load gagal', e);
      return JSON.parse(JSON.stringify(seed));
    }
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { console.error('save gagal', e); }
    /* beri tahu listener (mis. tampilan 3D) bahwa data berubah.
       Event hanya phosphorescent — penerima wajib debounce sendiri. */
    try { if (typeof window !== 'undefined' && window.dispatchEvent) window.dispatchEvent(new CustomEvent('gk:simpan')); }
    catch (e) { /* CustomEvent tidak tersedia → diamkan */ }
  }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function now() { return new Date().toISOString(); }

  function logAksi(aksi, detail) {
    db.log.unshift({ id: uid(), aksi, detail, waktu: now(), oleh: db.meta.user || 'admin' });
    if (db.log.length > 500) db.log.length = 500;
  }

  /* ============================================================
     RETUR — rak karantina + 3 kondisi hasil cek
     ------------------------------------------------------------
     Prinsip:
     · Barang retur TIDAK langsung bisa dijual lagi → masuk rak karantina
       (rak berperan 'retur'), dicatat dengan kondisi "Menunggu Cek".
     · Setelah diperiksa user memilih salah satu hasil:
         Layak → barang dikembalikan ke rak normal (bisa dijual)
         Cacat → tetap di karantina, ditandai supaya tidak ikut terjual
         Tolak → barang dibuang lewat menu Keluar (Retur Tolak)
     · Semua perpindahan stok lewat kurangStok/tambahStok yang SAMA dengan
       menu lain, jadi stok, riwayat, dan undo tetap konsisten.
     · Satu retur = satu produk satu lokasi. WAJIB cek lokasi rak asal dan
       rak karantina sama, kalau tidak retur bisa menguras stok lokasi lain.
     ============================================================ */
  const RETUR_KONDISI = { MENUNGGU: 'Menunggu Cek', LAYAK: 'Layak', CACAT: 'Cacat', TOLAK: 'Tolak' };
  const RETUR_PERAN = 'retur';

  /* ---- rak karantina ---- */
  function rakPeran(rak_id) { const r = db.rak.find(x => x.id === rak_id); return (r && r.peran) || 'gudang'; }
  function rakSetPeran(rak_id, peran) {
    const r = db.rak.find(x => x.id === rak_id);
    if (!r) return { ok: false, pesan: 'Rak tidak ditemukan' };
    const p = peran === RETUR_PERAN ? RETUR_PERAN : 'gudang';
    if (rakPeran(rak_id) === p) return { ok: true, rak: r };
    /* Syarat peran BERUBAH, dua arah — keduanya wajib supaya rak tidak
       pernah terseset / macet:
       · jadi KARANTINA → rak harus KOSONG. Kalau rak berbarang jualan
         ditandai karantina, barangnya ikut jadi "retur" secara diam-diam dan
         rak tidak bisa dikembalikan karena isinya tidak pernah keluar.
       · jadi NORMAL → tidak boleh ada retur yang belum selesai dicek.
         Barang retur yang sudah "Tolak" sudah dikeluarkan, "Layak" sudah
         dipindah ke rak normal — jadi sisa kerak sudah bukan barang retur. */
    const isi = posisiDiRak(rak_id).reduce((t, x) => t + Number(x.qty || 0), 0);
    if (p === RETUR_PERAN && isi > 0)
      return { ok: false, pesan: `Rak harus dikosongkan dulu sebelum ditandai karantina (sekarang berisi ${isi} pcs barang normal).` };
    if (p === 'gudang') {
      const nunggu = db.retur.filter(x => x.rak_karantina === rak_id && !x.ditutup).length;
      if (nunggu > 0)
        return { ok: false, pesan: `Ada ${nunggu} retur yang belum selesai dicek di rak ini. Tentukan hasilnya dulu (Layak / Cacat / Tolak).` };
    }
    r.peran = p;
    logAksi('rak.peran', `${r.kode} → ${p}`); save();
    return { ok: true, rak: r };
  }
  function rakReturList(lokasi_id) {
    const lokId = lokasi_id || db.meta.lokasi_aktif;
    return petaRak(lokId).filter(pr => (pr.rak.peran || 'gudang') === RETUR_PERAN);
  }
  function lokasiDariRak(rak_id) {
    const r = db.rak.find(x => x.id === rak_id);
    const z = r ? db.zona.find(x => x.id === r.zona_id) : null;
    return z ? z.lokasi_id : null;
  }

  /* ---- daftar retur ---- */
  function returList(lokasi_id) {
    const lokId = lokasi_id || db.meta.lokasi_aktif;
    return db.retur.filter(r => !lokasi_id || lokasiDariRak(r.rak_karantina) === lokId);
  }
  function returCari(id) { return db.retur.find(r => r.id === id) || null; }
  function returRingkas(lokasi_id) {
    const list = returList(lokasi_id);
    const per = {};
    list.forEach(r => { per[r.kondisi] = (per[r.kondisi] || 0) + Number(r.qty || 0); });
    return {
      total: list.length,
      menunggu: list.filter(r => !r.ditutup && r.kondisi === RETUR_KONDISI.MENUNGGU).length,
      perKondisi: per,
      jumlah: Object.keys(per).reduce((t, k) => t + per[k], 0)
    };
  }

  /* ---- retur masuk (pindah ke karantina) ---- */
  function returMasuk(produk_id, dari_rak, karantina_rak, qty, catatan, level, slot) {
    if (!izin('ubah', lokasiDariRak(dari_rak))) return { ok: false, pesan: 'Tidak berhak di lokasi ini' };
    const q = Number(qty);
    if (!Number.isFinite(q) || q <= 0) return { ok: false, pesan: 'Jumlah harus lebih dari 0' };
    if (dari_rak === karantina_rak) return { ok: false, pesan: 'Rak asal dan rak karantina tidak boleh sama' };
    if (!db.rak.find(x => x.id === karantina_rak)) return { ok: false, pesan: 'Rak karantina tidak ditemukan' };
    if (rakPeran(karantina_rak) !== RETUR_PERAN)
      return { ok: false, pesan: 'Rak tujuan harus ditandai sebagai RAK KARANTINA (Master Rak → peran)' };
    const lAsal = lokasiDariRak(dari_rak), lKarantina = lokasiDariRak(karantina_rak);
    if (!lAsal || lAsal !== lKarantina)
      return { ok: false, pesan: 'Rak asal dan rak karantina harus satu lokasi yang sama' };
    const lv = (level === undefined || level === null || level === '') ? null : Number(level);
    const k = kurangStok(produk_id, dari_rak, q, lv, slot);
    if (!k.ok) return { ok: false, pesan: k.pesan };
    const lvAsal = lv !== null ? lv : ((k.rincian[0] || {}).level || 1);
    const slAsal = slot !== undefined && slot !== null ? slot : ((k.rincian[0] || {}).slot || '');
    /* masuk ke karantina di level yang sama supaya tidak menumpuk sembarangan —
       TAPI dibatasi level_count karantina. Tanpa batas, stok bisa tercatat di
       level yang tidak ada di rak itu (mis. L3 di rak 1 level) sehingga tidak
       tampil di 3D/panel padahal ada di data. */
    const kar = db.rak.find(x => x.id === karantina_rak);
    const maksKar = kar ? (Number(kar.level_count) || 1) : 1;
    const lvTujuan = Math.min(Math.max(1, Number(lvAsal) || 1), Math.max(1, maksKar));
    tambahStok(produk_id, karantina_rak, lvTujuan, q, slAsal);
    catatMutasi(produk_id, dari_rak, TIPE.RETUR, -q, '', catatan || 'Retur masuk karantina', lvAsal, slAsal,
      rakLengkap(dari_rak).label + ' → ' + rakLengkap(karantina_rak).label);
    catatMutasi(produk_id, karantina_rak, TIPE.RETUR, q, '', 'Masuk rak karantina', lvTujuan, slAsal,
      rakLengkap(karantina_rak).label);
    const n = db.retur.filter(r => r.lokasi_id === lAsal).length + 1;
    const kode = `RTN-${new Date().getFullYear()}-${String(n).padStart(3, '0')}`;
    const r = {
      id: uid(), kode, lokasi_id: lAsal, produk_id,
      qty: q, kondisi: RETUR_KONDISI.MENUNGGU,
      rak_asal: dari_rak, rak_karantina: karantina_rak, level: lvTujuan, slot: slAsal,
      catatan: catatan || '', waktu: now(), oleh: db.meta.user || 'admin',
      ditutup: false, hasil_rak_id: null, decided_at: null, decided_by: null
    };
    db.retur.unshift(r);
    notifTambah('retur', 'Retur menunggu cek', `${kode} · ${(db.produk.find(p => p.id === produk_id) || {}).nama || produk_id} — ${q} pcs menunggu pemeriksaan`, r.id);
    logAksi('retur.masuk', `${kode} ${q} pcs`); save();
    return { ok: true, retur: r };
  }

  /* ---- hasil cek retur ---- */
  function returTentukan(id, kondisi, catatan, hasil_rak_id) {
    const r = returCari(id);
    if (!r) return { ok: false, pesan: 'Data retur tidak ditemukan' };
    if (r.ditutup) return { ok: false, pesan: `Retur ${r.kode} sudah ditutup dengan hasil "${r.kondisi}"` };
    if (!izin('retur.tentukan', r.lokasi_id)) return { ok: false, pesan: 'Tidak berhak menentukan hasil retur' };
    const k = String(kondisi || '').trim();
    if ([RETUR_KONDISI.LAYAK, RETUR_KONDISI.CACAT, RETUR_KONDISI.TOLAK].indexOf(k) < 0)
      return { ok: false, pesan: 'Hasil harus salah satu: Layak / Cacat / Tolak' };

    if (k === RETUR_KONDISI.TOLAK) {
      /* barang dibuang dari karantina — dicatat Keluar supaya total stok turun */
      const rk = kurangStok(r.produk_id, r.rak_karantina, r.qty, r.level, r.slot);
      if (!rk.ok) return { ok: false, pesan: 'Gagal mengeluarkan dari karantina: ' + rk.pesan };
      catatMutasi(r.produk_id, r.rak_karantina, 'Keluar', r.qty, r.kode, 'Retur ditolak', r.level, r.slot);
      r.kondisi = k; r.catatan = catatan || r.catatan; r.ditutup = true;
      r.hasil_rak_id = null; r.decided_at = now(); r.decided_by = db.meta.user || 'admin';
      logAksi('retur.tolak', `${r.kode} ${r.qty} pcs dibuang`);
    } else if (k === RETUR_KONDISI.LAYAK) {
      if (!hasil_rak_id) return { ok: false, pesan: 'Pilih rak tujuan untuk barang yang Layak' };
      if (!db.rak.find(x => x.id === hasil_rak_id)) return { ok: false, pesan: 'Rak tujuan tidak ditemukan' };
      if (rakPeran(hasil_rak_id) === RETUR_PERAN)
        return { ok: false, pesan: 'Rak tujuan tidak boleh rak karantina — barang Layak harus kembali ke raknormal' };
      if (lokasiDariRak(hasil_rak_id) !== r.lokasi_id)
        return { ok: false, pesan: 'Rak tujuan harus di lokasi yang sama dengan retur ini' };
      /* PAKAI pindahkanRak (sudah rollback kalau gagal) supaya tidak Half-Turun */
      const mv = pindahRak(r.produk_id, r.rak_karantina, hasil_rak_id, r.qty,
        'Retur layak → rak normal', r.level, r.level);
      if (!mv.ok) return { ok: false, pesan: mv.pesan };
      r.kondisi = k; r.catatan = catatan || r.catatan; r.ditutup = true;
      r.hasil_rak_id = hasil_rak_id; r.decided_at = now(); r.decided_by = db.meta.user || 'admin';
      logAksi('retur.layak', `${r.kode} → ${rakLengkap(hasil_rak_id).label}`);
    } else {
      /* Cacat: TETAP di karantina, hanya ditandai. Stok tidak bergerak. */
      r.kondisi = k; r.catatan = catatan || r.catatan;
      r.ditutup = false;
      r.decided_at = now(); r.decided_by = db.meta.user || 'admin';
      logAksi('retur.cacat', `${r.kode} ditandai Cacat`);
    }
    notifTambah('retur', 'Hasil retur: ' + k, `${r.kode} — ${r.qty} pcs ${k}`, r.id);
    save();
    return { ok: true, retur: r };
  }

  /* ---------- TRANSFER ANTAR LOKASI (2 langkah) ---------- */
  const TRF = { TRANSIT: 'Dalam Transit', SELESAI: 'Selesai', SELISIH: 'Ada Selisih', DIBATALKAN: 'Dibatalkan' };

  function transferBuat(dari_lokasi, ke_lokasi, catatan) {
    // cek hak akses
    if (!izin('buat', dari_lokasi)) return { ok: false, pesan: 'Tidak berhak mengirim dari lokasi ini' };
    const n = db.transfer.length + 1;
    const t = {
      id: uid(),
      kode: `TRF-${new Date().getFullYear()}-${String(n).padStart(3, '0')}`,
      dari_lokasi, ke_lokasi, status: TRF.TRANSIT,
      catatan: catatan || '', tgl_kirim: now(), tgl_terima: null,
      oleh_kirim: db.meta.user || 'admin', oleh_terima: null
    };
    db.transfer.unshift(t);
    notifTambah('transfer', 'Transfer dikirim', `${t.kode} dikirim, menunggu penerimaan`, t.id);
    logAksi('transfer.buat', t.kode); save();
    return { ok: true, transfer: t };
  }

  function transferItemTambah(transfer_id, produk_id, rak_asal, rak_tujuan, qty_kirim) {
    const q = Number(qty_kirim);
    // kurangi stok rak asal (langkah 1: kirim)
    const pos = db.posisi.find(p => p.produk_id === produk_id && p.rak_id === rak_asal);
    if (pos) pos.qty = Math.max(0, Number(pos.qty) - q);
    const it = { id: uid(), transfer_id, produk_id, rak_asal, rak_tujuan, qty_kirim: q, qty_terima: null, selisih: null };
    db.transfer_item.push(it);
    db.mutasi.unshift({ id: uid(), produk_id, rak_id: rak_asal, tipe: 'Transfer Keluar', qty: q, ref: transfer_id, oleh: db.meta.user || 'admin', waktu: now(), alasan: 'Transfer antar lokasi' });
    save(); return it;
  }

  function transferItem(transfer_id) { return db.transfer_item.filter(x => x.transfer_id === transfer_id); }
  function transferList() { return db.transfer; }
  function transferAmbil(id) { return db.transfer.find(t => t.id === id); }

  /* langkah 2: terima — qty fisik dihitung */
  function transferTerima(transfer_id, terimaMap) {
    const t = transferAmbil(transfer_id);
    if (!t) return null;
    // cek hak akses: harus berhak "ubah" di lokasi tujuan
    if (!izin('ubah', t.ke_lokasi)) return { ok: false, pesan: 'Tidak berhak menerima barang di lokasi ini' };
    const its = transferItem(transfer_id);
    let adaSelisih = false;
    its.forEach(it => {
      const qTerima = terimaMap[it.id] !== undefined ? Number(terimaMap[it.id]) : it.qty_kirim;
      it.qty_terima = qTerima;
      it.selisih = qTerima - it.qty_kirim;
      if (it.selisih !== 0) adaSelisih = true;
      // tambahkan ke rak tujuan sejumlah yang diterima
      if (qTerima > 0) {
        const pos = db.posisi.find(p => p.produk_id === it.produk_id && p.rak_id === it.rak_tujuan);
        if (pos) pos.qty = Number(pos.qty) + qTerima;
        else db.posisi.push({ id: uid(), produk_id: it.produk_id, rak_id: it.rak_tujuan, level: 1, qty: qTerima });
        db.mutasi.unshift({ id: uid(), produk_id: it.produk_id, rak_id: it.rak_tujuan, tipe: 'Transfer Masuk', qty: qTerima, ref: transfer_id, oleh: db.meta.user || 'admin', waktu: now(), alasan: 'Transfer antar lokasi' });
      }
    });
    t.status = adaSelisih ? TRF.SELISIH : TRF.SELESAI;
    t.tgl_terima = now();
    t.oleh_terima = db.meta.user || 'admin';
    if (adaSelisih) notifTambah('selisih', 'Selisih transfer', `${t.kode} ada selisih saat penerimaan`, t.id);
    logAksi('transfer.terima', t.kode + ' → ' + t.status); save();
    return { ok: true, transfer: t };
  }

  function transferBatal(id) {
    const t = transferAmbil(id);
    if (!t || t.status !== TRF.TRANSIT) return false;
    // kembalikan stok ke rak asal
    transferItem(id).forEach(it => {
      const pos = db.posisi.find(p => p.produk_id === it.produk_id && p.rak_id === it.rak_asal);
      if (pos) pos.qty = Number(pos.qty) + it.qty_kirim;
      else db.posisi.push({ id: uid(), produk_id: it.produk_id, rak_id: it.rak_asal, level: 1, qty: it.qty_kirim });
    });
    t.status = TRF.DIBATALKAN;
    logAksi('transfer.batal', t.kode); save();
    return true;
  }

  /* ---------- NOTIFIKASI ---------- */
  function notifTambah(jenis, judul, pesan, ref) {
    db.notif.unshift({ id: uid(), jenis, judul, pesan, dibaca: false, waktu: now(), ref: ref || null });
    if (db.notif.length > 200) db.notif.length = 200;
  }
  function notifList(belumDibaca) {
    return belumDibaca ? db.notif.filter(n => !n.dibaca) : db.notif;
  }
  function notifBaca(id) {
    const n = db.notif.find(x => x.id === id);
    if (n) n.dibaca = true;
    save();
  }
  function notifBacaSemua() { db.notif.forEach(n => n.dibaca = true); save(); }
  function notifJumlah() { return db.notif.filter(n => !n.dibaca).length; }

  /* ---------- JADWAL OPNAME ---------- */
  const FREK = { HARIAN: 'Harian', MINGGUAN: 'Mingguan', BULANAN: 'Bulanan', KUARTALAN: 'Kuartalan' };

  function jadwalTambah(lokasi_id, nama, frekuensi, cakupan) {
    const j = {
      id: uid(), lokasi_id, nama, frekuensi: frekuensi || FREK.BULANAN,
      cakupan: cakupan || 'Semua', target_berikut: tambahHari(now(), hariFrekuensi(frekuensi)),
      terakhir: null, aktif: true
    };
    db.jadwal_opname.push(j);
    logAksi('jadwal.tambah', j.nama); save(); return j;
  }
  function hariFrekuensi(f) {
    return f === FREK.HARIAN ? 1 : f === FREK.MINGGUAN ? 7 : f === FREK.BULANAN ? 30 : 90;
  }
  function tambahHari(iso, hari) {
    const d = new Date(iso);
    d.setDate(d.getDate() + Number(hari));
    return d.toISOString();
  }
  function jadwalList(lokasi_id) {
    return lokasi_id ? db.jadwal_opname.filter(j => j.lokasi_id === lokasi_id) : db.jadwal_opname;
  }
  function jadwalHapus(id) { db.jadwal_opname = db.jadwal_opname.filter(j => j.id !== id); save(); }
  function jadwalSelesai(id) {
    const j = db.jadwal_opname.find(x => x.id === id);
    if (!j) return;
    j.terakhir = now();
    j.target_berikut = tambahHari(now(), hariFrekuensi(j.frekuensi));
    logAksi('jadwal.selesai', j.nama); save();
  }

  /* cek semua jadwal & transfer — hasilkan pengingat */
  function cekPengingat() {
    const keluaran = [];
    const kini = new Date();
    // jadwal opname lewat tempo
    db.jadwal_opname.filter(j => j.aktif).forEach(j => {
      if (new Date(j.target_berikut) <= kini) {
        const lok = db.lokasi.find(l => l.id === j.lokasi_id);
        keluaran.push({
          jenis: 'opname',
          judul: 'Opname jatuh tempo',
          pesan: `${j.nama} — ${lok ? lok.kode : '?'} (${j.frekuensi})`,
          ref: j.id
        });
      }
    });
    // transfer lama masih transit (> 3 hari)
    db.transfer.filter(t => t.status === TRF.TRANSIT).forEach(t => {
      const hari = Math.floor((kini - new Date(t.tgl_kirim)) / 86400000);
      if (hari >= 3) {
        keluaran.push({
          jenis: 'transfer',
          judul: 'Transfer belum diterima',
          pesan: `${t.kode} sudah ${hari} hari dalam transit`,
          ref: t.id
        });
      }
    });
    // stok rak di bawah minimum (level 1 & qty 0 di rak yang punya isi)
    return keluaran;
  }

  /* ---------- RINGKASAN TRANSFER ---------- */
  function transferRingkas() {
    const t = db.transfer;
    return {
      transit: t.filter(x => x.status === TRF.TRANSIT).length,
      selesai: t.filter(x => x.status === TRF.SELESAI).length,
      selisih: t.filter(x => x.status === TRF.SELISIH).length,
      total: t.length
    };
  }

  /* ============================================================
     LOGIN & SESI
     ============================================================ */

  /* masuk(username, pin) → { ok, user?, pesan? } */
  function login(username, pin) {
    const u = db.users.find(x =>
      (x.username || '').toLowerCase() === String(username).toLowerCase().trim());
    if (!u) return { ok: false, pesan: 'Nama pengguna tidak ditemukan' };
    if (String(u.pin) !== String(pin)) return { ok: false, pesan: 'PIN salah' };
    if (u.aktif === false) return { ok: false, pesan: 'Akun dinonaktifkan' };
    db.sesi = { user_id: u.id, masuk: now(), keluar: null };
    db.user_aktif = u.id;
    // lokasi aktif: pakai hak user kalau ada, kalau tidak pakai lokasi pertama
    if (u.lokasi && u.lokasi.length) {
      db.meta.lokasi_aktif = u.lokasi[0];
    } else if (db.lokasi.length) {
      // pastikan lokasi aktif valid
      const ada = db.lokasi.some(l => l.id === db.meta.lokasi_aktif);
      if (!ada) db.meta.lokasi_aktif = db.lokasi[0].id;
    }
    logAksi('login', u.nama);
    save();
    return { ok: true, user: u };
  }

  function logout() {
    if (db.sesi) db.sesi.keluar = now();
    const u = userAktif();
    logAksi('logout', u ? u.nama : '-');
    db.sesi = null;
    db.user_aktif = null;
    save();
  }

  function sudahLogin() {
    return !!(db.sesi && db.sesi.user_id && db.user_aktif);
  }

  function userAktif() {
    if (!db.user_aktif) return null;
    return db.users.find(u => u.id === db.user_aktif) || null;
  }

  function gantiPin(user_id, pinLama, pinBaru) {
    const u = db.users.find(x => x.id === user_id);
    if (!u) return { ok: false, pesan: 'Pengguna tidak ditemukan' };
    if (String(u.pin) !== String(pinLama)) return { ok: false, pesan: 'PIN lama salah' };
    if (!pinBaru || String(pinBaru).length < 4) return { ok: false, pesan: 'PIN baru minimal 4 angka' };
    u.pin = String(pinBaru);
    logAksi('user.gantiPin', u.nama); save();
    return { ok: true };
  }

  /* daftar pengguna untuk layar login (tanpa PIN) */
  function userPublik() {
    return db.users.filter(u => u.aktif !== false).map(u => ({
      id: u.id, nama: u.nama, username: u.username
    }));
  }

  /* ============================================================
     HAK AKSES — CRUD per lokasi
     ============================================================ */

  const PERAN = {
    ADMIN: 'Admin',
    KEPALA: 'Kepala Gudang',
    STAF: 'Staf Gudang',
  };

  /* preset akses per peran — izin spesifik per fitur, bukan cuma buat/ubah/hapus polos */
  const PRESET_AKSES = {
    'Admin': {
      'lokasi.tambah': true, 'lokasi.hapus': true,
      'zona.tambah': true, 'zona.hapus': true,
      'rak.tambah': true, 'rak.hapus': true,
      'produk.tambah': true, 'produk.hapus': true,
      'mutasi.tambah': true, 'opname.tambah': true, 'opname.tutup': true,
      'retur.masuk': true, 'retur.tentukan': true,
    },
    // Kepala Gudang: kelola struktur + operasi, tapi tidak boleh hapus lokasi
    'Kepala Gudang': {
      'lokasi.tambah': true, 'lokasi.hapus': false,
      'zona.tambah': true, 'zona.hapus': true,
      'rak.tambah': true, 'rak.hapus': true,
      'produk.tambah': true, 'produk.hapus': false,
      'mutasi.tambah': true, 'opname.tambah': true, 'opname.tutup': true,
      'retur.masuk': true, 'retur.tentukan': true,
    },
    // Staf Gudang: cuma operasi harian, TIDAK boleh ubah struktur gudang
    'Staf Gudang': {
      'lokasi.tambah': false, 'lokasi.hapus': false,
      'zona.tambah': false, 'zona.hapus': false,
      'rak.tambah': false, 'rak.hapus': false,
      'produk.tambah': false, 'produk.hapus': false,
      'mutasi.tambah': true, 'opname.tambah': true, 'opname.tutup': false,
      'retur.masuk': true, 'retur.tentukan': false,
    },
  };

  function userList() { return db.users; }
  function userSetAktif(id) {
    if (db.users.some(u => u.id === id)) {
      db.user_aktif = id;
      const u = userAktif();
      if (u && u.lokasi.length) {
        db.meta.lokasi_aktif = u.lokasi[0];
      } else if (db.lokasi.length) {
        const ada = db.lokasi.some(l => l.id === db.meta.lokasi_aktif);
        if (!ada) db.meta.lokasi_aktif = db.lokasi[0].id;
      }
      save();
    }
  }
  function userTambah(nama, username, peran, lokasiIds, akses, pin) {
    const u = {
      id: uid(), nama, username: username || nama.toLowerCase().replace(/\s+/g, ''),
      pin: String(pin || '1234'),
      peran: peran || PERAN.STAF,
      lokasi: lokasiIds || [],
      akses: akses || JSON.parse(JSON.stringify(PRESET_AKSES[peran] || PRESET_AKSES['Staf Gudang'])),
      aktif: true
    };
    db.users.push(u);
    logAksi('user.tambah', `${u.nama} (${u.peran})`); save();
    return u;
  }
  function userUbah(id, patch) {
    const u = db.users.find(x => x.id === id);
    if (!u) return null;
    Object.assign(u, patch);
    logAksi('user.ubah', u.nama); save();
    return u;
  }
  function userHapus(id) {
    if (id === db.user_aktif) return { ok: false, pesan: 'Tidak bisa hapus pengguna yang sedang aktif' };
    db.users = db.users.filter(u => u.id !== id);
    logAksi('user.hapus', id); save();
    return { ok: true };
  }

  /* ---------- CEK IZIN ---------- */
  /* izin(aksi, lokasi_id) → true/false.
     aksi spesifik per fitur: 'lokasi.tambah', 'zona.hapus', 'rak.tambah',
     'produk.tambah', 'mutasi.tambah', 'opname.tambah', 'retur.masuk', ... */
  function izin(aksi, lokasi_id) {
    const u = userAktif();
    if (!u) return true;                         // belum ada user → bebas
    if (u.peran === PERAN.ADMIN) return true;    // admin bebas
    // batasi lokasi
    if (lokasi_id && u.lokasi.length && !u.lokasi.includes(lokasi_id)) return false;
    return !!(u.akses && u.akses[aksi]);
  }

  /* daftar lokasi yang boleh diakses user aktif */
  function lokasiBoleh() {
    const u = userAktif();
    if (!u || u.peran === PERAN.ADMIN || !u.lokasi.length) return db.lokasi;
    return db.lokasi.filter(l => u.lokasi.includes(l.id));
  }

  /* daftar rak yang boleh diakses user aktif */
  function rakBoleh() {
    const u = userAktif();
    if (!u || u.peran === PERAN.ADMIN || !u.lokasi.length) return db.rak;
    const zonaBoleh = db.zona.filter(z => u.lokasi.includes(z.lokasi_id)).map(z => z.id);
    return db.rak.filter(r => zonaBoleh.includes(r.zona_id));
  }

  /* daftar rak milik satu lokasi, dibatasi izin user aktif */
  function rakBolehLokasi(lokasi_id) {
    const zonaIds = db.zona.filter(z => z.lokasi_id === lokasi_id).map(z => z.id);
    const bolehIds = rakBoleh().map(r => r.id);
    return db.rak.filter(r => zonaIds.includes(r.zona_id) && bolehIds.includes(r.id));
  }

  /* lokasi dari sebuah rak */
  function lokasiDariRak(rak_id) {
    const r = db.rak.find(x => x.id === rak_id);
    if (!r) return null;
    const z = db.zona.find(x => x.id === r.zona_id);
    return z ? z.lokasi_id : null;
  }

  /* ringkasan hak akses untuk ditampilkan */
  function hakRingkas() {
    const u = userAktif();
    if (!u) return { nama: '—', peran: '—', lokasi: '—', akses: [] };
    const akses = Object.keys(u.akses || {}).filter(k => u.akses[k]);
    const lok = u.peran === PERAN.ADMIN || !u.lokasi.length
      ? 'Semua lokasi'
      : db.lokasi.filter(l => u.lokasi.includes(l.id)).map(l => l.kode).join(', ');
    return { nama: u.nama, peran: u.peran, lokasi: lok, akses };
  }

  /* ============================================================ */

  /* ============================================================
     IMPOR MASSAL PRODUK
     ============================================================ */

  /* Tebak nama kolom dari baris header */
  function tebakKolom(header) {
    const peta = { sku: null, nama: null, varian: null, kategori: null, barcode: null };
    header.forEach((h, i) => {
      const t = String(h || '').toLowerCase().trim();
      if (!peta.sku && /^sku$|kode|code/.test(t)) peta.sku = i;
      else if (!peta.barcode && /barcode|barkod/.test(t)) peta.barcode = i;
      else if (!peta.varian && /varian|variasi|variant|tipe|type/.test(t)) peta.varian = i;
      else if (!peta.kategori && /kategori|category|grup|group/.test(t)) peta.kategori = i;
      else if (!peta.nama && /produk|nama|name|barang|item/.test(t)) peta.nama = i;
    });
    // kalau SKU belum ketemu, pakai kolom pertama
    if (peta.sku === null) peta.sku = 0;
    // kalau nama belum ketemu, cari kolom teks terpanjang
    if (peta.nama === null) {
      let terbaik = 1, terpanjang = 0;
      header.forEach((h, i) => {
        const l = String(h || '').length;
        if (i !== peta.sku && l > terpanjang) { terpanjang = l; terbaik = i; }
      });
      peta.nama = terbaik;
    }
    return peta;
  }

  /* Pecah teks tempelan jadi baris-baris.
     Mendukung pemisah: tab, titik-koma, koma — dengan parser CSV
     yang menghormati tanda kutip (agar koma di dalam nama produk
     tidak memecah kolom).

     PENTING: pemisah dideteksi dari KONSISTENSI seluruh baris,
     bukan hanya baris pertama. Ini mencegah kolom bergeser saat
     data dari Excel kehilangan tab-nya ketika di-paste. */
  /* Panjang kolom yang paling sering muncul */
  function modusPanjang(kumpulan) {
    const hitung = {};
    kumpulan.forEach(r => { hitung[r.length] = (hitung[r.length] || 0) + 1; });
    const kunci = Object.keys(hitung).sort((a, b) => hitung[b] - hitung[a])[0];
    return Number(kunci) || 0;
  }

  function pecahTeks(teks) {
    const semuaBaris = String(teks).replace(/\r\n?/g, '\n').split('\n');
    const baris = semuaBaris.filter(l => l.trim());
    if (!baris.length) return { header: [], data: [], pemisah: ',' };

    // --- hitung jumlah bidang tiap kandidat pemisah secara konsisten ---
    // pakai parser ber-quote supaya koma dalam tanda kutip tidak dihitung
    const uji = (kandidat) => {
      const n = Math.min(baris.length, 30); // sampel 30 baris pertama
      const jumlah = [];
      for (let i = 0; i < n; i++) jumlah.push(parseBarisCSV(baris[i], kandidat).length);
      const modus = jumlah.slice().sort((a, b) =>
        jumlah.filter(v => v === b).length - jumlah.filter(v => v === a).length)[0];
      const konsisten = jumlah.filter(v => v === modus).length / jumlah.length;
      return { bidang: modus, konsisten };
    };

    // prioritas: tab, titik-koma, koma — tapi hanya kalau hasilnya
    // benar-benar multi-kolom DAN konsisten di mayoritas baris
    const kandidat = ['\t', ';', ','];
    let pemisah = ',', terbaik = { bidang: 1, konsisten: 0 };
    for (const k of kandidat) {
      const r = uji(k);
      if (r.bidang > 1 && r.konsisten >= 0.8 && r.bidang > terbaik.bidang) {
        pemisah = k; terbaik = r;
      }
    }

    // --- temukan baris header yang sebenarnya ---
    // File ekspor iNOX sering punya baris judul di atas header asli
    // (mis. "Riwayat stok produk") dan baris "Total:" di bawah data.
    // Header harus baris dengan kata kunci kolom TERBANYAK, dan
    // jumlah kolomnya harus cocok dengan mayoritas baris data.
    const KATA_HEADER = /^(no|sku|kode|produk|nama|barang|varian|variasi|kategori|category|lokasi|location|stok|qty|jumlah|harga|price|rak|bin|slot|tindakan|action)/i;

    // hitung panjang kolom yang paling sering muncul di data
    const hitungPanjang = {};
    for (let i = 0; i < Math.min(baris.length, 200); i++) {
      const n = parseBarisCSV(baris[i], pemisah).length;
      hitungPanjang[n] = (hitungPanjang[n] || 0) + 1;
    }
    const panjangModus = Number(Object.keys(hitungPanjang)
      .sort((a, b) => hitungPanjang[b] - hitungPanjang[a])[0]);

    let idxHeader = 0, skorTerbaik = -1;
    const batas = Math.min(baris.length, 10);
    for (let i = 0; i < batas; i++) {
      const sel = parseBarisCSV(baris[i], pemisah);
      if (sel.length < 2) continue;
      const kena = sel.filter(x => KATA_HEADER.test(String(x).trim())).length;
      // Baris harus benar-benar mengandung kata kunci kolom (minimal 3),
      // supaya baris data ("Riwayat stok produk") tidak ikut terpilih.
      if (kena < 3) continue;
      const cocok = sel.length === panjangModus;
      const nilai = kena * 10 + (cocok ? 100 : 0);
      if (nilai > skorTerbaik) { skorTerbaik = nilai; idxHeader = i; }
    }

    let header = parseBarisCSV(baris[idxHeader], pemisah);

    // --- selaraskan header dengan data yang sebenarnya ---
    // Kasus umum dari ekspor iNOX:
    //   header lebih panjang (ada "Opsional 1..4" kosong)
    //   sebagian baris data diawali judul bocor ("Riwayat stok produk")
    const semua = baris.slice(idxHeader + 1).map(l => parseBarisCSV(l, pemisah));

    // buang kolom judul di awal bila mayoritas baris awalnya bukan SKU
    const KATA_JUDUL = /^(riwayat|daftar|laporan)\b/i;
    const diawaliJudul = semua.length > 0 &&
      semua.slice(0, 10).filter(r => KATA_JUDUL.test(String(r[0] || '').trim())).length >= 3;
    const barisData = diawaliJudul ? semua.map(r => r.slice(1)) : semua;

    // header harus sepanjang modus baris data
    let headerFinal = header;
    if (diawaliJudul || header.length > modusPanjang(barisData)) {
      headerFinal = header.slice(1);          // buang kolom judul dari header juga
    }
    const panjangFinal = modusPanjang(barisData);
    if (panjangFinal > 1 && headerFinal.length !== panjangFinal) {
      // ambil `panjangFinal` kolom dari header, mulai setelah kolom judul
      const mulai = diawaliJudul ? 1 : 0;
      headerFinal = header.slice(mulai, mulai + panjangFinal);
    }

    // --- susun data, buang baris sampah ---
    const KATA_SAMPAH = /^(riwayat|total|jumlah|subtotal|laporan|daftar)\b/i;
    const data = [];
    let dibuang = 0;
    for (const r of barisData) {
      if (r.length !== headerFinal.length) { dibuang++; continue; }
      if (KATA_SAMPAH.test(String(r[0] || '').trim())) { dibuang++; continue; }
      if (!r.some(x => String(x).trim() !== '')) { dibuang++; continue; }
      data.push(r);
    }
    return { header: headerFinal, data, pemisah, konsistensi: terbaik.konsisten,
             barisHeader: idxHeader, barisDibuang: dibuang, panjangData: panjangFinal };
  }

  /* Parser satu baris CSV — menghormati tanda kutip ganda.
     "Lcd iPhone 12, 12 Pro" tetap 1 kolom, tidak terpecah. */
  function parseBarisCSV(baris, pemisah) {
    const out = [];
    let cur = '', dalamKutip = false;
    const s = String(baris);
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (dalamKutip) {
        if (c === '"') {
          if (s[i + 1] === '"') { cur += '"'; i++; }   // "" -> kutip literal
          else dalamKutip = false;
        } else cur += c;
      } else {
        if (c === '"') dalamKutip = true;
        else if (c === pemisah) { out.push(cur.trim()); cur = ''; }
        else cur += c;
      }
    }
    out.push(cur.trim());
    return out;
  }

  /* Pratinjau impor — belum menyimpan apa pun */
  function imporPratinjau(teks) {
    const { header, data, pemisah } = pecahTeks(teks);
    if (!header.length || !data.length) return { ok: false, pesan: 'Data kosong' };
    const kolom = tebakKolom(header);
    const baris = [];
    let baru = 0, update = 0, dilewati = 0;
    const seen = new Set();
    data.forEach((r, i) => {
      const sku = String(r[kolom.sku] || '').trim();
      const nama = String(r[kolom.nama] || '').trim();
      const varian = kolom.varian !== null ? String(r[kolom.varian] || '').trim() : '';
      const kategori = kolom.kategori !== null ? String(r[kolom.kategori] || '').trim() : '';
      if (!sku || !nama) { dilewati++; return; }
      if (seen.has(sku)) { dilewati++; return; }
      seen.add(sku);
      const ada = produkBySku(sku);
      if (ada) update++; else baru++;
      if (baris.length < 8) baris.push({ sku, nama, varian, kategori, status: ada ? 'update' : 'baru' });
    });
    return { ok: true, kolom, header, pemisah, total: data.length, baru, update, dilewati, contoh: baris };
  }

  /* Jalankan impor */
  function imporJalankan(teks) {
    const { header, data } = pecahTeks(teks);
    if (!header.length || !data.length) return { ok: false, pesan: 'Data kosong' };
    const kolom = tebakKolom(header);
    const hasil = { baru: 0, update: 0, dilewati: 0, daftarBaru: [], daftarUpdate: [] };
    const seen = new Set();
    data.forEach(r => {
      const sku = String(r[kolom.sku] || '').trim();
      const nama = String(r[kolom.nama] || '').trim();
      const varian = kolom.varian !== null ? String(r[kolom.varian] || '').trim() : '';
      const kategori = kolom.kategori !== null ? String(r[kolom.kategori] || '').trim() : '';
      const barcode = kolom.barcode !== null ? String(r[kolom.barcode] || '').trim() : '';
      if (!sku || !nama || seen.has(sku)) { hasil.dilewati++; return; }
      seen.add(sku);
      const ada = produkBySku(sku);
      if (ada) {
        ada.nama = nama || ada.nama;
        if (varian) ada.varian = varian;
        if (kategori) ada.kategori = kategori;
        if (barcode) ada.barcode = barcode;
        hasil.update++;
      } else {
        const p = produkTambah(sku, nama, varian, kategori);
        if (barcode) p.barcode = barcode;
        hasil.baru++;
        if (hasil.daftarBaru.length < 50) hasil.daftarBaru.push(sku);
      }
    });
    logAksi('produk.impor', `${hasil.baru} baru, ${hasil.update} update`);
    /* Impor massal = perubahan besar. Tanpa backup, satu impor salah
       hampir tidak bisa dibatalkan (tidak ada tombol undo impor). */
    backupSimpan('sebelum impor ' + (hasil.baru + hasil.update) + ' produk');
    save();
    return { ok: true, ...hasil };
  }

  /* ============================================================
     STOK SISTEM (dari iNOX) — pembanding opname
     ============================================================ */

  /* Tebak kolom dari ekspor stok iNOX */
  function tebakKolomStok(header) {
    const peta = { sku: null, nama: null, varian: null, stok: null, kategori: null, rak: null };
    header.forEach((h, i) => {
      const t = String(h || '').toLowerCase().trim();
      if (peta.rak === null && /^rak$|rak\/|lokasi rak|kode rak|bin|slot/.test(t)) peta.rak = i;
      else if (peta.stok === null && /stok\s*\(|stok saat ini|current stock|qty|kuantitas|jumlah/.test(t)) peta.stok = i;
      else if (peta.sku === null && /^sku$|kode|code/.test(t)) peta.sku = i;
      else if (peta.varian === null && /varian|variasi|variant/.test(t)) peta.varian = i;
      else if (peta.kategori === null && /kategori|category/.test(t)) peta.kategori = i;
      else if (peta.nama === null && /produk|nama|name|barang/.test(t)) peta.nama = i;
    });
    if (peta.sku === null) peta.sku = 0;
    return peta;
  }

  /* Ambil stok dari sebuah baris.
     Buang pemisah ribuan tapi JANGAN menelan SKU numerik panjang
     (barcode EAN-13) yang bisa terbaca sebagai stok raksasa. */
  function ambilStok(sel) {
    let s = String(sel == null ? '' : sel).trim();
    if (!s) return { nilai: 0, curiga: false };
    // buang mata uang & satuan di depan/belakang, sisakan angkanya
    s = s.replace(/[^\d.,\-]/g, '');
    if (!s) return { nilai: 0, curiga: false };
    // normalisasi: titik/koma ribuan -> hapus ; koma desimal -> titik
    //   "1.500.000" -> 1500000 | "1.234" -> 1234 | "1,5" -> 1.5
    if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    else if (/^-?\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, '');
    else if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.');
    s = s.replace(/[^\d.\-]/g, '');
    const n = Number(s) || 0;
    // nilai tak wajar: SKU/barcode panjang atau stok tidak realistis
    const curiga = Math.abs(n) > 10000;
    return { nilai: n, curiga };
  }

  /* Validasi hasil pratinjau impor stok.
     Mengembalikan daftar peringatan supaya UI bisa menolak data kacau. */
  function validasiImporStok(hasil) {
    const pesan = [];
    let parah = false;
    const { totalUnit, jumlah, contoh, kolom, header } = hasil;

    // 1. kolom stok harus terdeteksi & bukan kolom SKU
    if (kolom && kolom.stok === kolom.sku) {
      pesan.push('Kolom stok sama dengan kolom SKU — pemisah kolom kemungkinan salah.');
      parah = true;
    }

    // 2. rata-rata unit per produk tidak wajar
    const rata = jumlah ? totalUnit / jumlah : 0;
    if (rata > 500) {
      pesan.push(`Rata-rata ${Math.round(rata)} unit/produk — tidak wajar. Kemungkinan kolom bergeser dan yang terbaca adalah harga.`);
      parah = true;
    }

    // 3. ada baris yang nilainya sangat besar (barcode / harga)
    const aneh = (contoh || []).filter(c => Math.abs(Number(c.stok) || 0) > 10000);
    if (aneh.length) {
      pesan.push(`${aneh.length} baris bernilai > 10.000 (mis. "${aneh[0].stok}") — kemungkinan barcode/harga, bukan stok.`);
      parah = true;
    }

    // 4. jumlah kolom antar baris
    if (kolom && header && header.length < 3) {
      pesan.push('Terdeteksi kurang dari 3 kolom — periksa apakah pemisah kolom benar.');
      parah = true;
    }

    // 5. jumlah kolom TIDAK KONSISTEN antar baris -> kolom bergeser
    if (hasil.kolomTidakKonsisten && hasil.kolomTidakKonsisten > 0) {
      const nH = header ? header.length : '?';
      pesan.push(
        `${hasil.kolomTidakKonsisten} baris punya jumlah kolom berbeda dari header ` +
        `(${nH} kolom) dan diabaikan. Kemungkinan ada koma/titik di dalam nama produk.`
      );
      // baru dianggap fatal kalau banyak yang terbuang
      if (hasil.kolomTidakKonsisten > 5) parah = true;
    }

    // 6. ada baris yang kolom stoknya kosong padahal baris lain terisi
    if (hasil.stokKosong && hasil.jumlah && hasil.stokKosong / hasil.jumlah > 0.3) {
      pesan.push(`${hasil.stokKosong} dari ${hasil.jumlah} baris tanpa nilai stok — kolom stok mungkin salah.`);
      parah = true;
    }

    return { pesan, parah };
  }

  /* ============================================================
     IMPOR TERPADU — satu kali tempel, semua terisi
     1. Impor master produk (kalau belum ada)
     2. Simpan stok sistem untuk lokasi itu
     3. Siap dipakai di Opname & Bandingkan
     ============================================================ */
  function imporTerpadu(teks, lokasi_id, sumber) {
    if (!lokasi_id) return { ok: false, pesan: 'Pilih lokasi dulu' };

    /* BACA LEWAT excellen() — pratinjau & impor memakai aggregator yang
       sama, jadi angka di layar pasti sama dengan yang ditulis. */
    const x = excellen(teks, lokasi_id);
    if (!x.ok) return { ok: false, pesan: x.pesan || 'Data kosong' };
    if (x.kolom.stok === null) return { ok: false, pesan: 'Kolom stok tidak ditemukan' };
    if (!x.baris.length) return { ok: false, pesan: 'Tidak ada baris yang cocok dengan cabang tujuan' };

    const kolom = x.kolom;
    let produkBaru = 0, produkAda = 0;
    const skuProduk = new Set(db.produk.map(p => p.sku.toLowerCase()));

    // --- 2) stok sistem: ganti data lokasi ini ---
    db.stok_sistem = db.stok_sistem.filter(v => v.lokasi_id !== lokasi_id);
    const batch = 'S' + Date.now().toString(36).toUpperCase();

    let masuk = 0, jumlahUnit = 0, dipetakan = 0, rakTidakDitemukan = 0;

    x.baris.forEach(e => {
      const sku = e.sku, nama = e.nama, varian = e.varian, kategori = e.kategori, stok = e.stok;

      // --- 1) produk: tambah yang belum ada ---
      if (nama && !skuProduk.has(sku.toLowerCase())) {
        const varBersih = /^dummy$/i.test(varian) ? '' : varian;
        db.produk.push({
          id: uid(), sku, nama, varian: varBersih,
          kategori: kategori || 'SPAREPART', satuan: 'Pcs'
        });
        skuProduk.add(sku.toLowerCase());
        produkBaru++;
      } else if (nama) {
        produkAda++;
      }

      db.stok_sistem.push({
        id: uid(), lokasi_id, batch, sku, nama, varian,
        kategori, stok, diimpor: now()
      });
      masuk++;
      jumlahUnit += stok;

      // kalau ada kolom RAK → sekalian petakan posisi
      if (kolom.rak !== null) {
        const kodeRak = e.kodeRak || '';
        if (kodeRak) {
          const rak = rakDariKode(kodeRak, lokasi_id);
          if (rak) {
            const prod = db.produk.find(y => y.sku.toLowerCase() === sku.toLowerCase());
            if (prod && stok > 0) {
              const ada = db.posisi.find(p => p.produk_id === prod.id && p.rak_id === rak.id && Number(p.level) === 1 && !p.slot);
              if (ada) ada.qty = stok;
              else db.posisi.push({ id: uid(), produk_id: prod.id, rak_id: rak.id, level: 1, slot: '', qty: stok });
              dipetakan++;
            }
          } else {
            rakTidakDitemukan++;
          }
        }
      }
    });

    db.stok_sistem_meta.unshift({
      batch, lokasi_id, jumlah: masuk, totalUnit: jumlahUnit,
      waktu: now(), oleh: (userAktif() || {}).nama || 'admin',
      sumber: sumber || 'iNOX', produkBaru, produkAda
    });
    if (db.stok_sistem_meta.length > 50) db.stok_sistem_meta.length = 50;

    logAksi('impor.terpadu', `${produkBaru} produk baru, ${masuk} stok sistem, ${dipetakan} dipetakan`);
    /* impor stok sistem menimpa seluruh stok cabang tsb — wajib backup,
       tidak ada tombol undo untuk impor */
    backupSimpan('sebelum impor stok ' + (x.dipakaiCabang || lokasi_id) + ' (' + masuk + ' produk)');
    save();
    return {
      ok: true, batch, masuk, jumlahUnit, produkBaru, produkAda, dipetakan, rakTidakDitemukan,
      /* rekonsiliasi: kalau ini tidak sama dengan pratinjau, ada bug */
      cabangDipakai: x.dipakaiCabang, dicampur: x.dicampur, gabungBaris: x.gabungSku
    };
  }


  /* Pratinjau impor terpadu */
  /* ============================================================
     SATU SUMBER UNTUK PRATINJAU & IMPOR
     Semua baris file -> daftar TERAGREGASI per (SKU, varian) per cabang.
     Dipakai imporTerpaduPratinjau() DAN imporTerpadu() supaya angka yang
     dilihat user PASTI sama dengan angka yang ditulis. Dulu keduanya
     menghitung sendiri-sendiri dengan parser berbeda (pratinjau pakai
     ambilStok, impor pakai replace polos) → "2.193" terbaca 2.193 di impor
     tapi 2193 di pratinjau.
     ============================================================ */
  function tebakKolomLokasi(header) {
    for (let i = 0; i < header.length; i++) {
      const t = String(header[i] || '').toLowerCase().trim();
      if (/^lokasi$|location|^cabang$|^branch$|^gudang$|^toko$/.test(t)) return i;
    }
    return null;
  }

  /* excellen: baris file -> { sku, nama, varian, kategori, stok, lokasi, ... } */
  function excellen(teks, lokasiId) {
    const p = pecahTeks(teks);
    const { header, data } = p;
    const kolom = tebakKolomStok(header);
    kolom.lokasi = tebakKolomLokasi(header);

    /* Kumpulkan semua baris lebih dulu —JANGAN buang duplikat di sini.
       SKU yang sama bisa muncul beberapa kali (mis. 1 baris per cabang,
       atau 1 baris per zona). Yang benar dijumlahkan, bukan diambil
       baris pertama — itu sumber angka yang meleset. */
    const peta = new Map();   /* key = lokasi|sku|varian */
    const cabangDiFile = new Map();
    let barisKosong = 0, curiga = 0, gabungSku = 0;

    data.forEach(r => {
      const sku = String(r[kolom.sku] || '').trim();
      if (!sku) { barisKosong++; return; }
      const nama = kolom.nama !== null ? String(r[kolom.nama] || '').trim() : '';
      const varian = kolom.varian !== null ? String(r[kolom.varian] || '').trim() : '';
      const kategori = kolom.kategori !== null ? String(r[kolom.kategori] || '').trim() : '';
      const lokasi = kolom.lokasi !== null ? String(r[kolom.lokasi] || '').trim() : '';
      if (lokasi) cabangDiFile.set(lokasi, (cabangDiFile.get(lokasi) || 0) + 1);

      const st = ambilStok(r[kolom.stok]);
      if (st.curiga) curiga++;

      const key = lokasi + '|' + sku.toLowerCase() + '|' + varian.toLowerCase();
      let e = peta.get(key);
      if (!e) {
        e = { sku, nama, varian, kategori, lokasi, stok: 0, baris: 0 };
        peta.set(key, e);
      }
      e.stok += st.nilai;        /* PENJUMLAHAN — bukan menimpa */
      e.baris++;
      if (!e.nama && nama) e.nama = nama;
      if (!e.kategori && kategori) e.kategori = kategori;
    });
    peta.forEach(e => { if (e.baris > 1) gabungSku += e.baris - 1; });

    /* --- tentukan cabang tujuan ---
       Kalau file punya kolom Lokasi dan isinya lebih dari satu cabang,
       JANGAN pernah mencampur: hanya baris milik cabang tujuan yang
       dipakai. Baris tanpa nilai cabang di file multi-cabang TIDAK boleh
       ikut — itu produk tanpa cabang (0 stok) dan akan mengacaukan daftar.
       Kalau file cuma satu cabang, baris kosong lokasi tetap dipakai:
       ekspor satu cabang sering membiarkan kolom itu kosong. */
    const semuaCabang = Array.from(cabangDiFile.keys()).filter(x => x);
    let dipakaiCabang = '', dicampur = false, tanpaCabang = 0;
    let baris = Array.from(peta.values());
    if (semuaCabang.length > 1) {
      dicampur = true;
      const tujuan = kodeLokasiTujuan(lokasiId);
      dipakaiCabang = tujuan || '';
      const semua = baris;
      /* Mode ketat: baris tanpa nilai cabang TIDAK boleh ikut. File iNOX
         multi-cabang punya ratusan baris produk tanpa cabang (stok 0) —
         kalau ikut, daftar produk cabang ini jadi berantakan. */
      baris = semua.filter(e => !!e.lokasi && cocokLokasi(e.lokasi, tujuan));
      tanpaCabang = semua.filter(e => !e.lokasi).length;
    }

    return {
      ok: !!(header.length && data.length),
      pesan: (!header.length || !data.length) ? 'Data kosong' : '',
      kolom, header, pemisah: p.pemisah,
      baris,
      semuaCabang, dipakaiCabang, dicampur,
      barisKosong, curiga, gabungSku, tanpaCabang,
      barisDibuang: p.barisDibuang || 0,
      kolomTidakKonsisten: p.barisDibuang || 0,
      totalUnit: baris.reduce((s, e) => s + e.stok, 0)
    };
  }

  /* kode lokasi tujuan (mis. "KWSN") */
  function kodeLokasiTujuan(lokasiId) {
    const l = db.lokasi.find(x => x.id === lokasiId);
    if (!l) return '';
    return (l.kode || l.nama || '').trim().toUpperCase();
  }
  /* "KWSN - Mega Mas", "KWSN", "Mega Mas" → cocok dengan kode lokasi */
  function cocokLokasi(teksLokasi, kode) {
    const a = String(teksLokasi || '').trim().toUpperCase();
    if (!a || !kode) return true;      /* tidak ada info → jangan menebak, biarkan */
    return a === kode || a.indexOf(kode) >= 0;
  }

  function imporTerpaduPratinjau(teks, lokasi_id) {
    const x = excellen(teks, lokasi_id);
    if (!x.ok) return { ok: false, pesan: x.pesan };

    const skuAda = new Set(db.produk.map(p => p.sku.toLowerCase()));
    let produkBaru = 0, produkAda = 0, stokKosong = 0;
    const contoh = [];
    x.baris.forEach(e => {
      if (e.nama && !skuAda.has(e.sku.toLowerCase())) produkBaru++; else produkAda++;
      if (contoh.length < 6) contoh.push({ sku: e.sku, nama: e.nama, varian: e.varian, stok: e.stok });
    });

    const hasil = {
      ok: true, kolom: x.kolom, header: x.header, pemisah: x.pemisah,
      jumlah: x.baris.length, totalUnit: x.totalUnit,
      produkBaru, produkAda, dilewati: x.barisKosong, contoh, stokCuriga: x.curiga,
      kolomTidakKonsisten: x.kolomTidakKonsisten,
      stokKosong: x.baris.some(e => !e.stok && e.baris === 1) ? 1 : 0,
      /* audit baru — wajib ditampilkan ke user */
      semuaCabang: x.semuaCabang, dipakaiCabang: x.dipakaiCabang,
      dicampur: x.dicampur, gabungBaris: x.gabungSku, tanpaCabang: x.tanpaCabang,
      totalProdukSekarang: db.produk.length
    };
    const v = validasiImporStok(hasil);
    hasil.peringatan = v.pesan;
    hasil.bermasalah = v.parah;
    if (x.dicampur) {
      hasil.bermasalah = true;
      hasil.peringatan = hasil.peringatan.concat([
        `File berisi ${x.semuaCabang.length} cabang (${x.semuaCabang.join(', ')}). ` +
        `Hanya baris cabang "${x.dipakaiCabang || '?'}" yang akan dipakai — sisanya DIBUANG, bukan dijumlahkan.`
      ]);
    }
    return hasil;
  }

  function stokSistemPratinjau(teks) {
    const { header, data, pemisah } = pecahTeks(teks);
    if (!header.length || !data.length) return { ok: false, pesan: 'Data kosong' };
    const kolom = tebakKolomStok(header);
    if (kolom.stok === null) return { ok: false, pesan: 'Kolom stok tidak ditemukan. Pastikan ada kolom "Stok (Pc)" atau serupa.' };

    const contoh = [];
    let total = 0, kosong = 0, curigaJml = 0, kolomBeda = 0, stokKosong = 0;
    data.forEach(r => {
      const sku = String(r[kolom.sku] || '').trim();
      const nama = kolom.nama !== null ? String(r[kolom.nama] || '').trim() : '';
      const selStok = r[kolom.stok];
      if (selStok === undefined || String(selStok).trim() === '') stokKosong++;
      const st = ambilStok(selStok);
      if (st.curiga) curigaJml++;
      if (r.length !== header.length) kolomBeda++;
      if (!sku) { kosong++; return; }
      total += st.nilai;
      if (contoh.length < 8) contoh.push({ sku, nama, varian: kolom.varian !== null ? String(r[kolom.varian] || '').trim() : '', stok: st.nilai });
    });
    const hasil = { ok: true, kolom, header, pemisah, jumlah: data.length - kosong, totalUnit: total, dilewati: kosong, contoh, stokCuriga: curigaJml, kolomTidakKonsisten: kolomBeda, stokKosong };
    const v = validasiImporStok(hasil);
    hasil.peringatan = v.pesan;
    hasil.bermasalah = v.parah;
    return hasil;
  }

  /* Jalankan impor stok sistem untuk satu lokasi */
  function stokSistemImpor(teks, lokasi_id, sumber) {
    const { header, data } = pecahTeks(teks);
    if (!header.length || !data.length) return { ok: false, pesan: 'Data kosong' };
    const kolom = tebakKolomStok(header);
    if (kolom.stok === null) return { ok: false, pesan: 'Kolom stok tidak ditemukan' };
    if (!lokasi_id) return { ok: false, pesan: 'Pilih lokasi dulu' };

    // hapus data lama untuk lokasi ini
    db.stok_sistem = db.stok_sistem.filter(x => x.lokasi_id !== lokasi_id);

    const batch = 'S' + Date.now().toString(36).toUpperCase();
    let masuk = 0, jumlahUnit = 0;
    data.forEach(r => {
      const sku = String(r[kolom.sku] || '').trim();
      if (!sku) return;
      const nama = kolom.nama !== null ? String(r[kolom.nama] || '').trim() : '';
      const varian = kolom.varian !== null ? String(r[kolom.varian] || '').trim() : '';
      const kategori = kolom.kategori !== null ? String(r[kolom.kategori] || '').trim() : '';
      let stok = String(r[kolom.stok] || '0').replace(/[^\d.-]/g, '');
      stok = Number(stok) || 0;
      db.stok_sistem.push({
        id: uid(), lokasi_id, batch, sku, nama, varian, kategori,
        stok, diimpor: now()
      });
      masuk++;
      jumlahUnit += stok;
    });

    db.stok_sistem_meta.unshift({
      batch, lokasi_id, jumlah: masuk, totalUnit: jumlahUnit,
      waktu: now(), oleh: (userAktif() || {}).nama || 'admin',
      sumber: sumber || 'iNOX'
    });
    if (db.stok_sistem_meta.length > 50) db.stok_sistem_meta.length = 50;

    logAksi('stokSistem.impor', `${masuk} produk, ${jumlahUnit} unit`);
    save();
    return { ok: true, batch, masuk, jumlahUnit };
  }

  function stokSistemList(lokasi_id) {
    return lokasi_id ? db.stok_sistem.filter(x => x.lokasi_id === lokasi_id) : db.stok_sistem;
  }
  function stokSistemMeta() { return db.stok_sistem_meta; }
  function stokSistemBySku(sku, lokasi_id) {
    return db.stok_sistem.find(x =>
      x.lokasi_id === lokasi_id && x.sku.toLowerCase() === String(sku).toLowerCase().trim());
  }
  function stokSistemHapus(lokasi_id) {
    db.stok_sistem = db.stok_sistem.filter(x => x.lokasi_id !== lokasi_id);
    save();
  }

  /* ============================================================
     BANDINGKAN: stok sistem (iNOX) vs hasil hitung fisik
     ============================================================ */
  function bandingkan(lokasi_id) {
    const sistem = stokSistemList(lokasi_id);
    if (!sistem.length) return { ok: false, pesan: 'Belum ada stok sistem untuk lokasi ini' };

    // ambil hitungan fisik terbaru dari opname yang selesai/berjalan
    const opnames = db.opname.filter(o => o.lokasi_id === lokasi_id);
    const opnameIds = opnames.map(o => o.id);
    const fisikMap = {};   // sku → total fisik
    db.opname_item.filter(x => opnameIds.includes(x.opname_id)).forEach(x => {
      /*只有 rak milik lokasi ini yang boleh ikut. Data lama bisa saja punya
         item dari rak lokasi lain — kalau ikut dijumlahkan, hasil banding
         lokasi A jadi tercampur lokasi B tanpa jejak. */
      if (!rakMilikLokasi(x.rak_id, lokasi_id)) return;
      const p = db.produk.find(y => y.id === x.produk_id);
      if (!p) return;
      fisikMap[p.sku] = (fisikMap[p.sku] || 0) + Number(x.qty_fisik);
    });

    const catatan = [];
    const skuSistem = new Set();
    sistem.forEach(s => {
      skuSistem.add(s.sku.toLowerCase());
      const fisik = fisikMap[s.sku] !== undefined ? fisikMap[s.sku] : null;
      if (fisik === null) return;   // belum dihitung
      const selisih = fisik - Number(s.stok);
      catatan.push({
        sku: s.sku, nama: s.nama, varian: s.varian,
        stokSistem: Number(s.stok), stokFisik: fisik, selisih,
        ada: catatan.length
      });
    });

    // barang dihitung tapi tidak ada di sistem
    Object.keys(fisikMap).forEach(sku => {
      if (!skuSistem.has(sku.toLowerCase())) {
        const p = db.produk.find(x => x.sku.toLowerCase() === sku.toLowerCase());
        catatan.push({
          sku, nama: p ? p.nama : '?', varian: p ? p.varian : '',
          stokSistem: 0, stokFisik: fisikMap[sku], selisih: fisikMap[sku], tidakDiSistem: true
        });
      }
    });

    const cocok = catatan.filter(x => x.selisih === 0).length;
    const beda = catatan.filter(x => x.selisih !== 0).length;

    return {
      ok: true,
      totalSistem: sistem.length,
      totalDihitung: catatan.length,
      cocok, beda,
      catatan: catatan.sort((a, b) => Math.abs(b.selisih) - Math.abs(a.selisih)),
      belumDihitung: sistem.length - catatan.filter(x => !x.tidakDiSistem).length
    };
  }

  /* ============================================================ */

  /* ---------- LOKASI ---------- */
  function lokasiTambah(nama, kode) {
    if (!izin('lokasi.tambah')) return { ok: false, pesan: 'Tidak berhak menambah lokasi' };
    const r = { id: uid(), nama, kode: kode || nama.slice(0, 4).toUpperCase() };
    db.lokasi.push(r); logAksi('lokasi.tambah', r.nama); save(); return r;
  }
  function lokasiList() { return db.lokasi; }
  function lokasiHapus(id) {
    if (!izin('lokasi.hapus')) return { ok: false, pesan: 'Tidak berhak menghapus lokasi' };
    db.lokasi = db.lokasi.filter(x => x.id !== id);
    const zids = db.zona.filter(z => z.lokasi_id === id).map(z => z.id);
    db.zona = db.zona.filter(z => z.lokasi_id !== id);
    const rids = db.rak.filter(r => zids.includes(r.zona_id)).map(r => r.id);
    db.rak = db.rak.filter(r => !zids.includes(r.zona_id));
    db.posisi = db.posisi.filter(p => !rids.includes(p.rak_id));
    logAksi('lokasi.hapus', id); save();
  }

  /* ---------- ZONA ---------- */
  function zonaTambah(lokasi_id, nama, kode) {
    if (!izin('zona.tambah')) return { ok: false, pesan: 'Tidak berhak menambah zona' };
    const r = { id: uid(), lokasi_id, nama, kode: kode || nama.slice(0, 3).toUpperCase() };
    db.zona.push(r); logAksi('zona.tambah', r.nama); save(); return r;
  }
  function zonaList(lokasi_id) {
    return lokasi_id ? db.zona.filter(z => z.lokasi_id === lokasi_id) : db.zona;
  }
  function zonaHapus(id) {
    if (!izin('zona.hapus')) return { ok: false, pesan: 'Tidak berhak menghapus zona' };
    db.zona = db.zona.filter(z => z.id !== id);
    const rids = db.rak.filter(r => r.zona_id === id).map(r => r.id);
    db.rak = db.rak.filter(r => r.zona_id !== id);
    db.posisi = db.posisi.filter(p => !rids.includes(p.rak_id));
    logAksi('zona.hapus', id); save();
  }

  /* ---------- RAK ---------- */
  function rakTambah(zona_id, kode, nama, level_count) {
    if (!izin('rak.tambah')) return { ok: false, pesan: 'Tidak berhak menambah rak' };
    /* tata = null → posisi dihitung grid otomatis di 3D.
       tata = {x, z, rot} → posisi manual (denah 2D / geser di 3D). */
    const r = { id: uid(), zona_id, kode, nama: nama || kode, level_count: level_count || 1, tata: null };
    db.rak.push(r); logAksi('rak.tambah', r.kode); save(); return r;
  }

  /* Buat banyak rak sekaligus.
     Contoh: rakTambahMassal(zona_id, 'B', 1, 12) → B1..B12
     Awalan + nomor awal + nomor akhir */
  function rakTambahMassal(zona_id, awalan, dari, sampai, level_count) {
    if (!zona_id) return { ok: false, pesan: 'Pilih zona dulu' };
    const a = Number(dari) || 1, b = Number(sampai) || 1;
    if (b < a) return { ok: false, pesan: 'Nomor akhir harus lebih besar' };
    let dibuat = 0, dilewati = 0;
    const adaKode = new Set(db.rak.filter(r => r.zona_id === zona_id).map(r => r.kode.toUpperCase()));
    for (let i = a; i <= b; i++) {
      const kode = String(awalan || '') + i;
      if (adaKode.has(kode.toUpperCase())) { dilewati++; continue; }
      db.rak.push({
        id: uid(), zona_id, kode,
        nama: 'Rak ' + kode, level_count: Number(level_count) || 1, tata: null
      });
      adaKode.add(kode.toUpperCase());
      dibuat++;
    }
    logAksi('rak.massal', `${dibuat} rak (${awalan}${a}-${awalan}${b})`);
    save();
    return { ok: true, dibuat, dilewati };
  }

  /* Buat zona + rak standar sekaligus untuk satu lokasi.
     Struktur bawaan: LCD(A), Battery(B), Sparepart(C), Aksesoris(D) */
  function rakStandarBuat(lokasi_id, pola) {
    if (!lokasi_id) return { ok: false, pesan: 'Pilih lokasi dulu' };
    const standar = pola || [
      { nama: 'LCD / Touchscreen', kode: 'A', rak: 'A', dari: 1, sampai: 10, level: 5 },
      { nama: 'Battery',           kode: 'B', rak: 'B', dari: 1, sampai: 10, level: 4 },
      { nama: 'Sparepart & Flex',  kode: 'C', rak: 'C', dari: 1, sampai: 20, level: 6 },
      { nama: 'Aksesoris',         kode: 'D', rak: 'D', dari: 1, sampai: 8,  level: 3 }
    ];
    let zonaBaru = 0, rakBaru = 0;
    standar.forEach(s => {
      let z = db.zona.find(x => x.lokasi_id === lokasi_id && x.kode === s.kode);
      if (!z) {
        z = { id: uid(), lokasi_id, nama: s.nama, kode: s.kode };
        db.zona.push(z); zonaBaru++;
      }
      const r = rakTambahMassal(z.id, s.rak, s.dari, s.sampai, s.level);
      if (r.ok) rakBaru += r.dibuat;
    });
    logAksi('rak.standar', `${zonaBaru} zona, ${rakBaru} rak`);
    save();
    return { ok: true, zonaBaru, rakBaru };
  }

  function rakList(zona_id) {
    return zona_id ? db.rak.filter(r => r.zona_id === zona_id) : db.rak;
  }
  function rakListLokasi(lokasi_id) {
    const zonaIds = db.zona.filter(z => z.lokasi_id === lokasi_id).map(z => z.id);
    return db.rak.filter(r => zonaIds.includes(r.zona_id));
  }
  /* cari rak dari kode (untuk impor & scan) */
  /* Petakan posisi cepat — dipakai saat opname.
     Kalau barang sudah ada di rak itu → tambah qty.
     Kalau belum → buat posisi baru. */
  function petakanCepat(produk_id, rak_id, qty, mode) {
    const q = Number(qty) || 0;
    if (!produk_id || !rak_id) return { ok: false, pesan: 'Data tidak lengkap' };
    const ada = db.posisi.find(p => p.produk_id === produk_id && p.rak_id === rak_id && Number(p.level) === 1 && !p.slot);
    const m = mode || 'set';
    if (ada) {
      ada.qty = m === 'tambah' ? Number(ada.qty) + q : q;
      if (Number(ada.qty) <= 0) db.posisi = db.posisi.filter(p => p.id !== ada.id);
    } else if (q > 0) {
      db.posisi.push({ id: uid(), produk_id, rak_id, level: 1, slot: '', qty: q });
    }
    logAksi('petakan', `${produk_id} → ${rak_id} (${q})`);
    save();
    return { ok: true };
  }

  /* Apakah produk sudah punya posisi rak di lokasi ini? */
  function sudahDipetakan(produk_id, lokasi_id) {
    const rakIds = lokasi_id ? rakListLokasi(lokasi_id).map(r => r.id) : db.rak.map(r => r.id);
    return db.posisi.some(p => p.produk_id === produk_id && rakIds.includes(p.rak_id) && Number(p.qty) > 0);
  }

  function rakDariKode(kode, lokasi_id) {
    const k = String(kode || '').trim().toUpperCase();
    if (!k) return null;
    const daftar = lokasi_id ? rakListLokasi(lokasi_id) : db.rak;
    // cocokkan label lengkap dulu
    let r = daftar.find(x => rakLabel(x).toUpperCase() === k);
    if (r) return r;
    // lalu kode rak saja
    r = daftar.find(x => (x.kode || '').toUpperCase() === k);
    if (r) return r;
    // terakhir: mengandung
    return daftar.find(x => rakLabel(x).toUpperCase().includes(k)) || null;
  }
  /* peta rak: isi per rak + mana yang kosong */
  function petaRak(lokasi_id) {
    const daftar = lokasi_id ? rakListLokasi(lokasi_id) : db.rak;
    return daftar.map(r => {
      const isi = db.posisi.filter(p => p.rak_id === r.id && Number(p.qty) > 0)
        .map(p => {
          const prod = db.produk.find(x => x.id === p.produk_id);
          return { produk: prod, qty: Number(p.qty), level: p.level, slot: p.slot || '' };
        }).filter(x => x.produk);
      const total = isi.reduce((s, x) => s + x.qty, 0);
      return {
        rak: r, label: rakLabel(r), isi, total,
        jenis: isi.length, kosong: isi.length === 0
      };
    }).sort((a, b) => a.label.localeCompare(b.label));
  }
  function rakHapus(id) {
    if (!izin('rak.hapus')) return { ok: false, pesan: 'Tidak berhak menghapus rak' };
    backupSimpan('sebelum hapus rak ' + id);
    db.rak = db.rak.filter(r => r.id !== id);
    db.posisi = db.posisi.filter(p => p.rak_id !== id);
    logAksi('rak.hapus', id); save();
  }
  /* kode rak lengkap: KWSN-B2 */
  function rakLabel(rak) {
    if (!rak) return '-';
    const z = db.zona.find(x => x.id === rak.zona_id);
    const l = z ? db.lokasi.find(x => x.id === z.lokasi_id) : null;
    return [l ? l.kode : '?', z ? z.kode : '?', rak.kode].join('-');
  }
  function rakLengkap(rak_id) {
    const rak = db.rak.find(r => r.id === rak_id);
    if (!rak) return { rak: null, zona: null, lokasi: null, label: '-' };
    const zona = db.zona.find(z => z.id === rak.zona_id) || null;
    const lokasi = zona ? db.lokasi.find(l => l.id === zona.lokasi_id) || null : null;
    return { rak, zona, lokasi, label: rakLabel(rak) };
  }

  /* ---------- TATA RAK (posisi manual) ----------
     Rak TIDAK punya koordinat bawaan di data — 3D menghitungnya jadi grid
     otomatis. Field `tata` hanya berisi OVERRIDE:
        null            → pakai grid otomatis (rak lama, & hasil reset)
        {x, z, rot}     → posisi manual dalam METER (rot: 0 atau 1 = 90°)
     Kenapa override, bukan ganti grid: semua rak lama tanpa `tata` tetap
     persis seperti sekarang → nol risiko data.
     Normalisasi (bulat ke SNAP, batasi jarak) di sini supaya denah 2D, geser
     3D, dan hasil baca semua lewat SATU pintu — tidak bisa berbeda antar
     pemanggil. Cek tumpang tindih TIDAK di sini: butuh ukuran rak, itu
     urusan lapisan 3D. */
  const TATA_SNAP = 0.05, TATA_MAX = 60;
  /* Dimensi rak = SATU sumber kebenaran. Sebelumnya ada di scene3d.js dan
     denah butuh angka yang sama; begitu scene3d diubah, denah diam-diam
     berbeda. Sekarang scene3d & denah membacanya dari sini. */
  const RAK_DIM = { COLS: 8, RX: 1.55, RZ: 0.80, GAPX: 0.42, GAPZ: 1.50, LVL: 0.44 };
  function rakDim() { return RAK_DIM; }

  function rapikanTata(t) {
    if (!t || typeof t !== 'object') return null;
    const x = Number(t.x), z = Number(t.z);
    if (!isFinite(x) || !isFinite(z)) return null;
    const bulat = v => Math.round(v / TATA_SNAP) * TATA_SNAP;
    const clamp = v => Math.max(-TATA_MAX, Math.min(TATA_MAX, v));
    return {
      x: Number(clamp(bulat(x)).toFixed(2)),
      z: Number(clamp(bulat(z)).toFixed(2)),
      rot: (Number(t.rot) || 0) ? 1 : 0
    };
  }
  /* ===== MESIN TATA LETAK =====
     Satu fungsi yang mengubah daftar rak menjadi posisi dunia + bentrok.
     Dipakai oleh: 3D (scene3d), denah 2D (app.js), dan pengecekan simpan.
     Kalau tiga tempat punya rumus sendiri, mereka pasti akan berbeda
    wenewaktu salah satu diubah - dan itu yang terjadi: bentrok tidak pernah
     terdeteksi karena denah memakai x/sx sedangkan scene3d memakai _x/_sx. */
  function rakTataHitung(daftar) {
    const D = RAK_DIM;
    const rows = Math.max(1, Math.ceil((daftar || []).length / D.COLS));
    const SX = D.RX + D.GAPX, SZ = D.RZ + D.GAPZ;
    return (daftar || []).map((r, i) => {
      const t = rapikanTata(r.tata);
      const rot = t ? t.rot : 0;
      return {
        id: r.id, manual: !!t, rot,
        x: t ? t.x : (i % D.COLS - (D.COLS - 1) / 2) * SX,
        z: t ? t.z : (Math.floor(i / D.COLS) - (rows - 1) / 2) * SZ,
        sx: rot ? D.RZ : D.RX,
        sz: rot ? D.RX : D.RZ
      };
    });
  }
  /* Dua kotak footprint beririsan? Sengaja tidak memakai _x/_sx: objek rak
     di scene3d dan di denah punya nama field berbeda, dan{-/+} underscore
     itu dulu membuat semua perbandingan NaN sehingga bentrok tidak pernah
     terdeteksi. Sekarang semua lapisan memakai x/z/sx/sz yang sama. */
  function rakTumpang(a, b) {
    if (!a || !b || a.id === b.id) return false;
    const ax = (a.sx || RAK_DIM.RX) / 2, az = (a.sz || RAK_DIM.RZ) / 2;
    const bx = (b.sx || RAK_DIM.RX) / 2, bz = (b.sz || RAK_DIM.RZ) / 2;
    if ([a.x, a.z, b.x, b.z].some(v => typeof v !== 'number' || !isFinite(v))) return false;
    return Math.abs(a.x - b.x) < (ax + bx) - 0.001 && Math.abs(a.z - b.z) < (az + bz) - 0.001;
  }
  /* Rak pertama yang akan ditimpa bila rak_id diletakkan di tataBaru.
     Ini penjaga terakhir: denah boleh salah gambar, tapi data tidak boleh rusak. */
  function rakTataBentrokDengan(rak_id, tataBaru) {
    const lok = lokasiDariRak(rak_id);
    const daftar = (lok ? rakListLokasi(lok) : db.rak).map(r => ({ id: r.id, tata: r.tata }));
    const idx = daftar.findIndex(r => r.id === rak_id);
    if (idx < 0) return null;
    const baru = rapikanTata(tataBaru);
    /* null = kembali ke grid, jadi hitung ulang dengan tata dikosongkan
       (indeks rak tidak berubah, urutan daftar sama). */
    const hit = baru
      ? rakTataHitung(daftar)
      : rakTataHitung(daftar.map((r, i) => (i === idx ? { id: r.id, tata: null } : r)));
    let uji;
    if (baru) {
      uji = { id: rak_id, x: baru.x, z: baru.z,
              sx: baru.rot ? RAK_DIM.RZ : RAK_DIM.RX, sz: baru.rot ? RAK_DIM.RX : RAK_DIM.RZ };
    } else {
      uji = hit[idx];
    }
    for (let i = 0; i < hit.length; i++) {
      if (hit[i].id === rak_id) continue;
      if (rakTumpang(uji, hit[i])) {
        const r = db.rak.find(x => x.id === hit[i].id);
        return { kode: r ? r.kode : '?', label: r ? rakLabel(r) : hit[i].id };
      }
    }
    return null;
  }

  /* Tata rak untuk UI (denah / geser). Semua rak di satu lokasi. */
  function rakTataSemua(lokasi_id) {
    /* WAJIB lewat petaRak(), bukan rakListLokasi(). Urutan rak menentukan
       slot grid (slot ke-i = posisi ke-i). petaRak() mengurutkan berdasarkan
       label; rakListLokasi() tidak. Kalau dua pemanggil memakai urutan
       berbeda, rak otomatis di denah menduduki slot yang BERBEDA dari 3D -
       denah dan 3D terlihat tidak sinkron padahal tidak ada bug sama sekali.
       Dengan lewat petaRak, urutannya dijamin sama oleh konstruksi. */
    const peta = petaRak(lokasi_id);
    return peta.map(p => ({
      id: p.rak.id, kode: p.rak.kode, nama: p.rak.nama, label: p.label,
      zona_id: p.rak.zona_id, level_count: Number(p.rak.level_count) || 1,
      tata: rapikanTata(p.rak.tata)
    }));
  }
  /* Simpan posisi satu rak.`tata` null/{} → kembali ke grid otomatis. */
  function rakTataSimpan(rak_id, tata) {
    const r = db.rak.find(x => x.id === rak_id);
    if (!r) return { ok: false, pesan: 'Rak tidak ditemukan' };
    if (!izin('ubah', lokasiDariRak(r.id))) return { ok: false, pesan: 'Tidak berhak mengubah tata rak cabang ini' };
    const bersih = rapikanTata(tata);
    if (tata && !bersih) return { ok: false, pesan: 'Posisi tidak valid' };
    if (bersih && JSON.stringify(bersih) === JSON.stringify(rapikanTata(r.tata))) return { ok: true, rak: r, berubah: false };
    /* Penjaga terakhir. Dulu pengecekan bentrok hanya ada di denah, jadi
       jalur simpan lain (impor, skrip, panggilan langsung) bisa menumpuk
       dua rak tanpa pernah dicegat. Di data itu berarti 3D menampilkan
       rak bertumpuk dan area itu tidak bisa diketuk. */
    const tabrak = rakTataBentrokDengan(r.id, bersih);
    if (tabrak) return { ok: false, pesan: 'Menimpa rak ' + tabrak.kode + ' (' + tabrak.label + ') \u2014 rak tidak boleh tumpang tindih', bentrok: tabrak };
    r.tata = bersih;
    logAksi('rak.tata', `${r.kode} ${bersih ? JSON.stringify(bersih) : 'grid'}`);
    save();
    return { ok: true, rak: r, berubah: true };
  }
  /* Kembalikan ke grid otomatis — satu rak, atau semua rak di satu lokasi
     (dipakai tombol "Ratakan Lagi" di denah 2D). Backup dulu karena ini
     operation yang menghapus hasil kerja tangan yang bisa lama. */
  function rakTataReset(rak_id, lokasi_id) {
    if (!rak_id && !lokasi_id) return { ok: false, pesan: 'Tidak ada yang diratakan' };
    if (!izin('ubah', lokasi_id || lokasiDariRak(rak_id))) return { ok: false, pesan: 'Tidak berhak meratakan tata rak' };
    const target = rak_id ? db.rak.filter(r => r.id === rak_id)
      : db.rak.filter(r => lokasiDariRak(r.id) === lokasi_id);
    if (!target.length) return { ok: false, pesan: 'Tidak ada rak yang diratakan' };
    /* Hanya rak yang BENAR-BENAR punya tata manual yang dihitung. Kalau
       ikut menghitung semua rak, toast bilang "6 rak kembali ke grid"
       padahal cuma 2 yang pernah digeser — user lalu mengira 4 rak
       posisi manual ikut hilang. */
    const ada = target.filter(r => rapikanTata(r.tata));
    if (!ada.length) return { ok: true, jumlah: 0 };
    /* Kembali ke grid pun bisa menimpa: rak manual mungkin sedang berdiri
       persis di slot grid milik rak ini. Tolak dulu, baru ratakan sisanya. */
    const tabrak = ada.map(r => ({ r, t: rakTataBentrokDengan(r.id, null) })).filter(x => x.t);
    if (tabrak.length) {
      const p = tabrak[0];
      return { ok: false, pesan: 'Rak ' + p.r.kode + ' akan menimpa ' + p.t.kode + ' \u2014 pindahkan dulu rak ' + p.t.kode, bentrok: tabrak.map(x => ({ kode: x.r.kode, tabrak: x.t.kode })) };
    }
    backupSimpan('sebelum meratakan tata rak');
    ada.forEach(r => { r.tata = null; });
    logAksi('rak.tata.reset', `${ada.length} rak`);
    save();
    return { ok: true, jumlah: ada.length };
  }
  /* Berapa rak yang sudah punya posisi manual (info di denah) */
  function rakTataManual(lokasi_id) {
    const daftar = lokasi_id ? rakListLokasi(lokasi_id) : db.rak;
    return daftar.filter(r => rapikanTata(r.tata)).length;
  }

  /* ---------- PRODUK ---------- */
  /* SKU itu identitas produk — TIDAK BOLEH ada dua produk dengan SKU sama.
     Guard-nya taruh DI SINI, bukan di tiap pemanggil: beberapa pemanggil
     lupa mengecek (mis. Tambah Produk manual), dan tiap kelalaian = satu
     baris dobel yangikin muncul di daftar produk.
     Kalau SKU sudah ada, kembalikan produk yang sudah ada — bukan bikin baru. */
  function produkTambah(sku, nama, varian, kategori, satuan) {
    if (!izin('produk.tambah')) return { ok: false, pesan: 'Tidak berhak menambah produk' };
    const s = String(sku || '').trim();
    const ada = produkBySku(s);
    if (ada) return ada;
    const r = { id: uid(), sku: s, nama, varian: varian || '', kategori: kategori || 'SPAREPART', satuan: satuan || 'Pcs', barcodes: [] };
    db.produk.push(r); save(); return r;
  }

  /* ---------- BARCODE PRODUK ----------
     Satu produk boleh punya BANYAK barcode — dari supplier berbeda
     tapi masuk ke SKU internal yang sama.
     Bentuk: { kode, sumber, ket }
       sumber: 'internal' | 'supplier' | 'kemasan' | 'lain'
     Produk lama yang masih punya field .barcode (string) otomatis
     dimigrasi saat dibaca. */
  const SUMBER_BARCODE = ['internal', 'supplier', 'kemasan', 'lain'];

  function barcodeList(produk) {
    if (!produk) return [];
    if (Array.isArray(produk.barcodes)) return produk.barcodes;
    // migrasi dari field lama
    const lama = String(produk.barcode || '').trim();
    produk.barcodes = lama ? [{ kode: lama, sumber: 'lain', ket: 'dari data lama' }] : [];
    return produk.barcodes;
  }

  function barcodeTambah(produk_id, kode, sumber, ket) {
    const p = db.produk.find(x => x.id === produk_id);
    if (!p) return { ok: false, pesan: 'Produk tidak ditemukan' };
    const k = String(kode || '').trim();
    if (!k) return { ok: false, pesan: 'Barcode kosong' };
    const list = barcodeList(p);
    if (list.some(b => b.kode === k)) return { ok: false, pesan: 'Barcode sudah ada di produk ini' };
    const lain = db.produk.find(x => x.id !== produk_id && barcodeList(x).some(b => b.kode === k));
    if (lain) return { ok: false, pesan: 'Barcode sudah dipakai ' + lain.sku };
    list.push({ kode: k, sumber: SUMBER_BARCODE.includes(sumber) ? sumber : 'lain', ket: String(ket || '').trim() });
    save();
    return { ok: true, kode: k };
  }

  function barcodeHapus(produk_id, kode) {
    const p = db.produk.find(x => x.id === produk_id);
    if (!p) return;
    p.barcodes = barcodeList(p).filter(b => b.kode !== kode);
    save();
  }

  function barcodeUbah(produk_id, kode, sumber, ket) {
    const p = db.produk.find(x => x.id === produk_id);
    if (!p) return;
    const b = barcodeList(p).find(x => x.kode === String(kode).trim());
    if (!b) return;
    b.sumber = SUMBER_BARCODE.includes(sumber) ? sumber : 'lain';
    b.ket = String(ket || '').trim();
    save();
  }

  /* semua barcode di sistem + pemiliknya — untuk audit bentrok */
  function barcodeSemua() {
    const out = [];
    db.produk.forEach(p => {
      barcodeList(p).forEach(b => {
        out.push({
          kode: b.kode, sumber: b.sumber, ket: b.ket || '',
          produk_id: p.id, sku: p.sku, nama: p.nama, varian: p.varian || ''
        });
      });
    });
    return out;
  }

  /* cari produk dari hasil scan — cek semua barcode, lalu SKU */
  function produkByBarcode(code) {
    const c = String(code).trim();
    if (!c) return null;
    const atas = db.produk.find(p => barcodeList(p).some(b => b.kode === c));
    if (atas) return atas;
    return db.produk.find(p => p.sku === c) || null;
  }

  function produkList() { return db.produk; }
  function produkCari(kata) {
    const k = String(kata).toLowerCase().trim();
    if (!k) return [];
    return db.produk.filter(p =>
      p.sku.toLowerCase().includes(k) ||
      p.nama.toLowerCase().includes(k) ||
      (p.varian || '').toLowerCase().includes(k) ||
      barcodeList(p).some(b => b.kode.toLowerCase().includes(k))
    );
  }
  function produkBySku(sku) {
    return db.produk.find(p => p.sku.toLowerCase() === String(sku).toLowerCase().trim());
  }
  /* impor massal */
  function produkImpor(rows) {
    backupSimpan('sebelum impor ' + rows.length + ' produk');
    let baru = 0, update = 0, barcodeMasuk = 0, barcodeGagal = 0;
    rows.forEach(r => {
      let p = produkBySku(r.sku);
      if (p) {
        p.nama = r.nama || p.nama;
        p.varian = r.varian || p.varian;
        p.kategori = r.kategori || p.kategori;
        update++;
      } else {
        p = produkTambah(r.sku, r.nama, r.varian, r.kategori, r.satuan);
        baru++;
      }
      // r.barcodes = array kode (bisa banyak)
      const daftar = Array.isArray(r.barcodes) ? r.barcodes
                   : (r.barcode ? [r.barcode] : []);
      daftar.forEach(b => {
        const kode = String(b.kode || b).trim();
        const sumber = b.sumber || 'supplier';
        const ket = b.ket || '';
        const cek = barcodeTambah(p.id, kode, sumber, ket);
        if (cek.ok) barcodeMasuk++; else barcodeGagal++;
      });
    });
    logAksi('produk.impor', `${baru} baru, ${update} update, ${barcodeMasuk} barcode`);
    save();
    return { baru, update, barcodeMasuk, barcodeGagal };
  }
  function produkHapus(id) {
    if (!izin('produk.hapus')) return { ok: false, pesan: 'Tidak berhak menghapus produk' };
    db.produk = db.produk.filter(p => p.id !== id);
    db.posisi = db.posisi.filter(p => p.produk_id !== id);
    logAksi('produk.hapus', id); save();
    return { ok: true };
  }
  /* Hapus SELURUH master produk (mis. hasil impor salah file).
     Posisi rak ikut dibersihkan; riwayat (mutasi/opname) dibiarkan
     sebagai arsip — tampilan sudah tahan produk hilang. */
  function produkHapusSemua() {
    if (!izin('produk.hapus')) return { ok: false, pesan: 'Tidak berhak menghapus produk' };
    const nProduk = db.produk.length;
    if (!nProduk) return { ok: false, pesan: 'Tidak ada produk', dihapus: 0, posisi: 0 };
    backupSimpan('sebelum hapus semua produk (' + nProduk + ')');
    const ids = new Set(db.produk.map(p => p.id));
    const nPosisi = db.posisi.filter(p => ids.has(p.produk_id)).length;
    db.produk = [];
    db.posisi = db.posisi.filter(p => !ids.has(p.produk_id));
    logAksi('produk.hapusSemua', nProduk + ' produk, ' + nPosisi + ' posisi'); save();
    return { ok: true, dihapus: nProduk, posisi: nPosisi };
  }

  /* ---------- POSISI (produk di rak) ---------- */
  function posisiDiRak(rak_id) {
    return db.posisi.filter(p => p.rak_id === rak_id);
  }
  function posisiProduk(produk_id) {
    return db.posisi.filter(p => p.produk_id === produk_id);
  }
  function posisiTambah(produk_id, rak_id, level, qty, slot) {
    const sl = slot || '';
    const ada = db.posisi.find(p =>
      p.produk_id === produk_id && p.rak_id === rak_id &&
      Number(p.level) === Number(level) && (p.slot || '') === sl);
    if (ada) { ada.qty = Number(ada.qty) + Number(qty); }
    else db.posisi.push({ id: uid(), produk_id, rak_id, level: level || 1, slot: sl, qty: Number(qty) });
    logAksi('posisi.tambah', `${produk_id} → ${rak_id} (${qty})`); save();
  }
  function posisiSet(produk_id, rak_id, level, qty, slot) {
    const sl = slot || '';
    const ada = db.posisi.find(p =>
      p.produk_id === produk_id && p.rak_id === rak_id &&
      Number(p.level) === Number(level) && (p.slot || '') === sl);
    if (ada) { ada.qty = Number(qty); if (ada.qty <= 0) db.posisi = db.posisi.filter(p => p.id !== ada.id); }
    else if (Number(qty) > 0) db.posisi.push({ id: uid(), produk_id, rak_id, level: level || 1, slot: sl, qty: Number(qty) });
    save();
  }
  /* ============================================================
     INTI STOK — penambahan & pengurangan lintas level/kotak
     Semua operasi stok WAJIB lewat sini agar konsisten.
     ============================================================ */

  /* Tambah stok ke rak + level + kotak tertentu */
  function tambahStok(produk_id, rak_id, level, qty, slot) {
    const q = Number(qty);
    if (!q || q <= 0) return false;  // tidak simpan qty 0
    const lv = Number(level) || 1;
    const sl = slot || '';
    const ada = db.posisi.find(p =>
      p.produk_id === produk_id && p.rak_id === rak_id &&
      Number(p.level) === lv && (p.slot || '') === sl);
    if (ada) ada.qty = Number(ada.qty) + q;
    else db.posisi.push({ id: uid(), produk_id, rak_id, level: lv, slot: sl, qty: q });
    return true;
  }

  /* Kurangi stok dari sebuah rak — menelusuri SEMUA level & kotak.
     Urutan: level terkecil dulu, lalu kotak.
     Mengembalikan { ok, pesan, rincian[] } */
  function kurangStok(produk_id, rak_id, qty, levelPilihan, slotPilihan) {
    const q = Number(qty);
    if (!q || q <= 0) return { ok: false, pesan: 'Jumlah tidak valid' };

    // kumpulkan posisi produk di rak ini
    let daftar = db.posisi.filter(p =>
      p.produk_id === produk_id && p.rak_id === rak_id && Number(p.qty) > 0);

    // kalau level & kotak ditentukan, batasi ke situ saja
    if (levelPilihan !== undefined && levelPilihan !== null && levelPilihan !== '') {
      daftar = daftar.filter(p => Number(p.level) === Number(levelPilihan));
      if (slotPilihan !== undefined && slotPilihan !== null) {
        daftar = daftar.filter(p => (p.slot || '') === (slotPilihan || ''));
      }
    }
    if (!daftar.length) return { ok: false, pesan: 'Stok tidak ada di rak ini' };

    const totalAda = daftar.reduce((s, p) => s + Number(p.qty), 0);
    if (q > totalAda) return { ok: false, pesan: `Stok di rak ini hanya ${totalAda} pcs` };

    // urutkan: level kecil dulu, lalu kotak
    daftar.sort((a, b) => Number(a.level) - Number(b.level) || String(a.slot || '').localeCompare(String(b.slot || '')));

    let sisa = q;
    const rincian = [];
    for (const p of daftar) {
      if (sisa <= 0) break;
      const ambil = Math.min(Number(p.qty), sisa);
      p.qty = Number(p.qty) - ambil;
      sisa -= ambil;
      rincian.push({ posisi_id: p.id, level: p.level, slot: p.slot || '', diambil: ambil });
    }
    // hapus posisi yang habis
    db.posisi = db.posisi.filter(p => Number(p.qty) > 0);
    return { ok: true, rincian };
  }

  /* Simpan mutasi + catat riwayat (dipakai mutasiTambah & mutasiTambahMasuk) */
  function catatMutasi(produk_id, rak_id, tipe, qty, ref, alasan, level, slot, tag) {
    const m = {
      id: uid(), produk_id, rak_id, tipe, qty: Number(qty),
      ref: ref || '', alasan: alasan || '',
      level: level !== undefined ? level : null,
      slot: slot || '',
      dari_label: tag || rakLengkap(rak_id).label,
      oleh: (userAktif() || {}).nama || db.meta.user || 'admin',
      waktu: now()
    };
    db.mutasi.unshift(m);
    return m;
  }

  /* ---------- PINDAH LEVEL (dalam rak yang sama) ----------
     Sama seperti pindah rak: ATOMIK, tanpa transit.
     Contoh: Battery 13 dari B1-L1 ke B1-L3
     ------------------------------------------------------ */
  function pindahLevel(produk_id, rak_id, level_asal, level_tujuan, qty, catatan, slot_asal, slot_tujuan) {
    const q = Number(qty);
    const la = Number(level_asal), lt = Number(level_tujuan);
    const sa = slot_asal || '', st = slot_tujuan || '';
    if (!produk_id || !rak_id) return { ok: false, pesan: 'Data tidak lengkap' };
    if (la === lt && sa === st) return { ok: false, pesan: 'Level & kotak asal sama dengan tujuan' };
    if (!q || q <= 0) return { ok: false, pesan: 'Jumlah tidak valid' };

    /* Level asal & tujuan WAJIB dalam jangkauan rak. Tanpa ini barang bisa
       ditulis di level yang tidak ada (mis. L9 di rak 5 level) → ada di data
       tapi tidak pernah tampil di 3D/panel. pindahRak() sudah menjaga level
       tujuan; pindahLevel harus sama. Dicek SEBELUM kurangStok() supaya tidak
       Half-Turun kalau ternyata ditolak. */
    const rk = db.rak.find(x => x.id === rak_id);
    if (!rk) return { ok: false, pesan: 'Rak tidak ditemukan' };
    const maksLv = Number(rk.level_count) || 1;
    if (!Number.isInteger(la) || la < 1 || la > maksLv)
      return { ok: false, pesan: `Rak ini hanya punya level 1-${maksLv}` };
    if (!Number.isInteger(lt) || lt < 1 || lt > maksLv)
      return { ok: false, pesan: `Level tujuan harus di antara 1-${maksLv}` };

    // cek hak akses
    if (!izin('ubah', lokasiDariRak(rak_id)))
      return { ok: false, pesan: 'Tidak berhak memindah barang di lokasi ini' };

    // kurangi dari level asal (level & kotak sudah pasti)
    const kurang = kurangStok(produk_id, rak_id, q, la, sa);
    if (!kurang.ok) return { ok: false, pesan: kurang.pesan };

    // tambah ke level tujuan
    tambahStok(produk_id, rak_id, lt, q, st);

    // 3) catat riwayat
    const lab = rakLengkap(rak_id).label;
    const tagAsal = `${lab}-L${la}${sa ? '/K' + sa : ''}`;
    const tagTujuan = `${lab}-L${lt}${st ? '/K' + st : ''}`;
    db.mutasi.unshift({
      id: uid(), produk_id, rak_id, rak_tujuan: rak_id,
      tipe: 'Pindah Level', qty: q, ref: '', alasan: catatan || '',
      dari_label: tagAsal, ke_label: tagTujuan,
      oleh: db.meta.user || 'admin', waktu: now()
    });
    logAksi('pindah.level', `${tagAsal} → ${tagTujuan} (${q} pcs)`);
    save();
    return { ok: true, dari: tagAsal, ke: tagTujuan, qty: q };
  }

  /* isi satu rak, dikelompokkan per level → lalu per kotak/slot */
  function isiRakPerLevel(rak_id) {
    const rak = db.rak.find(r => r.id === rak_id);
    if (!rak) return [];
    const n = Number(rak.level_count) || 1;
    const hasil = [];
    for (let lv = 1; lv <= n; lv++) {
      const semua = db.posisi
        .filter(p => p.rak_id === rak_id && Number(p.level) === lv && Number(p.qty) > 0)
        .map(p => {
          const prod = db.produk.find(x => x.id === p.produk_id);
          return { posisi_id: p.id, produk_id: p.produk_id, produk: prod, qty: Number(p.qty), slot: p.slot || '' };
        })
        .filter(x => x.produk);

      // kelompokkan per slot
      const slotMap = {};
      semua.forEach(x => {
        const k = x.slot || '';
        if (!slotMap[k]) slotMap[k] = [];
        slotMap[k].push(x);
      });
      const kotak = Object.keys(slotMap).sort().map(k => ({
        slot: k, isi: slotMap[k], total: slotMap[k].reduce((s, x) => s + x.qty, 0)
      }));

      hasil.push({
        level: lv,
        isi: semua,
        kotak,
        total: semua.reduce((s, x) => s + x.qty, 0),
        pakaiKotak: Object.keys(slotMap).some(k => k !== '')
      });
    }
    return hasil;
  }

  function riwayatPindahLevel(limit) {
    const r = db.mutasi.filter(m => m.tipe === 'Pindah Level');
    return limit ? r.slice(0, limit) : r;
  }

  function posisiHapus(id) { db.posisi = db.posisi.filter(p => p.id !== id); save(); }

  /* total stok satu produk = jumlah semua rak */
  function stokProduk(produk_id) {
    return db.posisi.filter(p => p.produk_id === produk_id)
      .reduce((s, p) => s + Number(p.qty), 0);
  }
  /* Cari: di rak mana barang ini? */
  function cariPosisi(kata) {
    const prods = produkCari(kata);
    return prods.map(p => ({
      produk: p,
      total: stokProduk(p.id),
      rak: posisiProduk(p.id).map(po => ({
        ...po,
        info: rakLengkap(po.rak_id)
      }))
    }));
  }

  /* ---------- MUTASI (barang masuk/keluar) ---------- */
  const TIPE = { MASUK: 'Masuk', KELUAR: 'Keluar', PINDAH: 'Pindah Rak', RUSAK: 'Rusak', SERVIS: 'Servis', RETUR: 'Retur' };

  function mutasiTambah(produk_id, rak_id, tipe, qty, ref, alasan, level) {
    if (!izin('mutasi.tambah', lokasiDariRak(rak_id))) return { ok: false, pesan: 'Tidak berhak mencatat mutasi stok' };
    const q = Number(qty);

    if (tipe === TIPE.MASUK) {
      tambahStok(produk_id, rak_id, level || 1, q);
    } else if (tipe === TIPE.KELUAR || tipe === TIPE.RUSAK || tipe === TIPE.SERVIS) {
      /* PERBAIKAN: telusuri semua level, bukan hanya level 1.
         Kalau level tidak ditentukan, ambil dari yang terendah — tapi level
         yang BENAR-BENAR terpakai ikut dicatat, supaya riwayat & undo tidak
         membuat barang kembali ke level yang salah. */
      const r = kurangStok(produk_id, rak_id, q, level);
      if (!r.ok) return { ok: false, pesan: r.pesan };
      if (level === undefined || level === null || level === '') {
        level = (r.rincian[0] || {}).level;
      }
    } else if (tipe === TIPE.PINDAH) {
      return { ok: false, pesan: 'Pindah rak harus lewat menu Pindah Rak' };
    }

    const m = catatMutasi(produk_id, rak_id, tipe, q, ref, alasan, level);
    logAksi('mutasi', `${tipe} ${q} pcs`); save();
    return { ok: true, mutasi: m };
  }
  function mutasiList(limit) {
    return limit ? db.mutasi.slice(0, limit) : db.mutasi;
  }

  /* ============================================================
     RIAWAT STOK — timeline gabungan gerak stok
     Sumber: mutasi (masuk/keluar/pindah/...) + stok_sistem_meta (impor)
     + opname_item (hitung fisik). Setiap baris = satu gerak.
     ============================================================ */
  function riwayatStok(opsi) {
    const lokId = (opsi && opsi.lokasi_id) || getLokasiAktif();
    const items = [];

    /* 1. Mutasi — gerak stok per rak */
    db.mutasi.forEach(m => {
      const p = db.produk.find(x => x.id === m.produk_id);
      const r = m.rak_id ? rakLengkap(m.rak_id) : null;
      /* qty signed: masuk positif, keluar/pindah negatif */
      let qty = Math.abs(Number(m.qty || 0));
      if (m.tipe === 'Keluar' || m.tipe === 'Rusak' || m.tipe === 'Servis' || m.tipe === 'Retur') qty = -qty;
      items.push({
        waktu: m.waktu,
        produk_id: m.produk_id,
        sku: p ? p.sku : '-',
        nama: p ? p.nama : '-',
        varian: p && p.varian ? p.varian : '',
        kategori: p && p.kategori ? p.kategori : '',
        rak_id: m.rak_id || '',
        rak_kode: r && r.rak ? r.rak.kode : '-',
        rak_label: r ? r.label : '-',
        zona_kode: r && r.zona ? r.zona.kode : '-',
        level: m.level || 0,
        slot: m.slot || '',
        tipe: m.tipe || 'Masuk',
        qty: qty,
        ref: m.ref || '',
        alasan: m.alasan || '',
        oleh: m.oleh || db.meta.user || 'admin',
        sumber: 'mutasi'
      });
    });

    /* 2. Impor stok sistem — baris ringkasan per batch */
    db.stok_sistem_meta.forEach(meta => {
      if (lokId && meta.lokasi_id !== lokId) return;
      items.push({
        waktu: meta.waktu,
        produk_id: '',
        sku: '(impor)',
        nama: 'Impor Stok Sistem',
        varian: '',
        kategori: '',
        rak_id: '',
        rak_kode: '-',
        rak_label: 'Sistem',
        zona_kode: '-',
        level: 0,
        slot: '',
        tipe: 'Impor Sistem',
        qty: meta.totalUnit || 0,
        ref: meta.batch || '',
        alasan: 'Impor stok awal (' + (meta.sumber || '-') + ')',
        oleh: meta.oleh || db.meta.user || 'admin',
        sumber: 'impor'
      });
    });

    /* 3. Opname — hasil hitung fisik per item */
    db.opname.forEach(opn => {
      if (lokId && opn.lokasi_id !== lokId) return;
      db.opname_item.filter(x => x.opname_id === opn.id).forEach(x => {
        const p = db.produk.find(y => y.id === x.produk_id);
        const r = x.rak_id ? rakLengkap(x.rak_id) : null;
        items.push({
          waktu: opn.selesai || opn.mulai,
          produk_id: x.produk_id,
          sku: p ? p.sku : '-',
          nama: p ? p.nama : '-',
          varian: p && p.varian ? p.varian : '',
          kategori: p && p.kategori ? p.kategori : '',
          rak_id: x.rak_id || '',
          rak_kode: r && r.rak ? r.rak.kode : '-',
          rak_label: r ? r.label : '-',
          zona_kode: r && r.zona ? r.zona.kode : '-',
          level: x.level || 0,
          slot: x.slot || '',
          tipe: 'Opname',
          qty: Number(x.qty_fisik || 0),
          ref: opn.kode || '',
          alasan: 'Hitung fisik: ' + Number(x.qty_fisik || 0) + ' pcs',
          oleh: opn.oleh || db.meta.user || 'admin',
          sumber: 'opname'
        });
      });
    });

    /* Urut waktu terlama dulu untuk hitung running balance */
    items.sort((a, b) => new Date(a.waktu) - new Date(b.waktu));

    /* Running balance per produk+rak (hanya mutasi yang punya produk_id) */
    const bal = {};
    items.forEach(it => {
      if (!it.produk_id || !it.rak_id) { it.stok_setelah = '-'; return; }
      const key = it.produk_id + '|' + it.rak_id + '|' + (it.level || 0) + '|' + (it.slot || '');
      bal[key] = (bal[key] || 0) + it.qty;
      it.stok_setelah = bal[key];
    });

    /* Kembalikan urut terbaru dulu */
    items.sort((a, b) => new Date(b.waktu) - new Date(a.waktu));

    /* Filter */
    if (opsi) {
      if (opsi.tanggal_dari) items = items.filter(i => i.waktu >= opsi.tanggal_dari);
      if (opsi.tanggal_sampai) items = items.filter(i => i.waktu <= opsi.tanggal_sampai);
      if (opsi.produk_id) items = items.filter(i => i.produk_id === opsi.produk_id);
      if (opsi.rak_id) items = items.filter(i => i.rak_id === opsi.rak_id);
      if (opsi.tipe) items = items.filter(i => i.tipe === opsi.tipe);
    }

    return items;
  }

  /* barang masuk dengan pilihan level + kotak */
  function mutasiTambahMasuk(produk_id, rak_id, level, qty, ref, slot) {
    if (!izin('mutasi.tambah', lokasiDariRak(rak_id))) return { ok: false, pesan: 'Tidak berhak mencatat barang masuk' };
    const q = Number(qty), lv = Number(level) || 1, sl = slot || '';
    tambahStok(produk_id, rak_id, lv, q, sl);
    const lab = rakLengkap(rak_id).label;
    const tag = `${lab}-L${lv}${sl ? '/K' + sl : ''}`;
    const m = {
      id: uid(), produk_id, rak_id, level: lv, slot: sl, tipe: TIPE.MASUK,
      qty: q, ref: ref || '', alasan: '', dari_label: tag,
      oleh: db.meta.user || 'admin', waktu: now()
    };
    db.mutasi.unshift(m);
    logAksi('masuk', `${tag} +${q}`); save();
    return m;
  }

  /* ---------- PINDAH RAK (dalam lokasi yang sama) ----------
     Operasi ATOMIK: kurangi rak asal + tambah rak tujuan sekaligus.
     Tidak ada status transit, tidak mungkin ada selisih —
     karena orang yang sama memindahkan.
     -------------------------------------------------------- */
  /* Level asal & level tujuan opsional.
       level        → barang diambil dari level ini saja (kosong = terendah)
       levelTujuan  → ditaruh di level ini di rak tujuan
                      (kosong = sama dengan level asal, perilaku lama) */
  function pindahRak(produk_id, rak_asal, rak_tujuan, qty, catatan, level, levelTujuan) {
    const q = Number(qty);
    if (!produk_id || !rak_asal || !rak_tujuan) return { ok: false, pesan: 'Data tidak lengkap' };
    if (rak_asal === rak_tujuan) return { ok: false, pesan: 'Rak asal dan tujuan sama' };
    if (!q || q <= 0) return { ok: false, pesan: 'Jumlah tidak valid' };

    // cek hak akses
    const lokAsal = lokasiDariRak(rak_asal);
    const lokTujuan = lokasiDariRak(rak_tujuan);
    if (!izin('mutasi.tambah', lokAsal) || !izin('mutasi.tambah', lokTujuan))
      return { ok: false, pesan: 'Tidak berhak memindah barang di lokasi ini' };

    /* Validasi level tujuan DI AWAL, sebelum stok digurangi. Kalau dicek
       setelah kurangStok(), rak asal sudah terlanjur berkurang lalu harus
       "dikembalikan" — rawan Half-Turun kalau salah. */
    const adaTujuan = (levelTujuan !== undefined && levelTujuan !== null && levelTujuan !== '');
    if (adaTujuan) {
      const rk = db.rak.find(r => r.id === rak_tujuan);
      const maks = rk ? (Number(rk.level_count) || 1) : 1;
      const nT = Number(levelTujuan);
      if (!(nT >= 1) || nT > maks) return { ok: false, pesan: `Rak tujuan hanya punya level 1-${maks}` };
    }

    /* kurangi dari rak asal. Level opsional — kalau diisi, hanya barang di
       level itu yang dipindah (menu 3D selalu mengirimnya). Kalau kosong,
       perilaku lama: ambil dari level terendah. */
    const kurang = kurangStok(produk_id, rak_asal, q,
      (level === undefined || level === null || level === '') ? undefined : Number(level));
    if (!kurang.ok) return { ok: false, pesan: kurang.pesan };

    // tambah ke rak tujuan. Level tujuan: kalau tidak diberi, ikut level asal
    // (perilaku lama: "level asal dipertahankan").
    kurang.rincian.forEach(r => {
      tambahStok(produk_id, rak_tujuan, adaTujuan ? Number(levelTujuan) : r.level, r.diambil, r.slot);
    });

    // 3) catat riwayat
    const labAsal = rakLengkap(rak_asal).label;
    const labTujuan = rakLengkap(rak_tujuan).label;
    db.mutasi.unshift({
      id: uid(), produk_id, rak_id: rak_asal, rak_tujuan,
      tipe: 'Pindah Rak', qty: q, ref: '', alasan: catatan || '',
      dari_label: labAsal, ke_label: labTujuan,
      oleh: db.meta.user || 'admin', waktu: now()
    });
    logAksi('pindah.rak', `${labAsal} → ${labTujuan} (${q} pcs)`);
    save();
    return { ok: true, dari: labAsal, ke: labTujuan, qty: q };
  }

  /* pindah banyak barang sekaligus dari satu rak */
  function pindahRakMassal(daftar, rak_tujuan, catatan) {
    // daftar: [{produk_id, rak_asal, qty}]
    const hasil = { sukses: 0, gagal: 0, pesan: [] };
    daftar.forEach(d => {
      const r = pindahRak(d.produk_id, d.rak_asal, rak_tujuan, d.qty, catatan);
      if (r.ok) hasil.sukses++;
      else { hasil.gagal++; hasil.pesan.push(r.pesan); }
    });
    return hasil;
  }

  /* riwayat pindah rak saja */
  function riwayatPindah(limit) {
    const r = db.mutasi.filter(m => m.tipe === 'Pindah Rak');
    return limit ? r.slice(0, limit) : r;
  }
  /* cakupan: 'Semua' | 'Zona A' | 'Rak KWSN-B-B1'
     Disimpan juga zona_id / rak_id supaya progres per zona bisa dihitung
     tanpa parsesi teks cakupan. */
  function opnameMulai(lokasi_id, cakupan, keterangan, cakupanId, cakupanLevel) {
    if (!izin('opname.tambah', lokasi_id)) return { ok: false, pesan: 'Tidak berhak memulai opname di lokasi ini' };
    const n = db.opname.filter(o => o.lokasi_id === lokasi_id).length + 1;
    const o = {
      id: uid(), kode: `OPN-${new Date().getFullYear()}-${String(n).padStart(3, '0')}`,
      lokasi_id, cakupan: cakupan || 'Semua', cakupan_id: cakupanId || '',
      cakupan_level: Number(cakupanLevel) || 0, // 0 = semua level
      keterangan: keterangan || '',
      status: 'Berjalan', mulai: now(), selesai: null, oleh: db.meta.user || 'admin'
    };
    db.opname.unshift(o); logAksi('opname.mulai', o.kode); save(); return o;
  }
  /* WAJIB per lokasi. Dulu mengembalikan SEMUA sesi tanpa filter, sehingga
     sesi lokasi A ikut tampil di lokasi B — dan karena nama kedua lokasi
     sama-sama "KWSN · Mega Mas", user melihat satu sesi seolah ada di dua
     lokasi sekaligus.Bkode sesi juga diulang per lokasi (OPN-2026-001 ada di
     keduanya), jadi tampilan tanpa nama lokasi yang tegas menyesatkan.
     lokasi_id kosong = data lama sebelum lokasi wajib; tetap ditampilkan
     supaya tidak hilang, tapi ditandai supaya user tahu asal-usulnya. */
  function opnameList(lokasi_id) {
    if (!lokasi_id) return db.opname;
    return db.opname.filter(o => (o.lokasi_id || '') === lokasi_id);
  }
  /* Lokasi yang benar-benar punya sesi — dipakai untuk badge jumlah. */
  function opnameJumlahLokasi(lokasi_id) {
    return db.opname.filter(o => (o.lokasi_id || '') === lokasi_id).length;
  }
  /* level & slot WAJIB ikut menentukan identitas item opname.
     Satu produk bisa ada di beberapa level; kalau identitasnya cuma
     (opname, produk, rak) maka setiap level saling menimpa dan angka
     "sistem" yang ditampilkan jadi ambigu. Data lama tanpa field level
     tetap bisa dibaca (level kosong dianggap level 0). */
  function opnameItemTambah(opname_id, produk_id, rak_id, qty_sistem, qty_fisik, alasan, level, slot) {
    const g = opnameCekLokasi(opname_id, rak_id);
    if (!g.ok) return { ok: false, pesan: g.pesan, item: null };
    const ck = opnameCakupanCek(opname_id, rak_id, level);
    if (!ck.ok) return { ok: false, pesan: ck.pesan, item: null };
    if (ck.paksaLevel) level = ck.paksaLevel;
    const lv = Number(level) || 0, sl = slot || '';
    const it = {
      id: uid(), opname_id, produk_id, rak_id, level: lv, slot: sl,
      qty_sistem: Number(qty_sistem), qty_fisik: Number(qty_fisik),
      selisih: Number(qty_fisik) - Number(qty_sistem),
      alasan: alasan || '', waktu: now(), oleh: db.meta.user || 'admin'
    };
    db.opname_item.push(it); save(); return it;
  }

  /* Set/update hitungan satu barang dalam SATU operasi + satu simpan.
     Dipakai mode scan bertambah — supaya cepat kalau di-scan puluhan kali.
     Mengembalikan { item, baru } */
  function opnameItemSet(opname_id, produk_id, rak_id, qty_sistem, qty_fisik, alasan, level, slot) {
    const g = opnameCekLokasi(opname_id, rak_id);
    if (!g.ok) return { ok: false, pesan: g.pesan, item: null };
    const ck = opnameCakupanCek(opname_id, rak_id, level);
    if (!ck.ok) return { ok: false, pesan: ck.pesan, item: null };
    if (ck.paksaLevel) level = ck.paksaLevel;
    const lv = Number(level) || 0, sl = slot || '';
    let it = opnameItemCari(opname_id, produk_id, rak_id, lv, sl);
    const baru = !it;
    if (!it) {
      it = { id: uid(), opname_id, produk_id, rak_id, level: lv, slot: sl, qty_sistem: 0, qty_fisik: 0, selisih: 0, alasan: '', waktu: now(), oleh: db.meta.user || 'admin' };
      db.opname_item.push(it);
    }
    it.qty_sistem = Number(qty_sistem);
    it.qty_fisik = Number(qty_fisik);
    it.selisih = it.qty_fisik - it.qty_sistem;
    if (alasan !== undefined) it.alasan = alasan || '';
    it.waktu = now();
    it.oleh = db.meta.user || 'admin';
    save();
    return { item: it, baru };
  }

  /* tambah +1 dalam satu operasi (khusus mode scan) */
  function opnameItemTambahSatu(opname_id, produk_id, rak_id, qty_sistem, alasan, level, slot) {
    const g = opnameCekLokasi(opname_id, rak_id);
    if (!g.ok) return { ok: false, pesan: g.pesan, item: null, baru: false };
    const ck = opnameCakupanCek(opname_id, rak_id, level);
    if (!ck.ok) return { ok: false, pesan: ck.pesan, item: null, baru: false };
    if (ck.paksaLevel) level = ck.paksaLevel;
    const lv = Number(level) || 0, sl = slot || '';
    let it = opnameItemCari(opname_id, produk_id, rak_id, lv, sl);
    const baru = !it;
    if (!it) {
      it = { id: uid(), opname_id, produk_id, rak_id, level: lv, slot: sl, qty_sistem: Number(qty_sistem), qty_fisik: 0, selisih: 0, alasan: '', waktu: now(), oleh: db.meta.user || 'admin' };
      db.opname_item.push(it);
    }
    it.qty_fisik = Number(it.qty_fisik) + 1;
    it.qty_sistem = Number(qty_sistem);
    it.selisih = it.qty_fisik - it.qty_sistem;
    if (alasan !== undefined) it.alasan = alasan || '';
    it.waktu = now();
    it.oleh = db.meta.user || 'admin';
    save();
    return { item: it, baru };
  }
  /* cari satu item opname dengan identitas lengkap (level + kotak) */
  function opnameItemCari(opname_id, produk_id, rak_id, level, slot) {
    const lv = Number(level) || 0, sl = slot || '';
    return db.opname_item.find(x =>
      x.opname_id === opname_id && x.produk_id === produk_id && x.rak_id === rak_id &&
      (Number(x.level) || 0) === lv && (x.slot || '') === sl);
  }

  /* ---------- PROGRES OPNAME PER ZONA ----------
     Untuk menampilkan gauge di 3D: berapa item sudah dihitung, berapa yang
     cocok, berapa yang selisih — dikelompokkan per zona. Sumbernya tetap
     satu: opname_item + posisi, jadi tidak mungkin melenceng dari menu. */
  function opnameProgres(opname_id, lokasi_id) {
    const items = opnameItem(opname_id);
    const per = {};                      /* {zona_id: {total, sudah, cocok, selisih}} */
    /* Lokasi WAJIB dari sesi. Dulu jatuh ke lokasi_aktif kalau argumen
       kosong, jadi progres sesi lokasi A bisa dihitung memakai rak lokasi B. */
    const lokId = lokasi_id || (db.opname.find(x => x.id === opname_id) || {}).lokasi_id || db.meta.lokasi_aktif;
    const sesi = db.opname.find(x => x.id === opname_id) || {};
    let peta = petaRak(lokId);
    /* Cakupan sesi ikut menyempitkan progres: sesi rak/zona/level hanya
       menghitung yang dalam cakupannya (gauge 3D ikut benar). */
    if (sesi.cakupan_id) {
      const isRak = (db.rak || []).some(r => r.id === sesi.cakupan_id);
      peta = isRak ? peta.filter(pr => pr.rak.id === sesi.cakupan_id)
                   : peta.filter(pr => pr.rak.zona_id === sesi.cakupan_id);
    }
    const lvSesi = Number(sesi.cakupan_level) || 0;
    (peta || []).forEach(pr => {
      const zonaId = pr.rak.zona_id;
      const g = per[zonaId] || (per[zonaId] = { zona_id: zonaId, label: pr.label, total: 0, sudah: 0, cocok: 0, selisih: 0 });
      const pos = db.posisi.filter(p => p.rak_id === pr.rak.id && Number(p.qty) > 0 &&
        (!lvSesi || (Number(p.level) || 0) === lvSesi));
      pos.forEach(p => {
        /* satu item per (produk, level, kotak) */
        const rec = items.find(it => it.rak_id === pr.rak.id && it.produk_id === p.produk_id &&
          (Number(it.level) || 0) === (Number(p.level) || 0) && (it.slot || '') === (p.slot || ''));
        g.total++;
        if (!rec) return;
        g.sudah++;
        if (Number(rec.qty_fisik) === Number(rec.qty_sistem)) g.cocok++; else g.selisih++;
      });
    });
    const daftar = Object.keys(per).map(k => per[k]);
    const tot = daftar.reduce((s, x) => ({ total: s.total + x.total, sudah: s.sudah + x.sudah, cocok: s.cocok + x.cocok, selisih: s.selisih + x.selisih }),
      { total: 0, sudah: 0, cocok: 0, selisih: 0 });
    return { zona: daftar, total: tot, persen: tot.total ? Math.round(100 * tot.sudah / tot.total) : 0 };
  }
  function opnameItem(opname_id) { return db.opname_item.filter(x => x.opname_id === opname_id); }

  /* ── PENJAGA LOKASI ──────────────────────────────
     Satu sesi opname HANYA boleh berisi rak milik lokasi-nya sendiri.
     Tanpa penjaga ini, sesi lokasi A bisa diisi hasil hitung rak lokasi B
     (mis. user membuka sesi lama saat lokasi aktif sudahberganti), dan
     angka sessions itu ikut terhitung di_bandingan_ lokasi yang salah. */
  function rakMilikLokasi(rak_id, lokasi_id) {
    const r = db.rak.find(x => x.id === rak_id);
    if (!r) return false;
    const z = db.zona.find(x => x.id === r.zona_id);
    return !!z && !!lokasi_id && z.lokasi_id === lokasi_id;
  }
  function opnameCekLokasi(opname_id, rak_id) {
    const o = db.opname.find(x => x.id === opname_id);
    if (!o) return { ok: false, pesan: '⚠️ Sesi opname tidak ditemukan' };
    if (!rakMilikLokasi(rak_id, o.lokasi_id))
      return { ok: false, pesan: '⚠️ Rak ini bukan milik lokasi sesi — ditolak agar angka tidak tercampur antar lokasi' };
    return { ok: true, sesi: o };
  }
  /* ── PENJAGA CAKUPAN ────────────────────────────────
     Satu-satunya pintu tulis opname. Menu mengunci dropdown, 3D TIDAK —
     ketuk rak lain di 3D / scan level lain tetap sampai ke sini, jadi
     penjaga WAJIB di store (bukan di UI). Menolak dengan pesan jelas.
     Sesi level: level kosong (otomatis) dipaksa ke level sesi. */
  function opnameCakupanCek(opname_id, rak_id, level) {
    const o = db.opname.find(x => x.id === opname_id);
    if (!o) return { ok: false, pesan: '⚠️ Sesi opname tidak ditemukan' };
    if (!o.cakupan_id) return { ok: true, sesi: o, paksaLevel: 0 };
    const isRak = (db.rak || []).some(r => r.id === o.cakupan_id);
    if (isRak) {
      if (rak_id !== o.cakupan_id)
        return { ok: false, pesan: '⚠️ Di luar cakupan sesi (' + (o.cakupan || '') + ') — rak ini tidak ikut dihitung' };
      const lvSesi = Number(o.cakupan_level) || 0;
      if (lvSesi && (level === null || level === undefined || level === ''))
        return { ok: true, sesi: o, paksaLevel: lvSesi }; // otomatis → level sesi
      if (lvSesi && (Number(level) || 0) !== lvSesi)
        return { ok: false, pesan: '⚠️ Sesi ini hanya Level ' + lvSesi + ' — level lain tidak ikut dihitung' };
      return { ok: true, sesi: o, paksaLevel: 0 };
    }
    const r = (db.rak || []).find(x => x.id === rak_id);
    if (!r || r.zona_id !== o.cakupan_id)
      return { ok: false, pesan: '⚠️ Di luar cakupan sesi (' + (o.cakupan || '') + ') — rak ini tidak ikut dihitung' };
    return { ok: true, sesi: o, paksaLevel: 0 };
  }
  function opnameItemHapus(id) {
    const ids = Array.isArray(id) ? id : [id];
    // jangan hapus baris di luar cakupan sesinya (mis. reset dari 3D)
    const boleh = ids.filter(i => {
      const x = db.opname_item.find(y => y.id === i);
      if (!x) return false;
      return opnameCakupanCek(x.opname_id, x.rak_id, x.level).ok;
    });
    const ditolak = ids.length - boleh.length;
    if (boleh.length) { db.opname_item = db.opname_item.filter(x => !boleh.includes(x.id)); save(); }
    return { ok: ditolak === 0, dihapus: boleh.length, ditolak };
  }
  function opnameTutup(id) {
    const o = db.opname.find(x => x.id === id);
    if (!o) return { ok: false, pesan: 'Opname tidak ditemukan' };
    if (!izin('opname.tutup', o.lokasi_id)) return { ok: false, pesan: 'Tidak berhak menutup opname di lokasi ini' };
    if (o) { o.status = 'Selesai'; o.selesai = now(); }
    backupSimpan('tutup opname ' + (o ? o.kode : id));
    logAksi('opname.tutup', id); save();
    return { ok: true };
  }

  /* ============================================================
     CEK KONSISTENSI — deteksi selisih dini
     Membandingkan total stok posisi vs hitungan mutasi,
     dan mendeteksi data cacat (qty negatif, produk/rak hilang).
     ============================================================ */
  function cekKonsistensi() {
    const masalah = [];

    // 0) SKU duplikat — HARUS di paling atas: ini yang bikin daftar produk
    //    terlihat dobel, dan semua hitungan opname/banding jadi ambigu.
    const perSku = new Map();
    db.produk.forEach(p => {
      const k = String(p.sku || '').trim().toLowerCase();
      if (!perSku.has(k)) perSku.set(k, []);
      perSku.get(k).push(p);
    });
    perSku.forEach((list, k) => {
      if (list.length > 1) {
        masalah.push({
          jenis: 'sku_duplikat',
          pesan: `SKU "${list[0].sku}" terdaftar ${list.length}× — ${list.length - 1} baris dobel`,
          data: list
        });
      }
    });

    // 1) qty negatif atau bukan angka
    db.posisi.forEach(p => {
      const q = Number(p.qty);
      if (!Number.isFinite(q)) masalah.push({ jenis: 'qty_rusak', pesan: `Qty bukan angka (posisi ${p.id})`, data: p });
      else if (q < 0) masalah.push({ jenis: 'qty_negatif', pesan: `Qty negatif: ${q}`, data: p });
      else if (q === 0) masalah.push({ jenis: 'qty_nol', pesan: 'Posisi qty 0 masih tersimpan (harusnya dihapus)', data: p });
    });

    // 2) posisi menunjuk produk/rak yang tidak ada
    db.posisi.forEach(p => {
      if (!db.produk.some(x => x.id === p.produk_id))
        masalah.push({ jenis: 'produk_hilang', pesan: `Posisi menunjuk produk yang tidak ada (${p.produk_id})`, data: p });
      if (!db.rak.some(x => x.id === p.rak_id))
        masalah.push({ jenis: 'rak_hilang', pesan: `Posisi menunjuk rak yang tidak ada (${p.rak_id})`, data: p });
    });

    // 3) level melebihi jumlah level rak
    db.posisi.forEach(p => {
      const rak = db.rak.find(x => x.id === p.rak_id);
      if (rak && Number(p.level) > Number(rak.level_count))
        masalah.push({ jenis: 'level_lebih', pesan: `Level ${p.level} melebihi jumlah level rak (${rak.level_count})`, data: p });
    });

    // 3b) item opname yang menunjuk rak yang sudah dihapus / lokasi tidak cocok
    /* Ini yang membuat satu sesi opname "baca" ke lokasi yang salah: itemnya
       milik rak lokasi lain (atau rak yang sudah dihapus) tapi tetap ikut
       terjumlah. Deteksi di sini supaya user tahu dan bisa membersihkannya. */
    const opnameRusak = [];
    db.opname_item.forEach(x => {
      const o = db.opname.find(y => y.id === x.opname_id);
      if (!o) { opnameRusak.push({ item: x, sebab: 'sesi opname tidak ada' }); return; }
      const r = db.rak.find(y => y.id === x.rak_id);
      if (!r) { opnameRusak.push({ item: x, sebab: 'rak tidak ada' }); return; }
      const z = db.zona.find(y => y.id === r.zona_id);
      if (!z || z.lokasi_id !== o.lokasi_id) {
        opnameRusak.push({ item: x, sebab: 'rak bukan milik lokasi sesi' });
      }
    });
    if (opnameRusak.length) {
      masalah.push({
        jenis: 'opname_lokasi_salah',
        pesan: `${opnameRusak.length} item opname menunjuk rak yang bukan milik lokasi sesinya (${opnameRusak[0].sebab}) — dikecualikan dari hitungan banding`,
        data: opnameRusak
      });
    }
    // sesi opname tanpa lokasi_id (data lama sebelum lokasi wajib)
    const tanpaLok = db.opname.filter(o => !o.lokasi_id);
    if (tanpaLok.length) {
      masalah.push({
        jenis: 'opname_tanpa_lokasi',
        pesan: `${tanpaLok.length} sesi opname tidak punya lokasi_id — tidak muncul di daftar lokasi mana pun`,
        data: tanpaLok
      });
    }

    // 3c) retur yang raknya hilang / karantinanya jadi rak normal
    /* Kalau rak karantina dihapus atau diubah jadi rak normal padahal masih
       ada retur MENUNGGU di dalamnya, barangnya jadi tidak bisa dicek lagi
       tapi tetap dihitung sebagai retur. */
    const returRusak = [];
    db.retur.forEach(r => {
      const rak = db.rak.find(x => x.id === r.rak_karantina);
      if (!rak) { returRusak.push({ retur: r, sebab: 'rak karantina tidak ada' }); return; }
      if (lokasiDariRak(r.rak_karantina) !== r.lokasi_id)
        returRusak.push({ retur: r, sebab: 'rak karantina pindah lokasi' });
      else if (!r.ditutup && rakPeran(rak.id) !== RETUR_PERAN)
        returRusak.push({ retur: r, sebab: 'rak karantina diubah jadi rak normal padahal retur masih menunggu' });
    });
    if (returRusak.length) {
      masalah.push({
        jenis: 'retur_rak_hilang',
        pesan: `${returRusak.length} data retur bermasalah (${returRusak[0].sebab})`,
        data: returRusak
      });
    }

    // 4) transfer item menunjuk transfer yang tidak ada
    db.transfer_item.forEach(ti => {
      if (!db.transfer.some(t => t.id === ti.transfer_id))
        masalah.push({ jenis: 'transfer_yatim', pesan: `Item transfer yatim (${ti.transfer_id})`, data: ti });
    });

    // 5) rak dalam zona yang tidak ada
    db.rak.forEach(r => {
      if (!db.zona.some(z => z.id === r.zona_id))
        masalah.push({ jenis: 'rak_yatim', pesan: `Rak ${r.kode} menunjuk zona yang tidak ada`, data: r });
    });

    /* 6) mutasi yatim: riwayatnya menunjuk produk/rak yang SUDAH DIHAPUS.
       Bukan kerusakan data — mutasi adalah catatan sejarah dan harus tetap
       disimpan. Tapi kalau tidak ditandai, user melihat "?" polos di riwayat
       lalu mengira riwayat itu rusak. Ditandai supaya jelas itu barang lama. */
    db.mutasi.forEach(m => {
      if (m.produk_id && !db.produk.some(p => p.id === m.produk_id))
        masalah.push({ jenis: 'mutasi_produk_hilang', pesan: `Mutasi ${m.tipe} menunjuk produk yang sudah dihapus (${m.produk_id})`, data: m });
      if (m.rak_id && !db.rak.some(r => r.id === m.rak_id))
        masalah.push({ jenis: 'mutasi_rak_hilang', pesan: `Mutasi ${m.tipe} menunjuk rak yang sudah dihapus (${m.dari_label || m.rak_id})`, data: m });
    });

    return masalah;
  }

  /* Bersihkan data cacat: hapus posisi qty 0/negatif, posisi yatim */
  /* Gabungkan produk bereSKU sama jadi satu.
     Yang DIPERTAHANKAN = yang punya stok (posisi paling banyak), kalau
     seri ambil yang datanya paling lengkap (ada varian). Sisanya dihapus
     dan seluruh posisinya dipindah ke produk yang dipertahankan — supaya
     stok tidak hilang saat duplikat dibersihkan. */
  function gabungSkuDuplikat() {
    const perSku = new Map();
    db.produk.forEach(p => {
      const k = String(p.sku || '').trim().toLowerCase();
      if (!perSku.has(k)) perSku.set(k, []);
      perSku.get(k).push(p);
    });
    const detail = [];
    let dihapus = 0;
    perSku.forEach(list => {
      if (list.length < 2) return;
      list.sort((a, b) => {
        const sa = db.posisi.filter(p => p.produk_id === a.id).length;
        const sb = db.posisi.filter(p => p.produk_id === b.id).length;
        if (sb !== sa) return sb - sa;
        return (b.varian ? 1 : 0) - (a.varian ? 1 : 0);
      });
      const utan = list[0];
      list.slice(1).forEach(p => {
        /* pindahkan posisi supaya stok tidak hilang */
        db.posisi.forEach(pos => { if (pos.produk_id === p.id) pos.produk_id = utan.id; });
        /* gabungkan barcode */
        (p.barcodes || []).forEach(bc => {
          const ada = (utan.barcodes || []).some(x => x.kode === bc.kode);
          if (!ada) (utan.barcodes = utan.barcodes || []).push(bc);
        });
        db.produk = db.produk.filter(x => x.id !== p.id);
        dihapus++;
      });
      if (!utan.varian) { const v = list.map(x => x.varian).filter(Boolean)[0]; utan.varian = v || ''; }
      detail.push({ sku: utan.sku, dipertahankan: utan.id, dihapus: list.length - 1 });
    });
    /* rapikan: dua produk dobel bisa jadi posisi kembar setelah digabung */
    const gabar = new Map();
    db.posisi = db.posisi.filter(p => {
      if (!Number(p.qty) || Number(p.qty) <= 0) return false;
      const k = p.produk_id + '|' + p.rak_id + '|' + Number(p.level) + '|' + (p.slot || '');
      if (gabar.has(k)) { db.posisi[gabar.get(k)].qty += Number(p.qty); return false; }
      gabar.set(k, db.posisi.indexOf(p));
      return true;
    });
    if (dihapus) { logAksi('gabung.sku', dihapus + ' produk duplikat digabung'); save(); }
    return { dihapus, detail };
  }

  function bersihkanCacat() {
    const sebelum = db.posisi.length;
    const produkIds = new Set(db.produk.map(p => p.id));
    const rakIds = new Set(db.rak.map(r => r.id));
    db.posisi = db.posisi.filter(p => {
      const q = Number(p.qty);
      if (!Number.isFinite(q) || q <= 0) return false;          // qty nol/negatif/rusak
      if (!produkIds.has(p.produk_id)) return false;            // produk hilang
      if (!rakIds.has(p.rak_id)) return false;                  // rak hilang
      return true;
    });
    const dibuang = sebelum - db.posisi.length;
    if (dibuang) { logAksi('bersihkan', dibuang + ' posisi cacat'); save(); }
    return { dibuang, sisa: db.posisi.length };
  }

  /* Ringkasan angka dari berbagai sumber — untuk dibandingkan */
  function ringkasAngka() {
    const totalPosisi = db.posisi.reduce((s, p) => s + Number(p.qty || 0), 0);

    let masuk = 0, keluar = 0;
    db.mutasi.forEach(m => {
      const q = Number(m.qty) || 0;
      if (m.tipe === TIPE.MASUK || m.tipe === 'Transfer Masuk') masuk += q;
      else if (m.tipe === TIPE.KELUAR || m.tipe === TIPE.RUSAK || m.tipe === TIPE.SERVIS || m.tipe === 'Transfer Keluar') keluar += q;
      // Pindah Rak & Pindah Level tidak mengubah total — diabaikan
    });

    // stok awal = posisi yang belum pernah tercatat di mutasi
    // (mis. dari data contoh / impor) → dihitung sebagai "saldo awal"
    const totalMutasiItem = db.mutasi.length;
    const saldoAwal = totalMutasiItem === 0 ? totalPosisi : null;

    // selisih transfer: barang keluar saat kirim, masuk sebesar yang diterima
    let selisihTransfer = 0;
    db.transfer.forEach(t => {
      transferItem(t.id).forEach(i => {
        if (i.selisih !== null && i.selisih !== undefined) selisihTransfer += Number(i.selisih);
      });
    });

    const dariMutasi = masuk - keluar;

    return {
      totalPosisi,
      dariMutasi,
      totalMasuk: masuk,
      totalKeluar: keluar,
      saldoAwal,
      selisihTransfer,
      totalTransit: db.transfer.filter(t => t.status === TRF.TRANSIT).length,
      // cocok kalau: posisi = saldo awal + masuk − keluar (− selisih transfer)
      cocok: saldoAwal !== null
        ? Math.abs(totalPosisi - (saldoAwal + dariMutasi)) < 0.001
        : Math.abs(totalPosisi - (dariMutasi + selisihTransfer)) < 0.001
    };
  }

  /* ---------- LAPORAN ---------- */
  function ringkasan() {
    const totalUnit = db.posisi.reduce((s, p) => s + Number(p.qty), 0);
    const totalSKU = db.produk.length;
    const skuAdaStok = new Set(db.posisi.filter(p => p.qty > 0).map(p => p.produk_id)).size;
    const rakTerpakai = new Set(db.posisi.filter(p => p.qty > 0).map(p => p.rak_id)).size;
    return { totalUnit, totalSKU, skuAdaStok, rakTerpakai, totalRak: db.rak.length, totalLokasi: db.lokasi.length };
  }
  function laporanSelisih() {
    return db.opname_item.filter(x => x.selisih !== 0).map(x => ({
      ...x,
      produk: db.produk.find(p => p.id === x.produk_id),
      rak: rakLengkap(x.rak_id)
    })).sort((a, b) => Math.abs(b.selisih) - Math.abs(a.selisih));
  }

  /* ---------- EKSPOR / IMPOR ---------- */
  /* ---------- EKSPOR / BACKUP ----------
     CATATAN KEAMANAN: versi lama menulis SELURUH db apa adanya, termasuk
     tabel users yang berisi pin dalam teks biasa. File backup yang dikirim
     lewat WhatsApp/email = PIN semua akun ikut bocor.
     Sekarang pin dibuang secara default. */
  function eksporSemua(opsi) {
    const ikutAkun = !!(opsi && opsi.sertaAkun);
    const salinan = JSON.parse(JSON.stringify(db));
    if (!ikutAkun && Array.isArray(salinan.users)) {
      salinan.users = salinan.users.map(u => Object.assign({}, u, { pin: '***' }));
      salinan.user_aktif_punya_pin = false;
    }
    salinan.meta = Object.assign({}, salinan.meta, {
      backup_dibuat: new Date().toISOString(),
      pin_termasuk: ikutAkun ? 'YA' : 'TIDAK'
    });
    return JSON.stringify(salinan, null, 2);
  }

  /* ---------- BACKUP OTOMATIS (rotasi 5 salinan) ----------
     Dipanggil saat perubahan besar (hapus rak, impor produk, reset, tutup
     opname). Kalau salah langkah,Ori yang masih utuh bisa dipulihkan. */
  const KUNCI_BACKUP = 'gudangku_backup_v1';
  const BATAS_BACKUP = 5;
  function backupDaftar() {
    let daftar = [];
    try { daftar = JSON.parse(localStorage.getItem(KUNCI_BACKUP) || '[]'); } catch (e) { daftar = []; }
    if (!Array.isArray(daftar)) daftar = [];
    return daftar;
  }
  function backupRingkas() {
    return {
      rak: db.rak.length, produk: db.produk.length, posisi: db.posisi.length,
      mutasi: db.mutasi.length, lokasi: db.lokasi.length, zona: db.zona.length,
      opname_item: db.opname_item.length
    };
  }
  function backupSimpan(catatan) {
    try {
      const snap = JSON.stringify(db);
      const daftar = backupDaftar();
      const id = 'b' + Date.now().toString(36);
      daftar.unshift({
        id: id, waktu: new Date().toISOString(), ukuran: snap.length,
        catatan: catatan || 'otomatis', ringkas: backupRingkas(), pin: true
      });
      /* potong yang paling tua supaya kuota localStorage tidak penuh */
      while (daftar.length > BATAS_BACKUP) {
        const lama = daftar.pop();
        try { localStorage.removeItem('gudangku_backup_' + lama.id); } catch (e) { }
      }
      localStorage.setItem('gudangku_backup_' + id, snap);
      localStorage.setItem(KUNCI_BACKUP, JSON.stringify(daftar));
      return daftar[0];
    } catch (e) {
      return null;   /* kuota penuh / storage diblokir — jangan ganggu alur kerja */
    }
  }
  function backupHapus(id) {
    const daftar = backupDaftar().filter(b => b.id !== id);
    try { localStorage.removeItem('gudangku_backup_' + id); } catch (e) { }
    localStorage.setItem(KUNCI_BACKUP, JSON.stringify(daftar));
    return daftar;
  }
  function backupAmbil(id) {
    const b = backupDaftar().filter(x => x.id === id)[0];
    if (!b) return null;
    const raw = localStorage.getItem('gudangku_backup_' + id);
    if (!raw) return null;
    return { meta: b, json: raw };
  }
  /* pulihkan:backupTerapkan(json) — dipakai oleh backup maupun impor biasa */
  function backupTerapkan(json) {
    const d = JSON.parse(json);
    for (const k of Object.keys(seed)) if (d[k] === undefined) d[k] = seed[k];
    db = d; save(); logAksi('restore', 'pulihkan backup'); return true;
  }
  function imporSemua(json) {
    const d = JSON.parse(json);
    for (const k of Object.keys(seed)) if (d[k] === undefined) d[k] = seed[k];
    backupSimpan('sebelum impor semua');
    db = d; save(); logAksi('impor.semua', 'restore'); return true;
  }
  function resetSemua() { db = JSON.parse(JSON.stringify(seed)); save(); backupSimpan('sebelum reset'); }

  /* ---------- EKSPOR JSON 3D ----------
     Scene gudang untuk viewer Three.js (kubus rak + isi per level).
     Bentuk keluaran:
       { format, version, generated, lokasi, zona, rak, produk, posisi, ringkasan }
     lokasi / zona / rak / produk -> hanya milik lokasi_id tersebut.
     posisi -> SELURUH isi db.posisi (tanpa filter lokasi), supaya viewer
               bebas memakai koordinat yang dibutuhkan; field dinormalkan. */
  function ekspor3D(lokasi_id) {
    const hasil = {
      format: 'gudangku-3d',
      version: 1,
      generated: new Date().toISOString(),
      lokasi: [], zona: [], rak: [], produk: [], posisi: [],
      ringkasan: { totalRak: 0, totalLevel: 0, totalProduk: 0, totalUnit: 0, lokasi: '', namaLokasi: '' }
    };
    const lok = db.lokasi.find(l => l.id === lokasi_id);
    // lokasi tidak ada -> kembalikan array kosong, jangan throw
    if (!lok) return hasil;

    hasil.lokasi = [{ id: lok.id, kode: lok.kode, nama: lok.nama }];

    const zona = db.zona.filter(z => z.lokasi_id === lok.id);
    hasil.zona = zona.map(z => ({ id: z.id, lokasi_id: z.lokasi_id, kode: z.kode, nama: z.nama }));

    const zonaIds = zona.map(z => z.id);
    const daftarRak = db.rak.filter(r => zonaIds.includes(r.zona_id));
    hasil.rak = daftarRak.map(r => ({
      id: r.id, zona_id: r.zona_id, kode: r.kode,
      nama: r.nama || r.kode, level_count: Number(r.level_count) || 1
    }));

    // produk milik lokasi ini = produk yang punya posisi di rak lokasi ini
    const rakIds = daftarRak.map(r => r.id);
    const produkIds = new Set(db.posisi.filter(p => rakIds.includes(p.rak_id)).map(p => p.produk_id));
    hasil.produk = db.produk.filter(p => produkIds.has(p.id)).map(p => ({
      id: p.id, sku: p.sku, nama: p.nama,
      varian: p.varian || '', kategori: p.kategori || '', satuan: p.satuan || ''
    }));

    // posisi: semua, tanpa filter lokasi
    hasil.posisi = db.posisi.map(p => ({
      produk_id: p.produk_id, rak_id: p.rak_id,
      level: Number(p.level) || 1, slot: p.slot || '', qty: Number(p.qty) || 0
    }));

    hasil.ringkasan = {
      totalRak: hasil.rak.length,
      totalLevel: hasil.rak.reduce((s, r) => s + (Number(r.level_count) || 0), 0),
      totalProduk: hasil.produk.length,
      totalUnit: hasil.posisi.reduce((s, p) => s + p.qty, 0),
      lokasi: lok.kode,
      namaLokasi: lok.nama
    };
    return hasil;
  }

  /* ---------- PENGATURAN ---------- */
  /* Kapasitas level dipakai untuk menandai level "penuh" sebelum masuk.
     Sebelumnya ambangnya tetap 120 di kode — tidak bisa diubah pengguna. */
  function pengaturanAmbil(kunci, bawaan) {
    const m = db.meta.setelan || {};
    return (m[kunci] === undefined || m[kunci] === null || m[kunci] === '') ? bawaan : m[kunci];
  }
  function pengaturanSimpan(kunci, nilai) {
    db.meta.setelan = db.meta.setelan || {};
    db.meta.setelan[kunci] = nilai;
    save();
    return nilai;
  }
  function kapasitasLevel() {
    const n = Number(pengaturanAmbil('kapasitas_level', 120));
    return (isFinite(n) && n > 0) ? Math.round(n) : 120;
  }

  function setLokasiAktif(id) { db.meta.lokasi_aktif = id; save(); }
  function getLokasiAktif() {
    // pastikan selalu mengembalikan id yang valid
    if (db.meta.lokasi_aktif && db.lokasi.some(l => l.id === db.meta.lokasi_aktif)) {
      return db.meta.lokasi_aktif;
    }
    if (db.lokasi.length) {
      db.meta.lokasi_aktif = db.lokasi[0].id;
      return db.meta.lokasi_aktif;
    }
    return '';
  }
  function setUser(nama) { db.meta.user = nama; save(); }

  /* ---------- DATA CONTOH (demo KWSN) ---------- */
  function isiContoh() {
    const l = lokasiTambah('Mega Mas', 'KWSN');
    setLokasiAktif(l.id);
    const zB = zonaTambah(l.id, 'Battery', 'B');
    const zA = zonaTambah(l.id, 'LCD / Touchscreen', 'A');
    const zD = zonaTambah(l.id, 'Aksesoris', 'D');

    const rB1 = rakTambah(zB.id, 'B1', 'Rak Battery 1', 4);
    const rB2 = rakTambah(zB.id, 'B2', 'Rak Battery 2', 4);
    const rA1 = rakTambah(zA.id, 'A1', 'Rak LCD 1', 5);
    const rD1 = rakTambah(zD.id, 'D1', 'Rak Aksesoris 1', 3);

    const items = [
      ['INX1033-6', 'Battery iPhone 13', 'LF PP', 'SPAREPART', rB1.id, 75],
      ['INX1033-4', 'Battery iPhone 13', 'BR PP', 'SPAREPART', rB1.id, 0],
      ['INX1035-3', 'Battery iPhone 13 Pro', 'BR P', 'SPAREPART', rB2.id, 22],
      ['INX1035-4', 'Battery iPhone 13 Pro', 'BR PP', 'SPAREPART', rB2.id, 6],
      ['INX1036-3', 'Battery iPhone 13 Pro Max', 'BR P', 'SPAREPART', rB2.id, 8],
      ['INX0985-1', 'Lcd iPhone 11', 'BPE Black', 'SPAREPART', rA1.id, 9],
      ['INX0973-1', 'Lcd iPhone 6G', 'BPE White', 'SPAREPART', rA1.id, 1],
      ['INX1555', 'U1me DCG01-CC Flex-CC 60W Cable', 'White', 'ACCESORIS', rD1.id, 50],
      ['INX1556', 'U1me DCG01-CL Flex-CL 27W Cable', 'White', 'ACCESORIS', rD1.id, 45]
    ];
    items.forEach(([sku, nama, varian, kat, rak_id, qty]) => {
      const p = produkTambah(sku, nama, varian, kat);
      if (Number(qty) > 0) posisiTambah(p.id, rak_id, 1, qty);
    });
    save();
    return true;
  }

  return {
    // lokasi
    lokasiTambah, lokasiList, lokasiHapus,
    // zona
    zonaTambah, zonaList, zonaHapus,
    // rak
    rakTambah, rakTambahMassal, rakStandarBuat, rakList, rakListLokasi, rakDariKode,
    rakHapus, rakLabel, rakLengkap, petaRak, petakanCepat, sudahDipetakan,
    // tata rak (posisi manual: denah 2D + geser di 3D)
    rakDim, rakTataHitung, rakTumpang, rakTataBentrokDengan,
    rapikanTata, rakTataSemua, rakTataSimpan, rakTataReset, rakTataManual,
    // produk
    produkTambah, produkList, produkCari, produkBySku, produkByBarcode, produkImpor, produkHapus, produkHapusSemua,
    barcodeList, barcodeTambah, barcodeHapus, barcodeUbah, barcodeSemua, SUMBER_BARCODE,
    imporPratinjau, imporJalankan, tebakKolom,
    // posisi
    posisiDiRak, posisiProduk, posisiTambah, posisiSet, posisiHapus, stokProduk, cariPosisi,
    // mutasi
    TIPE, RETUR_KONDISI, RETUR_PERAN,
    rakPeran, rakSetPeran, rakReturList, returList, returCari, returRingkas,
    returMasuk, returTentukan, lokasiDariRak,
    mutasiTambah, mutasiList, mutasiTambahMasuk,
    // inti stok (dipakai internal & uji)
    tambahStok, kurangStok,
    // pindah rak
    pindahRak, pindahRakMassal, riwayatPindah,
    // pindah level (dalam rak)
    pindahLevel, isiRakPerLevel, riwayatPindahLevel,
    // opname
    opnameMulai, opnameList, opnameJumlahLokasi, opnameCekLokasi, rakMilikLokasi, opnameProgres, opnameItemTambah, opnameItem, opnameItemCari, opnameItemHapus, opnameItemSet, opnameItemTambahSatu, opnameTutup,
    // transfer
    TRF, transferBuat, transferItemTambah, transferItem, transferList, transferAmbil,
    transferTerima, transferBatal, transferRingkas,
    // login & sesi
    login, logout, sudahLogin, gantiPin, userPublik,
    // hak akses
    PERAN, PRESET_AKSES, userList, userAktif, userSetAktif, userTambah, userUbah, userHapus,
    izin, lokasiBoleh, rakBoleh, rakBolehLokasi, lokasiDariRak, hakRingkas,
    // notifikasi
    notifTambah, notifList, notifBaca, notifBacaSemua, notifJumlah,
    // jadwal
    FREK, jadwalTambah, jadwalList, jadwalHapus, jadwalSelesai, cekPengingat, hariFrekuensi,
    // laporan
    ringkasan, laporanSelisih,
    riwayatStok,
    // cek konsistensi
    cekKonsistensi, ringkasAngka, bersihkanCacat, gabungSkuDuplikat,
    // stok sistem (iNOX) & bandingkan
    tebakKolomStok, stokSistemPratinjau, stokSistemImpor, stokSistemList, stokSistemMeta,
    stokSistemBySku, stokSistemHapus, bandingkan,
    imporTerpadu, imporTerpaduPratinjau, excellen,
    // util
    eksporSemua, imporSemua, ekspor3D, resetSemua, isiContoh,
    setLokasiAktif, getLokasiAktif, setUser, save,
    // backup & ekspor
    backupDaftar, backupSimpan, backupAmbil, backupHapus, backupRingkas, backupTerapkan,
    // pengaturan
    pengaturanAmbil, pengaturanSimpan, kapasitasLevel
  };
})();
