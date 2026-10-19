/* ============================================================
   GudangKu by iNOX — app.js  (bagian 1/3)
   Navigasi, util, beranda, scan/cari
   ============================================================ */

/* ---------- UTIL ---------- */
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function rp(n) { return 'Rp ' + Number(n || 0).toLocaleString('id-ID'); }

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('tampil');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('tampil'), 2200);

  // bunyi & getar otomatis sesuai jenis pesan
  const m = String(msg || '');
  let jenis = 'info';
  if (/^✅|berhasil|cocok|selesai|tersimpan|berhasil/i.test(m)) jenis = 'sukses';
  else if (/^⚠️|tidak|gagal|salah|harus|wajib|tidak valid|tidak ditemukan/i.test(m)) jenis = 'peringatan';
  else if (/^🔴|selisih|kurang|berlebih/i.test(m)) jenis = 'selisih';
  else if (/^🗑|dihapus|menghapus|batal/i.test(m)) jenis = 'hapus';
  else if (/^📍|scan/i.test(m)) jenis = 'scan';
  if (typeof Suara !== 'undefined' && Suara.mainkan) Suara.mainkan(jenis);
}

function modal(judul, html) {
  $('#modalJudul').textContent = judul;
  $('#modalBody').innerHTML = html;
  $('#modal').classList.add('buka');
}
function tutupModal() { $('#modal').classList.remove('buka'); }

/* ---------- KONFIRMASI DALAM APP ----------
   PENTING: window.confirm() tidak selalu bekerja di iOS WebView /
   mode Home Screen — dialognya tidak muncul dan fungsi balik false,
   sehingga tombol Hapus kelihatan "tidak jalan" tanpa pesan apa pun.
   Semua konfirmasi karena itu memakai modal sendiri. */
function konfirmasi(pesan, judul, ya, labelYa) {
  modal(judul || 'Konfirmasi', `
    <div style="white-space:pre-line;font-size:14px;line-height:1.6;margin-bottom:14px">${esc(pesan)}</div>
    <div style="display:flex;gap:8px">
      <button type="button" class="btn-outline" style="flex:1" id="knfBatal">Batal</button>
      <button type="button" class="btn-danger" style="flex:1" id="knfYa">${esc(labelYa || 'Ya, lanjutkan')}</button>
    </div>`);
  setTimeout(function () {
    const b = document.getElementById('knfYa');
    const c = document.getElementById('knfBatal');
    if (b) b.onclick = function () { tutupModal(); if (typeof ya === 'function') ya(); };
    if (c) c.onclick = function () { tutupModal(); };
  }, 30);
}

/* ---------- NAVIGASI ---------- */
function bukaDrawer(b) {
  $('#drawer').classList.toggle('buka', b);
  $('#overlay').classList.toggle('buka', b);
}
function pindahPage(nama) {
  $$('.page').forEach(p => p.classList.remove('active'));
  const t = $('#page-' + nama);
  if (t) t.classList.add('active');
  $$('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.page === nama));
  bukaDrawer(false);
  window.scrollTo(0, 0);
  // refresh isi halaman
  if (nama === 'home') renderBeranda();
  if (nama === 'scan') { setTimeout(() => $('#scanUtama').focus(), 120); }
  if (nama === 'masuk') renderMasuk();
  if (nama === 'keluar') renderKeluar();
  if (nama === 'pindah') renderPindah();
  if (nama === 'transfer') renderTransfer();
  if (nama === 'notif') renderNotif();
  if (nama === 'riwayat') renderRiwayatStok();
  if (nama === 'riwayat-produk') renderRiwayatPerProduk();
  if (nama === 'opname') renderOpname();
  if (nama === 'rak') renderRak();
  if (nama === 'label') renderLabel();
  if (nama === 'peta') renderPeta();
  if (nama === 'retur') renderRetur();
  if (typeof Scene3D !== 'undefined' && Scene3D.onPage) Scene3D.onPage(nama);
  if (nama === 'produk') renderProduk();
  if (nama === 'laporan') renderLaporan();
  if (nama === 'banding') renderBanding();
  if (nama === 'hakakses') renderHakAkses();
  if (nama === 'pengaturan') { renderPengaturan(); renderSuara(); }
}

/* ---------- LOKASI AKTIF ---------- */
function segarkanLokasiPill() {
  const id = GK.getLokasiAktif();
  const l = GK.lokasiList().find(x => x.id === id);
  const el = $('#lokasiPillText');
  if (el) el.textContent = l ? l.kode : 'Pilih cabang';
  // dropdown Master Rak harus ikut pindah cabang
  const sel = $('#zonaLokasi');
  if (sel && id && GK.lokasiBoleh().some(x => x.id === id)) sel.value = id;
}
function isiPilihanLokasi(sel, terpilih) {
  if (!sel) return;
  const list = GK.lokasiBoleh();
  // pertahankan pilihan user kalau masih valid — jangan reset ke lokasi aktif
  const jaga = (terpilih && list.some(l => l.id === terpilih)) ? terpilih
             : (list.some(l => l.id === sel.value) ? sel.value : terpilih);
  sel.innerHTML = list.length
    ? list.map(l => `<option value="${l.id}">${esc(l.kode)} · ${esc(l.nama)}</option>`).join('')
    : '<option value="">— belum ada lokasi —</option>';
  if (jaga && list.some(l => l.id === jaga)) sel.value = jaga;
  /* Dua cabang bisa punya nama & kode sama persis. Kalau begitu tidak ada
     yang bisa membedakan di dropdown — tambahkan penanda jumlah rak, biar
     orang tidak mengimpor ke cabang yang salah. */
  const sama = sel.options.length > 1 &&
    Array.from(sel.options).every(o => o.textContent.trim() === sel.options[0].textContent.trim());
  if (sama) {
    Array.from(sel.options).forEach((o, i) => {
      const l = list[i];
      const n = (GK.rakBolehLokasi ? GK.rakBolehLokasi(l.id) : []).length;
      o.textContent += ` (${n} rak)`;
    });
  }
}
/* semua rak untuk LOKASI AKTIF saja (terkunci per cabang).
   Untuk lokasi tertentu, pakai rakLokasi(lokasi_id). */
function semuaRak(lokasi_id) {
  const lokId = lokasi_id || GK.getLokasiAktif();
  if (!lokId) return [];
  const fn = GK.rakListLokasi || GK.rakList;
  return fn.call(GK, lokId)
    .map(r => ({ ...r, label: GK.rakLabel(r) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/* rak dari satu lokasi tertentu */
function rakLokasi(lokasi_id) {
  return semuaRak(lokasi_id);
}

/* isi dropdown rak — kalau diberi lokasi_id, hanya rak lokasi itu.
   Default: LOKASI AKTIF (terkunci per cabang).
   Pilihan user DIPERTAHANKAN (tidak di-reset). */
function isiPilihanRak(sel, terpilih, lokasi_id) {
  if (!sel) return;
  const lokId = lokasi_id || GK.getLokasiAktif();
  const list = lokId ? rakLokasi(lokId) : [];
  const jaga = terpilih !== undefined && terpilih !== null ? terpilih : sel.value;
  sel.innerHTML = list.length
    ? list.map(r => `<option value="${r.id}">${esc(r.label)}${r.nama && r.nama !== r.kode ? ' — ' + esc(r.nama) : ''}</option>`).join('')
    : '<option value="">— belum ada rak di cabang ini —</option>';
  // pertahankan pilihan kalau masih ada di daftar baru
  if (jaga && list.some(r => r.id === jaga)) sel.value = jaga;
  else if (terpilih && list.some(r => r.id === terpilih)) sel.value = terpilih;
}
/* pilihan level sesuai jumlah level rak */
function isiPilihanLevel(sel, rak_id) {
  const rak = GK.rakList().find(r => r.id === rak_id);
  const n = rak ? Number(rak.level_count) || 1 : 1;
  let html = '';
  for (let i = 1; i <= n; i++) html += `<option value="${i}">Level ${i}</option>`;
  sel.innerHTML = html;
}

/* ============ BERANDA ============ */
function renderBeranda() {
  const r = GK.ringkasan();
  const lokId = GK.getLokasiAktif();
  const ss = GK.stokSistemList(lokId);
  const unitSistem = ss.reduce((s, x) => s + Number(x.stok), 0);

  $('#statGrid').innerHTML = `
    <div class="stat"><div class="stat-num">${r.totalUnit.toLocaleString('id-ID')}</div><div class="stat-label">Unit di Rak</div></div>
    <div class="stat"><div class="stat-num">${r.totalSKU.toLocaleString('id-ID')}</div><div class="stat-label">Total SKU</div></div>
    <div class="stat"><div class="stat-num">${unitSistem.toLocaleString('id-ID')}</div><div class="stat-label">Stok Sistem${ss.length ? '' : ' (belum diimpor)'}</div></div>
    <div class="stat"><div class="stat-num">${r.rakTerpakai}/${r.totalRak}</div><div class="stat-label">Rak Terisi</div></div>
  `;

  const mut = GK.mutasiList(6);
  const el = $('#aktivitas');
  if (!mut.length) {
    el.innerHTML = '<div class="empty">Belum ada aktivitas.<br>Mulai dari menu <b>Barang Masuk</b>.</div>';
    return;
  }
  el.innerHTML = mut.map(m => {
    const p = GK.produkList().find(x => x.id === m.produk_id);
    const rk = GK.rakLengkap(m.rak_id);
    const keluar = ['Keluar', 'Rusak', 'Servis'].includes(m.tipe);
    const warna = m.tipe === 'Masuk' ? 'hijau' : (keluar ? 'merah' : 'biru');
    return `<div class="item">
      <div class="item-top">
        <div class="item-judul">${esc(p ? p.nama : '(produk dihapus)')}${p && p.varian ? ' — ' + esc(p.varian) : ''}</div>
        <span class="badge badge-${warna}">${keluar ? '−' : '+'}${esc(m.qty)}</span>
      </div>
      <div class="item-sub">${esc(m.tipe)} · ${m.tipe === 'Pindah Rak' ? esc(m.dari_label) + ' → ' + esc(m.ke_label) : esc(rk.label)} · ${esc(m.oleh)} · ${new Date(m.waktu).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
      ${m.alasan ? '<div class="item-sub">📝 ' + esc(m.alasan) + '</div>' : ''}
    </div>`;
  }).join('');
}

/* ============ SCAN / CARI ============ */
function renderCari(kata) {
  const out = $('#hasilCari');
  if (!kata || !kata.trim()) { out.innerHTML = ''; return; }
  const hasil = GK.cariPosisi(kata);
  if (!hasil.length) {
    // kalau isinya angka panjang (khas barcode), tawarkan daftarkan langsung
    const sepertiBarcode = /^[\x20-\x7e]{6,}$/.test(kata.trim()) && /\d/.test(kata);
    out.innerHTML = `<div class="empty">
      Tidak ditemukan: <b>${esc(kata)}</b><br><br>
      Produk belum ada di master?<br>Tambahkan di menu <b>Produk</b>.
      ${sepertiBarcode ? `<br><br><button class="btn-primary" onclick="tawarkanDaftarkanBarcode('${esc(kata)}')">🏷 Daftarkan barcode ini ke produk</button>` : ''}
    </div>`;
    return;
  }
  out.innerHTML = hasil.map(h => {
    const totalBadge = h.total > 0
      ? `<span class="badge badge-hijau">${h.total} Pcs</span>`
      : '<span class="badge badge-merah">0 Pcs</span>';
    const raks = h.rak.length
      ? h.rak.map(r => `<span class="rak-tag">📍 <b>${esc(r.info.label)}</b> · L${esc(r.level)} · ${esc(r.qty)} pcs</span>`).join('')
      : '<span class="item-sub">Belum ditempatkan di rak mana pun.</span>';
    return `<div class="item">
      <div class="item-top">
        <div>
          <div class="item-judul">${esc(h.produk.nama)}${h.produk.varian ? ' — ' + esc(h.produk.varian) : ''}</div>
          <div class="item-sub">${esc(h.produk.kategori || '')}</div>
        </div>
        ${totalBadge}
      </div>
      <div style="margin-top:8px">
        <span class="item-sku">${esc(h.produk.sku)}</span>
      </div>
      <div style="margin-top:6px">${raks}</div>
    </div>`;
  }).join('');
}

function aksiScanCepat(inputEl, targetEl) {
  const kata = inputEl.value.trim();
  if (!kata) { toast('Masukkan / scan kode dulu'); return; }
  const p = GK.produkByBarcode(kata);
  if (p) {
    // langsung tampilkan posisi
    if (targetEl) {
      pindahPage('scan');
      $('#scanUtama').value = kata;
      renderCari(kata);
    } else {
      renderCari(kata);
    }
  } else {
    // kode belum dikenal → tawarkan daftarkan ke produk
    tawarkanDaftarkanBarcode(kata, prod => {
      if (targetEl) { pindahPage('scan'); $('#scanUtama').value = kata; renderCari(kata); }
      else renderCari(kata);
    });
  }
  inputEl.value = '';
}

/* ============================================================
   app.js — bagian 2/3 : Barang Masuk, Barang Keluar
   ============================================================ */

let masukProdukTerpilih = null;
let keluarProdukTerpilih = null;

function infoProduk(p) {
  if (!p) return '';
  const pos = GK.posisiProduk(p.id);
  const raks = pos.length
    ? pos.map(x => `${GK.rakLengkap(x.rak_id).label}·L${x.level}${x.slot ? '/K' + x.slot : ''} (${x.qty})`).join(', ')
    : 'belum ada di rak';
  return `<b>${esc(p.nama)}${p.varian ? ' — ' + esc(p.varian) : ''}</b><br>
          SKU: ${esc(p.sku)}<br>
          Total stok: <b>${GK.stokProduk(p.id)} pcs</b><br>
          Posisi: ${esc(raks)}`;
}

/* ---------- BARANG MASUK ---------- */
function renderMasuk() {
  isiPilihanRak($('#masukRak'), $('#masukRak').value, GK.getLokasiAktif());
  isiPilihanLevel($('#masukLevel'), $('#masukRak').value);
  const mut = GK.mutasiList().filter(m => m.tipe === 'Masuk').slice(0, 12);
  const el = $('#riwayatMasuk');
  if (!mut.length) { el.innerHTML = '<div class="empty">Belum ada barang masuk.</div>'; return; }
  el.innerHTML = mut.map(m => {
    const p = GK.produkList().find(x => x.id === m.produk_id);
    const rk = GK.rakLengkap(m.rak_id);
    return `<div class="item">
      <div class="item-top">
        <div class="item-judul">${esc(p ? p.nama : '?')}${p && p.varian ? ' — ' + esc(p.varian) : ''}</div>
        <span class="badge badge-hijau">+${esc(m.qty)}</span>
      </div>
      <div class="item-sub">${esc(rk.label)} · ${esc(m.ref || 'tanpa ref')} · ${new Date(m.waktu).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
    </div>`;
  }).join('');
}

function cariProdukMasuk() {
  const kata = $('#masukProduk').value.trim();
  if (!kata) return;
  const p = GK.produkByBarcode(kata) || GK.produkCari(kata)[0];
  if (!p) {
    $('#masukProdukInfo').innerHTML = `⚠️ Produk <b>${esc(kata)}</b> tidak ditemukan.<br>Tambahkan dulu di menu <b>Produk</b>.`;
    masukProdukTerpilih = null;
    return;
  }
  masukProdukTerpilih = p;
  $('#masukProduk').value = p.sku;
  $('#masukProdukInfo').innerHTML = infoProduk(p);
}

function simpanMasuk() {
  if (!masukProdukTerpilih) { toast('Pilih produk dulu'); return; }
  const rak_id = $('#masukRak').value;
  const level = Number($('#masukLevel').value) || 1;
  const slot = $('#masukSlot').value.trim().toUpperCase();
  const qty = Number($('#masukQty').value);
  if (!rak_id) { toast('Pilih rak tujuan'); return; }
  if (!qty || qty <= 0) { toast('Jumlah tidak valid'); return; }
  /* tolak lebih awal kalau level sudah PENUH (dicek sebelum menulis) */
  if (window.GKAlur && window.GKAlur.levelPenuh(rak_id, level)) {
    toast(`⚠️ Level ${level} di ${GK.rakLengkap(rak_id).label} sudah PENUH — pilih level lain`);
    return;
  }
  const masukRes = GK.mutasiTambahMasuk(masukProdukTerpilih.id, rak_id, level, qty, $('#masukRef').value.trim(), slot);
  if (masukRes && masukRes.ok === false) { toast('⚠️ ' + masukRes.pesan); return; }
  if (window.GKAlur) {
    const pid = masukProdukTerpilih.id, sku = masukProdukTerpilih.sku || '';
    const lab = GK.rakLengkap(rak_id).label;
    window.GKAlur.catatUndo(`Masuk ${qty} pcs ${sku} — ${lab} L${level}`, function () {
      window.GKAlur.undoMutasi(pid, rak_id, 'Masuk', qty, level, slot);
    });
  }
  toast(`✅ ${qty} pcs masuk ke ${GK.rakLengkap(rak_id).label} · Level ${level}${slot ? ' · Kotak ' + slot : ''}`);
  if (typeof Suara !== 'undefined') Suara.mainkan('simpan');
  $('#masukQty').value = 1;
  $('#masukRef').value = '';
  $('#masukSlot').value = '';
  $('#masukProduk').value = '';
  $('#masukProdukInfo').innerHTML = '';
  masukProdukTerpilih = null;
  renderMasuk();
  segarkanLokasiPill();
}

/* ---------- BARANG KELUAR ---------- */
function renderKeluar() {
  isiPilihanRak($('#keluarRak'), $('#keluarRak').value, GK.getLokasiAktif());
  /* level ikut dibangun ulang — daftar level BERBEDA tiap rak & tiap produk,
     jadi tidak boleh ikut dari rak sebelumnya */
  isiPilihanLevelKeluar();
  const mut = GK.mutasiList().filter(m => ['Keluar', 'Servis', 'Rusak'].includes(m.tipe)).slice(0, 12);
  const el = $('#riwayatKeluar');
  if (!mut.length) { el.innerHTML = '<div class="empty">Belum ada barang keluar.</div>'; return; }
  el.innerHTML = mut.map(m => {
    const p = GK.produkList().find(x => x.id === m.produk_id);
    const rk = GK.rakLengkap(m.rak_id);
    const warna = m.tipe === 'Rusak' ? 'merah' : (m.tipe === 'Servis' ? 'kuning' : 'merah');
    return `<div class="item">
      <div class="item-top">
        <div class="item-judul">${esc(p ? p.nama : '?')}${p && p.varian ? ' — ' + esc(p.varian) : ''}</div>
        <span class="badge badge-${warna}">−${esc(m.qty)}</span>
      </div>
      <div class="item-sub">${esc(m.tipe)} · ${esc(rk.label)} · ${new Date(m.waktu).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
      ${m.alasan ? '<div class="item-sub">📝 ' + esc(m.alasan) + '</div>' : ''}
    </div>`;
  }).join('');
}

function cariProdukKeluar() {
  const kata = $('#keluarProduk').value.trim();
  if (!kata) return;
  const p = GK.produkByBarcode(kata) || GK.produkCari(kata)[0];
  if (!p) {
    $('#keluarProdukInfo').innerHTML = `⚠️ Produk <b>${esc(kata)}</b> tidak ditemukan.`;
    keluarProdukTerpilih = null;
    return;
  }
  keluarProdukTerpilih = p;
  $('#keluarProduk').value = p.sku;
  $('#keluarProdukInfo').innerHTML = infoProduk(p);
  // auto pilih rak yang ada stoknya
  const pos = GK.posisiProduk(p.id).filter(x => x.qty > 0);
  if (pos.length) $('#keluarRak').value = pos[0].rak_id;
  isiPilihanLevelKeluar();
}

/* ============================================================
   PILIH LEVEL KELUAR
   Satu barang bisa ada di beberapa level. Dulu form Keluar tidak
   punya pilihan level sama sekali -> kurangStok() diam-diam ambil
   dari level TERENDAH. Kalau barangnya sama persis ada di L1 dan L2,
   orang tidak bisa bilang "yang keluar yang L2".
   Dipakai menu Keluar DAN modal Keluar di 3D.
   ============================================================ */

/* daftar level yang benar-benar berisi produk ini di rak tsb */
function levelTersediaKeluar(rakId, pid) {
  if (!rakId || !pid) return [];
  const per = {};
  GK.posisiDiRak(rakId).forEach(p => {
    if (p.produk_id !== pid || Number(p.qty) <= 0) return;
    const lv = Number(p.level) || 0;
    per[lv] = per[lv] || { qty: 0, slot: [] };
    per[lv].qty += Number(p.qty);
    if (p.slot) per[lv].slot.push(p.slot);
  });
  return Object.keys(per).map(Number).sort((a, b) => a - b)
    .map(lv => ({ level: lv, qty: per[lv].qty, slot: per[lv].slot }));
}

/* Isi <select id="keluarLevel"> untuk menu Keluar. */
function isiPilihanLevelKeluar() {
  const sel = $('#keluarLevel');
  if (!sel) return;
  const pid = keluarProdukTerpilih ? keluarProdukTerpilih.id : null;
  const rakId = $('#keluarRak').value;
  const info = $('#keluarLevelInfo');
  const daftar = levelTersediaKeluar(rakId, pid);

  if (!pid) {
    sel.innerHTML = '<option value="">— pilih produk dulu —</option>';
    sel.disabled = true;
    if (info) info.textContent = 'Pilih produk untuk melihat level yang tersedia.';
    return;
  }
  if (!daftar.length) {
    sel.innerHTML = '<option value="">— barang ini tidak ada di rak itu —</option>';
    sel.disabled = true;
    if (info) info.innerHTML = '<b style="color:#b91c1c">Barang ini tidak ada di rak yang dipilih.</b> Ganti rak dulu.';
    return;
  }
  sel.disabled = false;
  sel.innerHTML = daftar.map(d =>
    '<option value="' + d.level + '">L' + d.level + ' · ' + d.qty + ' pcs' +
    (d.slot.length ? ' · 📦 ' + d.slot.join(', ') : '') + '</option>').join('');
  if (info) {
    const total = daftar.reduce((s, d) => s + d.qty, 0);
    info.innerHTML = daftar.length > 1
      ? '<b>Barang ini ada di ' + daftar.length + ' level.</b> Pilih level yang mau dikeluarkan — ' +
        'total di rak ini ' + total + ' pcs. Tanpa pilihan, sistem ambil dari level terendah.'
      : 'Barang ini hanya ada di L' + daftar[0].level + '.';
  }
}

/* qty pada level yang sedang dipilih di form Keluar */
function qtyLevelKeluar() {
  const sel = $('#keluarLevel');
  if (!sel || !sel.value) return 0;
  const pid = keluarProdukTerpilih ? keluarProdukTerpilih.id : null;
  const lv = Number(sel.value);
  return GK.posisiDiRak($('#keluarRak').value)
    .filter(p => p.produk_id === pid && (Number(p.level) || 0) === lv)
    .reduce((s, p) => s + Number(p.qty), 0);
}

function simpanKeluar() {
  if (!keluarProdukTerpilih) { toast('Pilih produk dulu'); return; }
  const rak_id = $('#keluarRak').value;
  const jenis = $('#keluarJenis').value;
  const qty = Number($('#keluarQty').value);
  const alasan = $('#keluarAlasan').value.trim();
  const lv = $('#keluarLevel') ? $('#keluarLevel').value : '';
  if (!rak_id) { toast('Pilih rak asal'); return; }
  if (!qty || qty <= 0) { toast('Jumlah tidak valid'); return; }
  if (!alasan) { toast('Alasan / pengambil wajib diisi'); $('#keluarAlasan').focus(); return; }

  /* validasi terhadap LEVEL yang dipilih, bukan total rak.
     Dulu total rak dipakai, jadi user bisa mengetik 10 padahal L2 cuma
     punya 3 — sistem diam-diam mengambil sisanya dari L1. */
  const lvNum = (lv === '' || lv === undefined || lv === null) ? undefined : Number(lv);
  if (lvNum === undefined) { toast('Pilih level asal lebih dulu'); return; }
  const stokLevel = qtyLevelKeluar();
  if (stokLevel <= 0) { toast('Barang ini tidak ada di level itu'); return; }
  if (jenis !== 'Pindah Rak' && qty > stokLevel) {
    toast(`Stok di L${lvNum} hanya ${stokLevel} pcs`);
    return;
  }

  const hasil = GK.mutasiTambah(keluarProdukTerpilih.id, rak_id, jenis, qty, '', alasan, lvNum);
  if (hasil && hasil.ok === false) { toast('\u26a0\ufe0f ' + hasil.pesan); return; }
  /* undo: level ASAL ikut disimpan, kalau tidak barang kembali ke L1
     padahal asalnya dari L2 */
  if (window.GKAlur) {
    const pid = keluarProdukTerpilih.id;
    const lab = GK.rakLengkap(rak_id).label;
    const lvSimpan = lvNum;
    window.GKAlur.catatUndo(jenis + ' ' + qty + ' pcs L' + lvSimpan + ' ' + (keluarProdukTerpilih.sku || '') + ' \u2014 ' + lab, function () {
      window.GKAlur.undoMutasi(pid, rak_id, jenis === 'Pindah Rak' ? 'Keluar' : jenis, qty, lvSimpan, '');
    });
  }
  toast('\u2705 ' + qty + ' pcs ' + jenis.toLowerCase() + ' dari ' + GK.rakLengkap(rak_id).label + ' \u00b7 L' + lvNum);
  $('#keluarQty').value = 1;
  $('#keluarAlasan').value = '';
  $('#keluarProduk').value = '';
  $('#keluarProdukInfo').innerHTML = '';
  keluarProdukTerpilih = null;
  isiPilihanLevelKeluar();
  renderKeluar();
}

/* ============================================================
   app.js — bagian 3/3 : Opname, Master Rak, Produk, Laporan,
   Pengaturan, dan pemasangan event
   ============================================================ */

let opnameTerpilih = null;

/* ============================================================
   INTI OPNAME — SATU SUMBER untuk menu biasa DAN menu 3D.
   Semua hitung lewat 2 fungsi ini:
     opnameTambah()  → scan (mode "tambah"), +1 setiap scan
     opnameSet()     → manual, set jumlah fisik
   Dipakai app.js (menu) DAN scene3d-ops.js (3D) supaya angka
   di kedua tampilan dijamin sama.
   ============================================================ */

/* posisi sistem untuk satu (rak, produk, level, kotak).
   Sumber tunggal = GK.posisiDiRak, sama dengan yang dilihat menu. */
function opnamePosisi(rakId, pid, lv, sl) {
  return GK.posisiDiRak(rakId).find(p =>
    p.produk_id === pid && Number(p.level) === Number(lv || 0) && (p.slot || '') === (sl || ''));
}

/* rekaman opname untuk satu (rak, produk, level, kotak) */
function opnameCari(rakId, pid, lv, sl, sesiId) {
  const id = sesiId || opnameTerpilih;
  if (!id) return null;
  return GK.opnameItem(id).find(x =>
    x.rak_id === rakId && x.produk_id === pid &&
    Number(x.level) === Number(lv || 0) && (x.slot || '') === (sl || '')) || null;
}

/* level yang sedang dihitung user. '' = semua level (otomatis pilih yang
   belum penuh). Angka = hanya level itu yang boleh disentuh.
   Sumber: #opnameLevel di menu, #s3dOmLevel di 3D (lihat opnameLevelAktif). */
function opnameLevelAktif() {
  const el = document.getElementById('opnameLevel') || document.getElementById('s3dOmLevel');
  const v = el ? el.value : '';
  return (v === '' || v === null || v === undefined) ? '' : Number(v);
}

/* posisi yang dipakai untuk satu produk di rak tsb.
   Kalau produk ada di >1 level/kotak → yang BELUM PENUH dulu
   (level terendah). Ini yang membuat scan "otomatis terhitung"
   benar: user tidak perlu memilih level, sistem memakai slot
   yang memang masih kurang.
   Kalau levelDipilih diisi, HANYA posisi di level itu yang dipertimbangkan. */
function opnamePilihPosisi(rakId, pid, sesiId, levelDipilih) {
  let pos = GK.posisiDiRak(rakId).filter(p => p.produk_id === pid && Number(p.qty) > 0);
  if (levelDipilih !== '' && levelDipilih !== null && levelDipilih !== undefined) {
    pos = pos.filter(p => Number(p.level) === Number(levelDipilih));
  }
  if (!pos.length) return null;
  const urut = pos.slice().sort((a, b) =>
    Number(a.level) - Number(b.level) || String(a.slot || '').localeCompare(String(b.slot || '')));
  /* pakai yang belum penuh dulu; kalau semua penuh, pakai yang pertama */
  for (const p of urut) {
    const rec = opnameCari(rakId, pid, p.level, p.slot, sesiId);
    const fisik = rec ? Number(rec.qty_fisik) : 0;
    if (Number(p.qty) > fisik) return p;
  }
  return urut[0];
}

/* +1 satu barang (mode scan). lv/sl opsional — kalau tidak diberi,
   dipakai posisi yang belum penuh. Mengembalikan {item, baru, sistem, pos}.
   Kalau level BENAR-BENAR dipilih user (bukan auto) dan produk tidak ada di
   level itu → `tidakAdaDiLevel: true` dan TIDAK ada rekaman yang dibuat.
   Menulis rekaman "tidak terdaftar" justru mengarang data. */
function opnameTambah(rakId, pid, lv, sl, sesiId) {
  const id = sesiId || opnameTerpilih;
  if (!id) { toast('⚠️ Belum ada sesi opname'); return null; }
  const adaLevel = (lv !== undefined && lv !== null && lv !== '');
  let pos = adaLevel
    ? GK.posisiDiRak(rakId).find(p => p.produk_id === pid &&
        Number(p.level) === Number(lv) && (p.slot || '') === (sl || ''))
    : null;
  if (!pos && adaLevel) {
    /* Barang bisa ada di KOTAK pada level itu (slot ≠ ''). Coba lagi di
       level yang sama; kalau memang tidak ada → laporkan, jangan karang. */
    pos = opnamePilihPosisi(rakId, pid, id, lv);
    if (!pos) {
      return { item: null, baru: false, sistem: 0, pos: null, adaDiRak: false, tidakAdaDiLevel: true };
    }
  }
  if (!pos) pos = opnamePilihPosisi(rakId, pid, id, '');
  const adaDiRak = !!pos;
  const p = pos || { level: 0, slot: '' };
  const r = GK.opnameItemTambahSatu(
    id, pid, rakId, adaDiRak ? Number(pos.qty) : 0,
    adaDiRak ? '' : 'Barang tidak terdaftar di rak ini',
    adaDiRak ? (Number(pos.level) || 0) : 0, adaDiRak ? (pos.slot || '') : ''
  );
  /* Penjaga lokasi di store bisa menolak — 반드시 ditampilkan, bukan
     diam-diam diabaikan (duluuser mengira barangnya gagal scan). */
  if (r && r.ok === false) { toast(r.pesan); return { item: null, baru: false, sistem: 0, pos: null, adaDiRak: false, ditolak: true }; }
  return { item: r.item, baru: r.baru, sistem: adaDiRak ? Number(pos.qty) : 0, pos: p, adaDiRak };
}

/* set jumlah fisik (mode manual). Mengembalikan {item, sistem}. */
function opnameSet(rakId, pid, lv, sl, fisik, sesiId) {
  const id = sesiId || opnameTerpilih;
  if (!id) { toast('⚠️ Belum ada sesi opname'); return null; }
  const pos = opnamePosisi(rakId, pid, lv, sl);
  const sistem = pos ? Number(pos.qty) : 0;
  const r = GK.opnameItemSet(id, pid, rakId, sistem, Number(fisik) || 0, '',
    Number(lv) || 0, sl || '');
  if (r && r.ok === false) { toast(r.pesan); return { item: null, sistem: 0, ditolak: true }; }
  return { item: r.item, sistem };
}

/* Isi dropdown level sesuai rak yang dipilih.
   Ada level kosong pun tetap ditampilkan (kadang level sengaja dikosongkan
   lalu sedang diisi) — user butuh tahu bisa memilihnya. */
function isiPilihanLevelOpname() {
  const sel = $('#opnameLevel');
  if (!sel) return;
  const rak_id = $('#opnameRak').value;
  const lvPilih = opnameLevelAktif();
  const rak = rak_id ? GK.rakLengkap(rak_id).rak : null;
  const n = rak ? (Number(rak.level_count) || 1) : 1;
  let out = '<option value="">Semua level (otomatis)</option>';
  for (let i = 1; i <= n; i++) {
    const isi = GK.posisiDiRak(rak_id).filter(p => Number(p.level) === i && Number(p.qty) > 0)
      .reduce((s, p) => s + Number(p.qty), 0);
    out += `<option value="${i}">Level ${i}${isi ? ` · ${isi} pcs` : ' · kosong'}</option>`;
  }
  sel.innerHTML = out;
  /* pertahankan pilihan user kalau level itu masih ada */
  if (lvPilih !== '' && lvPilih <= n) sel.value = String(lvPilih);
}

/* saat level diganti: daftar + ringkasan ikut berubah */
function gantiLevelOpname() {
  const lv = opnameLevelAktif();
  const hint = $('#hintLevelOpname');
  if (hint) {
    hint.innerText = lv === ''
      ? 'Kosongkan untuk menghitung semua level — scan otomatis ke level yang belum penuh.'
      : `Hanya L${lv} yang dihitung. Scan barang yang tidak ada di L${lv} akan dilewati, ` +
        'bukan dicatat sebagai barang asing.';
  }
  renderHitung();
  tampilkanRingkasOpname();
  const inp = $('#opnameScanBarang');
  if (inp) inp.focus();
}

/* ---------- OPNAME ---------- */
/* Jembatan 3D -> menu: buka layar Hitung yang SUDAH terarah ke satu rak.
   Dipanggil dari scene3d-ops.js saat user menekan "Layar Hitung".
   Memakai fungsi menu yang sama (bukaKerjaOpname + renderHitung) supaya
   tidak ada implementasi hitung yang terpisah. */
function bukaHitungRak(opnameId, rakId) {
  pindahPage('opname');
  if (!opnameId) return false;
  bukaKerjaOpname(opnameId);
  const sel = document.getElementById('opnameRak');
  if (sel && rakId) {
    /* bukaKerjaOpname sudah mengunci dropdown ke cakupan sesi — jangan
       timpa (dulu tombol "Layar Hitung" dari 3D memaksa rak lain masuk). */
    let boleh = true;
    const o = GK.opnameList().find(x => x.id === opnameId);
    const cak = o ? cakupanSesi(o) : null;
    if (cak) {
      if (cak.tipe === 'rak') boleh = (rakId === cak.id);
      else {
        const r = GK.rakListLokasi(o.lokasi_id).find(x => x.id === rakId);
        boleh = !!r && r.zona_id === cak.id;
      }
      if (!boleh) toast('⚠️ Rak ini di luar cakupan sesi (' + (o.cakupan || '') + ') — tetap di rak terkunci');
    }
    if (boleh) {
      sel.value = rakId;
      if (sel.dispatchEvent) sel.dispatchEvent(new Event('change'));
    }
  }
  renderHitung();
  return true;
}

function renderOpname() {
  /* WAJIB per lokasi. Dulu semua sesi (lokasi A + B) ditampilkan bersama,
     padahal setiap sesi milik satu lokasi. Karena kedua lokasi user sama-sama
     bernama "KWSN · Mega Mas", hasilnya terlihat seperti satu opname ada di
     dua lokasi sekaligus — persis keluhan user. */
  const lokId = GK.getLokasiAktif();
  const semua = GK.opnameList();
  const list = GK.opnameList(lokId);
  const lain = semua.filter(o => (o.lokasi_id || '') !== lokId);
  const aktif = list.filter(o => o.status === 'Berjalan');

  $('#opnameAktif').innerHTML = aktif.length
    ? aktif.map(o => {
        const lok = GK.lokasiList().find(l => l.id === o.lokasi_id);
        const jml = GK.opnameItem(o.id).length;
        return `<div class="item">
          <div class="item-top">
            <div class="item-judul">${esc(o.kode)}</div>
            <span class="badge badge-kuning">Berjalan</span>
          </div>
          <div class="item-sub">${esc(lok ? lok.kode + ' · ' + lok.nama : '?')} · ${esc(o.cakupan || 'Semua')} · ${jml} item dihitung</div>
          <button class="btn-mini" style="margin-top:8px" onclick="bukaKerjaOpname('${o.id}')">▶ Lanjut Hitung</button>
          <button class="btn-mini" style="margin-top:8px" onclick="cetakLaporanOpname('${o.id}')">🖨 Cetak</button>
          <button class="btn-mini" style="margin-top:8px;background:#fee2e2;color:#b91c1c" onclick="tutupOpname('${o.id}')">✓ Tutup Sesi</button>
        </div>`;
      }).join('')
    : '<div class="empty">Tidak ada sesi berjalan.</div>';

  const riw = list.filter(o => o.status === 'Selesai').slice(0, 8);
  $('#opnameRiwayat').innerHTML = riw.length
    ? riw.map(o => {
        const lok = GK.lokasiList().find(l => l.id === o.lokasi_id);
        const its = GK.opnameItem(o.id);
        const sel = its.filter(x => x.selisih !== 0).length;
        return `<div class="item">
          <div class="item-top">
            <div class="item-judul">${esc(o.kode)}</div>
            <span class="badge ${sel ? 'badge-merah' : 'badge-hijau'}">${sel ? sel + ' selisih' : 'Cocok'}</span>
          </div>
          <div class="item-sub">${esc(lok ? lok.kode : '?')} · ${its.length} item · ${new Date(o.selesai).toLocaleDateString('id-ID')}</div>
          <button class="btn-mini" style="margin-top:8px" onclick="lihatOpname('${o.id}')">Lihat Detail</button>
          <button class="btn-mini" style="margin-top:8px" onclick="cetakLaporanOpname('${o.id}')">🖨 Cetak</button>
        </div>`;
      }).join('')
    : '<div class="empty">Belum ada sesi selesai.</div>';

  /* Sesi lokasi lain sengaja disembunyikan, tapi TIDAK hilang — kalau user
    (session) tidak tahu Gujarat ada sesi di lokasi lain, dia mengira sesinya
     hilang. */
  const elNote = $('#opnameCatatanLokasi');
  if (elNote) {
    elNote.style.display = lain.length ? '' : 'none';
    elNote.innerHTML = lain.length
      ? 'ℹ️ Ada <b>' + lain.length + '</b> sesi opname di lokasi lain — tidak ditampilkan di sini. ' +
        'Setiap sesi hanya berlaku untuk satu lokasi.'
      : '';
  }

  /* Cakupan sesi baru: Semua / satu zona / satu rak / satu level (lokasi aktif). */
  const selCak = $('#opnameCakupan'), selZ = $('#opnameCakupanZona'),
        selR = $('#opnameCakupanRak'), selL = $('#opnameCakupanLevel');
  if (selCak && selZ && selR && selL) {
    const zs = GK.zonaList(lokId);
    selZ.innerHTML = zs.length ? zs.map(z => `<option value="${z.id}">${esc(z.kode)} · ${esc(z.nama)}</option>`).join('')
      : '<option value="">— buat zona dulu —</option>';
    const rks = semuaRak(lokId);
    selR.innerHTML = rks.length ? rks.map(r => `<option value="${r.id}">${esc(r.label)}</option>`).join('')
      : '<option value="">— belum ada rak —</option>';
    const isiLevelCak = () => {
      const r = (GK.rakListLokasi(lokId) || []).find(x => x.id === selR.value);
      const n = r ? (Number(r.level_count) || 1) : 1;
      let h = '<option value="0">Semua level</option>';
      for (let i = 1; i <= n; i++) h += `<option value="${i}">Level ${i}</option>`;
      selL.innerHTML = h;
    };
    const aturCak = () => {
      const isRak = selCak.value === 'rak';
      selZ.style.display = selCak.value === 'zona' ? '' : 'none';
      selR.style.display = isRak ? '' : 'none';
      selL.style.display = isRak ? '' : 'none';
      if (isRak) isiLevelCak();
    };
    selCak.onchange = aturCak;
    selR.onchange = isiLevelCak;
    aturCak();
  }
}

function mulaiOpname(zonaId, rakId, level) {
  /* defensif: kalau dipanggil dari handler DOM tanpa argumen, id-nya bisa
     berupa Event. Buang — lebih baik cakupan "Semua" daripada rusak. */
  if (zonaId && typeof zonaId !== 'string') zonaId = '';
  if (rakId && typeof rakId !== 'string') rakId = '';
  const lv = Number(level) || 0;
  const lokId = GK.getLokasiAktif() || (GK.lokasiList()[0] || {}).id;
  if (!lokId) { toast('Buat lokasi dulu di Master Rak'); return; }
  let cakupan = 'Semua', cakupanId = '';
  if (rakId) {
    const r = (GK.rakList() || []).find(x => x.id === rakId);
    const lab = r ? (GK.rakLengkap(rakId).label + ' · ' + r.kode) : rakId;
    cakupan = (lv ? 'Level ' + lv + ' · Rak ' : 'Rak ') + lab; cakupanId = rakId;
  } else if (zonaId) {
    const z = (GK.zonaList(lokId) || []).find(x => x.id === zonaId);
    cakupan = 'Zona ' + (z ? z.kode + ' · ' + z.nama : zonaId); cakupanId = zonaId;
  }
  const o = GK.opnameMulai(lokId, cakupan, '', cakupanId, lv);
  if (o && o.ok === false) { toast('⚠️ ' + (o.pesan || 'Gagal memulai opname')); return; }
  toast('Sesi ' + o.kode + ' dibuat — ' + cakupan);
  bukaKerjaOpname(o.id);
  renderOpname();
  if (typeof Scene3D !== 'undefined' && Scene3D.perbarui) Scene3D.perbarui();
}

function bukaKerjaOpname(id) {
  opnameTerpilih = id;
  const o = GK.opnameList().find(x => x.id === id);
  if (!o) { toast('⚠️ Sesi opname tidak ditemukan'); return; }
  $('#opnameKerja').style.display = 'block';
  $('#opnameKerjaJudul').textContent = 'Hitung — ' + o.kode;
  /* Rak pertama yang BENERAN ada isinya. Kalau tidak, daftar Hitung kosong
     padahal rak ada — user mengira sesi-nya rusak. */
  /* Rak列表 harus dari LOKASI SESI, bukan lokasi aktif. Kalau user membuka
     sesi lama saat lokasi aktif sudahberganti, dia akan menghitung rak
     lokasi yang salah ke dalam sesi ini. Lokasi aktif ikut dikejar supaya
     semua yang tampil (rak, denah, 3D) konsisten dengan sesi. */
  if (o.lokasi_id && o.lokasi_id !== GK.getLokasiAktif()) {
    GK.setLokasiAktif(o.lokasi_id);
    segarkanLokasiPill && segarkanLokasiPill();
    toast('⇄ Lokasi aktif diganti ke lokasi sesi ' + o.kode);
  }
  const lokSesi = o.lokasi_id || GK.getLokasiAktif();
  isiPilihanRak($('#opnameRak'), null, lokSesi);
  const adaIsi = Array.from($('#opnameRak').options).find(o2 =>
    GK.posisiDiRak(o2.value).some(p => Number(p.qty) > 0));
  if (adaIsi) $('#opnameRak').value = adaIsi.value;
  /* mode ikut sesi yang disimpan, default scan */
  const radioTambah = document.querySelector('input[name="modeOpname"][value="tambah"]');
  if (radioTambah) radioTambah.checked = true;
  gantiModeOpname(true);
  /* kalau sesi bercakupan rak tertentu → langsung arahkan ke rak itu */
  const rSesi = (GK.rakListLokasi ? GK.rakListLokasi(lokSesi) : [])
    .find(r => r.id === o.cakupan_id);
  if (rSesi && Array.from($('#opnameRak').options).some(x => x.value === rSesi.id)) {
    $('#opnameRak').value = rSesi.id;
  }
  isiPilihanLevelOpname();
  gantiLevelOpname();
  /* KUNCI CAKUPAN: sesi rak/level → dropdown dikunci; sesi zona → opsi
     luar zona dibuang. Sesi "Semua" → kunci dibuka lagi (bekas sesi lama).
     Wajib sesudah isiPilihanLevelOpname (opsi level baru ada). */
  kunciCakupanOpname(o);
  renderHitung();
  setTimeout(() => { const el = $('#opnameScanBarang'); if (el) el.focus(); }, 300);
}

/* Kunci dropdown rak layar Hitung ke cakupan sesi (o = sesi opname).
   Dipakai bukaKerjaOpname + scan QR rak (menolak rak luar cakupan). */
function cakupanSesi(o) {
  if (!o || !o.cakupan_id) return null;
  const raks = GK.rakListLokasi ? GK.rakListLokasi(o.lokasi_id) : [];
  if (raks.some(r => r.id === o.cakupan_id))
    return { tipe: 'rak', id: o.cakupan_id, level: Number(o.cakupan_level) || 0 };
  return { tipe: 'zona', id: o.cakupan_id, level: 0 };
}
function kunciCakupanOpname(o) {
  const sel = $('#opnameRak');
  if (!sel) return;
  const cak = cakupanSesi(o);
  const selLv = $('#opnameLevel');
  sel.disabled = false;
  if (selLv) selLv.disabled = false;
  if (!cak) return;
  if (cak.tipe === 'rak') {
    if (Array.from(sel.options).some(x => x.value === cak.id)) sel.value = cak.id;
    sel.disabled = true;
    /* sesi per level → kunci levelnya juga (opsi sudah diisi per rak). */
    if (cak.level && selLv) {
      if (Array.from(selLv.options).some(x => Number(x.value) === cak.level)) selLv.value = String(cak.level);
      selLv.disabled = true;
      if (typeof gantiLevelOpname === 'function') gantiLevelOpname();
    }
  } else {
    const raks = GK.rakListLokasi(o.lokasi_id);
    Array.from(sel.options).forEach(op => {
      const r = raks.find(x => x.id === op.value);
      if (r && r.zona_id !== cak.id) op.remove();
    });
  }
}

/* Saat dock scan memanggil: buka sesi yang sedang berjalan supaya kolom
   scan opname benar-benar siap (tidak terkunci di panel tersembunyi). */
function siapkanOpnameUntukScan() {
  if (opnameTerpilih && $('#opnameKerja').style.display !== 'none') return true;
  const berjalan = GK.opnameList().filter(o => o.status === 'Berjalan')[0];
  if (!berjalan) {
    toast('Belum ada sesi opname. Buat dulu di halaman ini.');
    return false;
  }
  pindahPage('opname');
  bukaKerjaOpname(berjalan.id);
  return true;
}

/* posisi yang tampil di layar Hitung. Kalau user memilih satu level,
   layar hanya menunjukkan level itu — supaya yang dihitung dan yang
   terlihat selalu sama (tidak ada baris tersembunyi yang tak pernah diisi). */
function opnamePosisiTampil(rakId) {
  const pos = GK.posisiDiRak(rakId).filter(p => Number(p.qty) > 0);
  const lv = opnameLevelAktif();
  return lv === '' ? pos : pos.filter(p => Number(p.level) === lv);
}

function renderHitung() {
  const rak_id = $('#opnameRak').value;
  if (!rak_id) { $('#opnameDaftar').innerHTML = '<div class="empty">Pilih rak dulu.</div>'; return; }
  const lvPilih = opnameLevelAktif();
  const pos = opnamePosisiTampil(rak_id);
  if (!pos.length) {
    $('#opnameDaftar').innerHTML = lvPilih === ''
      ? '<div class="empty">Rak ini kosong.</div>'
      : `<div class="empty">Tidak ada barang di <b>L${lvPilih}</b> rak ini.<br>Pilih level lain.</div>`;
    return;
  }

  const sudah = GK.opnameItem(opnameTerpilih).filter(x => x.rak_id === rak_id);
  /* dikelompokkan per level (L1 paling bawah) lalu per kotak, persis seperti
     susunan rakfisik — jadi yang menghitung di 3D tidak perlu menebak. */
  const perLevel = {};
  pos.forEach(p => {
    const lv = Number(p.level) || 0, sl = p.slot || '';
    perLevel[lv] = perLevel[lv] || {};
    perLevel[lv][sl] = perLevel[lv][sl] || [];
    perLevel[lv][sl].push(p);
  });

  let html = '';
  Object.keys(perLevel).map(Number).sort((a, b) => a - b).forEach(lv => {
    const totalLv = Object.keys(perLevel[lv]).reduce((s, sl) =>
      s + perLevel[lv][sl].reduce((t, p) => t + Number(p.qty), 0), 0);
    const sudahLv = sudah.filter(s => (Number(s.level) || 0) === lv).length;
    const jmlLv = Object.keys(perLevel[lv]).reduce((s, sl) => s + perLevel[lv][sl].length, 0);
    html += `<div class="lv-kepala ${sudahLv === jmlLv ? 'lengkap' : ''}" data-lv="${lv}">
      <b>L${lv}</b> · ${jmlLv} item · ${totalLv} pcs
      <span class="lv-kepala-status">${sudahLv}/${jmlLv} dihitung</span>
    </div>`;

    Object.keys(perLevel[lv]).sort().forEach(sl => {
      if (sl) html += `<div class="lv-kotak">📦 Kotak ${esc(sl)}</div>`;
      perLevel[lv][sl].forEach(p => {
        const prod = GK.produkList().find(x => x.id === p.produk_id);
        if (!prod) return;
        const s = sl || '';
        /* rekaman opname per (level, kotak) — cocokkan juga, bukan cuma produk */
        const rec = sudah.find(x => x.produk_id === prod.id &&
          (Number(x.level) || 0) === lv && (x.slot || '') === s);
        const fisik = rec ? rec.qty_fisik : '';
        const sel = rec ? Number(rec.qty_fisik) - Number(p.qty) : null;
        const kls = rec ? (sel === 0 ? 'selesai' : 'selisih') : '';
        html += `<div class="hitung-row ${kls}" id="baris-${prod.id}-L${lv}${s ? '-K' + s : ''}">
          <div class="info">
            <div class="item-judul" style="font-size:13px">${esc(prod.nama)}${prod.varian ? ' — ' + esc(prod.varian) : ''}</div>
            <div class="item-sub">
              <span class="lv-tag">L${lv}${s ? '/' + esc(s) : ''}</span>
              <span class="item-sku">${esc(prod.sku)}</span>
              sistem: <b>${p.qty}</b>${rec ? ` · fisik: <b>${rec.qty_fisik}</b>` : ''}
              ${sel !== null && sel !== 0 ? `<span class="selisih-tag" style="color:#b91c1c">(${sel > 0 ? '+' : ''}${sel})</span>` : ''}
              ${sel === 0 ? '<span class="selisih-tag" style="color:#15803d">✓ cocok</span>' : ''}
            </div>
          </div>
          <input type="number" inputmode="numeric" placeholder="fisik" value="${fisik}"
                 data-prod="${prod.id}" data-sistem="${p.qty}" data-rak="${rak_id}"
                 data-level="${lv}" data-slot="${esc(s)}" class="input-fisik">
          ${rec ? `<button class="btn-reset" onclick="resetBarisOpname('${prod.id}',${lv},'${esc(s)}')" title="Hitung ulang">↺</button>` : ''}
        </div>`;
      });
    });
  });
  $('#opnameDaftar').innerHTML = html;

  $$('.input-fisik').forEach(inp => {
    inp.addEventListener('blur', simpanHitung);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); simpanHitung.call(inp); } });
    inp.addEventListener('focus', () => sorotBaris(inp.dataset.prod, inp.dataset.level, inp.dataset.slot));
  });

  // sembunyikan kolom input saat mode scan bertambah
  const mode = modeOpname();
  $$('.hitung-row').forEach(r => {
    const inp = r.querySelector('.input-fisik');
    if (inp) inp.style.display = mode === 'tambah' ? 'none' : '';
  });

  tampilkanRingkasOpname();
}

/* Saat mode diganti. `tanpaRender` HANYA benar kalau literal `true` —
   fungsi ini juga dipakai sebagai listener `change`, jadi argumennya
   Event object yang selalu truthy. Kalau dicek truthy biasa, renderHitung()
   tidak pernah jalan dan kolom input manual tidak pernah muncul. */
function gantiModeOpname(tanpaRender) {
  const lewati = (tanpaRender === true);
  const mode = modeOpname();
  const hint = $('#hintModeOpname');
  if (hint) {
    hint.innerText = mode === 'tambah'
      ? '📷 Scan SKU/barcode satu per satu — jumlah bertambah sendiri, tidak perlu ketik. ' +
        'Kalau satu barang ada di beberapa level, sistem menghitung ke level yang belum penuh.'
      : '⌨️ Isi manual: ketik jumlah fisik per baris lalu Enter. ' +
        'Scan barcode dulu untuk melompat ke baris barang itu.';
  }
  const inp = $('#opnameScanBarang');
  if (inp) inp.placeholder = mode === 'tambah' ? 'Scan SKU / barcode (tiap scan +1)…' : 'Scan SKU / barcode → lalu ketik jumlah…';
  if (!lewati) renderHitung();
  if (inp) inp.focus();
}

/* Baris hitung kini punya suffix level/kotak pada id-nya, jadi pencarian
   tidak boleh pakai getElementById persis — pakai prefix. */
function barisOpname(prodId, level, slot) {
  if (level !== undefined && level !== null && level !== '') {
    const el = document.getElementById('baris-' + prodId + '-L' + level + (slot ? '-K' + slot : ''));
    if (el) return el;
  }
  const all = document.querySelectorAll('[id^="baris-' + prodId + '"]');
  return all[0] || null;
}
function barisOpnameSemua(prodId) {
  return Array.prototype.slice.call(document.querySelectorAll('[id^="baris-' + prodId + '"]'));
}

/* sorot baris yang sedang dihitung (sadar level + kotak) */
function sorotBaris(prodId, level, slot) {
  $$('.hitung-row').forEach(r => r.classList.remove('aktif'));
  const el = barisOpname(prodId, level, slot);
  if (el) {
    el.classList.add('aktif');
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

/* segarkan tampilan 3D (warna kubus ikut hasil hitung) tanpa error
   kalau scene belum dibangun / halaman 3D tidak aktif */
function segarkan3D() {
  if (typeof Scene3D !== 'undefined' && Scene3D.perbarui) {
    try { Scene3D.perbarui(); } catch (e) { /* scene belum siap */ }
  }
}

/* ringkasan berjalan saat opname — per level, sesuai cara kerja rak */
function tampilkanRingkasOpname() {
  const el = document.getElementById('opnameRingkas');
  if (!el || !opnameTerpilih) return;
  const semua = GK.opnameItem(opnameTerpilih);
  const rak_id = $('#opnameRak').value;
  const lvPilih = opnameLevelAktif();
  /* saat satu level dipilih, ringkasan hanya boleh menghitung level itu —
     kalau tidak, angka "1 dari 2" padahal yang di layar cuma 1 baris. */
  const diRak = semua.filter(x => x.rak_id === rak_id &&
    (lvPilih === '' || (Number(x.level) || 0) === lvPilih));
  const cocok = diRak.filter(x => x.selisih === 0).length;
  const beda = diRak.filter(x => x.selisih !== 0).length;
  const pos = opnamePosisiTampil(rak_id);
  const totalSistem = pos.length;

  /* rincian per level supaya staff tahu mana yang belum selesai */
  const perLevel = {};
  pos.forEach(p => {
    const lv = Number(p.level) || 0;
    perLevel[lv] = perLevel[lv] || { total: 0, sudah: 0 };
    perLevel[lv].total++;
  });
  diRak.forEach(x => {
    const lv = Number(x.level) || 0;
    if (!perLevel[lv]) return;
    /* satu rekaman = satu posisi; hitung yang sudah ada salinannya */
    const n = pos.filter(p => (Number(p.level) || 0) === lv &&
      (p.slot || '') === (x.slot || '') && p.produk_id === x.produk_id).length;
    perLevel[lv].sudah += Math.max(1, n);
  });
  const rincian = Object.keys(perLevel).map(Number).sort((a, b) => a - b)
    .map(lv => {
      const s = perLevel[lv];
      const ok = s.total > 0 && s.sudah >= s.total;
      return `<span class="rk-lv ${ok ? 'ok' : ''}">L${lv} ${s.sudah}/${s.total}${ok ? ' ✓' : ''}</span>`;
    }).join(' ');

  el.innerHTML = `📋 Sudah dihitung: <b>${diRak.length}</b> dari ${totalSistem} barang
    &nbsp;·&nbsp; ✅ <b>${cocok}</b> cocok
    ${beda ? `&nbsp;·&nbsp; ⚠️ <b>${beda}</b> selisih` : ''}
    ${rincian ? `<div class="rk-level">${rincian}</div>` : ''}`;
}

/* ==== MODE SCAN ====
   Dua perilaku:
   - "tambah" : tiap scan langsung +1 (seperti kasir)
   - "manual" : scan menyorot baris, staf ketik jumlahnya
   ==================== */
function modeOpname() {
  const r = document.querySelector('input[name="modeOpname"]:checked');
  return r ? r.value : 'tambah';
}

function scanBarangOpname() {
  const inp = $('#opnameScanBarang');
  const kata = inp.value.trim();
  if (!kata) { toast('Scan barcode dulu'); return; }

  const rak_id = $('#opnameRak').value;
  if (!rak_id) { toast('Pilih rak dulu'); inp.value = ''; return; }

  // cari produk: barcode → SKU → nama
  let prod = GK.produkByBarcode(kata);
  if (!prod) {
    const hasil = GK.produkCari(kata);
    prod = hasil.find(p => GK.posisiProduk(p.id).some(x => x.rak_id === rak_id)) || hasil[0];
  }
  if (!prod) {
    toast(`⚠️ Barcode "${kata}" tidak dikenali`);
    inp.value = '';
    tawarkanDaftarkanBarcode(kata);
    return;
  }

  const lvDipilih = opnameLevelAktif();
  const pos = opnamePilihPosisi(rak_id, prod.id, opnameTerpilih, lvDipilih);
  const adaDiRak = !!pos;

  /* User memilih level tertentu (mis. L2) tapi produk ini tidak ada di sana.
     Jangan buat rekaman apa pun — itu akan mengarang data. Cukup tanya. */
  if (lvDipilih !== '' && !adaDiRak) {
    const punya = GK.posisiDiRak(rak_id).filter(x => x.produk_id === prod.id && Number(x.qty) > 0)
      .map(x => Number(x.level))
      .filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b);
    inp.value = '';
    toast(`⚠️ ${prod.varian || prod.nama} tidak ada di L${lvDipilih}` + (punya.length ? ' — ada di L' + punya.join(', L') : ''));
    inp.focus();
    return;
  }

  // === MODE TAMBAH: scan otomatis +1, tanpa ketik jumlah ===
  if (modeOpname() === 'tambah') {
    const r = opnameTambah(rak_id, prod.id, lvDipilih === '' ? null : lvDipilih, '');
    /* ditolak penjaga cakupan/lokasi (pesan sudah di-toast) — jangan sentuh r.item */
    if (!r.item) { inp.value = ''; inp.focus(); return; }
    const sistem = r.sistem;
    const fisikBaru = Number(r.item.qty_fisik);
    const lv = r.pos.level, sl = r.pos.slot || '';
    inp.value = '';

    if (!adaDiRak) {
      // barang tidak ada di rak ini — cek apakah belum punya rak sama sekali
      const punyaRak = GK.posisiProduk(prod.id).filter(x => Number(x.qty) > 0).length > 0;
      if (!punyaRak) { inp.value = ''; tawarkanPetakan(prod); return; }
      if (r.baru) tambahBarisTakTerduga(prod, rak_id, fisikBaru, lv, sl);
      else perbaruiBarisHitung(prod.id, 0, fisikBaru, lv, sl);
      toast(`⚠️ +1 ${prod.nama} (tidak terdaftar di rak ini)`);
      inp.focus();
      tampilkanRingkasOpname();
      return;
    }

    if (r.baru) tambahBarisKeDaftar(prod.id, sistem, fisikBaru, lv, sl);
    else perbaruiBarisHitung(prod.id, sistem, fisikBaru, lv, sl);
    sorotBaris(prod.id, lv, sl);
    const beda = fisikBaru - sistem;
    toast(`✅ ${prod.varian ? prod.varian + ' · ' : ''}L${lv}${sl ? '/' + sl : ''} → ${fisikBaru}${beda !== 0 ? ' (sistem ' + sistem + ')' : ' — cocok'}`);
    tampilkanRingkasOpname();
    segarkan3D();
    inp.focus();
    return;
  }

  // === MODE MANUAL: scan menyorot baris → user ketik jumlah fisik ===
  if (!adaDiRak) {
    const raks = GK.posisiProduk(prod.id).map(x => GK.rakLengkap(x.rak_id).label).join(', ');

    // kalau barang BELUM punya rak sama sekali → tawarkan petakan
    const punyaRak = GK.posisiProduk(prod.id).filter(x => Number(x.qty) > 0).length > 0;
    if (!punyaRak) { inp.value = ''; tawarkanPetakan(prod); return; }

    toast(`⚠️ ${prod.nama} tidak di rak ini${raks ? ' — ada di: ' + raks : ''}`);
    inp.value = '';
    return;
  }
  const lv = pos.level, sl = pos.slot || '';
  sorotBaris(prod.id, lv, sl);
  const inputFisik = document.querySelector(
    `.input-fisik[data-prod="${prod.id}"][data-level="${lv}"][data-slot="${sl}"]`) ||
    document.querySelector(`.input-fisik[data-prod="${prod.id}"]`);
  if (inputFisik) {
    if (modeOpname() !== 'tambah') inputFisik.style.display = '';
    inputFisik.focus(); inputFisik.select();
  }
  inp.value = '';
  toast('📍 ' + prod.nama + (prod.varian ? ' — ' + prod.varian : '') + ` · L${lv}${sl ? '/' + sl : ''}`);
}

/* perbarui satu baris tampilan tanpa render ulang seluruh daftar */
function perbaruiBarisHitung(prodId, sistem, fisik, level, slot) {
  const baris = barisOpname(prodId, level, slot);
  if (!baris) { tambahBarisKeDaftar(prodId, sistem, fisik, level, slot); return; }
  const sel = fisik - sistem;
  baris.classList.remove('aktif', 'selesai', 'selisih');
  baris.classList.add(sel === 0 ? 'selesai' : 'selisih');
  const info = baris.querySelector('.item-sub');
  if (info) {
    const prod = GK.produkList().find(x => x.id === prodId);
    info.innerHTML = `<span class="lv-tag">L${Number(level) || 0}${(slot || '') ? '/' + esc(slot) : ''}</span>
      <span class="item-sku">${esc(prod ? prod.sku : '')}</span>
      sistem: <b>${sistem}</b> · fisik: <b>${fisik}</b>
      ${sel !== 0 ? `<span class="selisih-tag" style="color:#b91c1c">(${sel > 0 ? '+' : ''}${sel})</span>`
                  : '<span class="selisih-tag" style="color:#15803d">✓ cocok</span>'}`;
  }
  const inp = baris.querySelector('.input-fisik');
  if (inp) inp.value = fisik;
  segarkanKepalaLevel();
}

/* tambahkan baris barang yang tidak terdaftar di rak ini */
function tambahBarisTakTerduga(prod, rak_id, fisik, level, slot) {
  const wadah = $('#opnameDaftar');
  const lv = Number(level) || 0, sl = slot || '';
  if (barisOpname(prod.id, lv, sl)) {
    perbaruiBarisHitung(prod.id, 0, fisik, lv, sl);
    return;
  }
  if (wadah.querySelector('.empty')) wadah.innerHTML = '';
  const div = document.createElement('div');
  div.className = 'hitung-row selisih baris-baru';
  div.id = 'baris-' + prod.id + '-L' + lv + (sl ? '-K' + sl : '');
  div.innerHTML = `
    <div class="info">
      <div class="item-judul" style="font-size:13px">⚠️ ${esc(prod.nama)}${prod.varian ? ' — ' + esc(prod.varian) : ''}</div>
      <div class="item-sub">
        <span class="item-sku">${esc(prod.sku)}</span>
        sistem: <b>0</b> · fisik: <b>${fisik}</b>
        <span class="selisih-tag" style="color:#b45309">(tidak terdaftar di rak ini)</span>
      </div>
    </div>
    <button class="btn-reset" onclick="resetBarisOpname('${prod.id}',${lv},'${esc(sl)}')" title="Hitung ulang">↺</button>`;
  wadah.appendChild(div);
}

/* tambahkan baris baru tanpa render ulang seluruh daftar.
   WAJIB membawa level + kotak, kalau tidak id-nya bentrok dengan
   baris lain milik produk yang sama di level berbeda. */
function tambahBarisKeDaftar(prodId, sistem, fisik, level, slot) {
  const rak_id = $('#opnameRak').value;
  const prod = GK.produkList().find(x => x.id === prodId);
  if (!prod || !rak_id) return;
  const lv = Number(level) || 0, sl = slot || '';
  const wadah = $('#opnameDaftar');
  if (wadah.querySelector('.empty')) wadah.innerHTML = '';
  if (barisOpname(prodId, lv, sl)) return;

  const sel = fisik - sistem;
  const div = document.createElement('div');
  div.className = 'hitung-row ' + (sel === 0 ? 'selesai' : 'selisih') + ' baris-baru';
  div.id = 'baris-' + prodId + '-L' + lv + (sl ? '-K' + sl : '');
  div.innerHTML = `
    <div class="info">
      <div class="item-judul" style="font-size:13px">${esc(prod.nama)}${prod.varian ? ' — ' + esc(prod.varian) : ''}</div>
      <div class="item-sub">
        <span class="lv-tag">L${lv}${sl ? ' / ' + esc(sl) : ''}</span>
        <span class="item-sku">${esc(prod.sku)}</span>
        sistem: <b>${sistem}</b> · fisik: <b>${fisik}</b>
        ${sel !== 0 ? `<span class="selisih-tag" style="color:#b91c1c">(${sel > 0 ? '+' : ''}${sel})</span>`
                    : '<span class="selisih-tag" style="color:#15803d">✓ cocok</span>'}
      </div>
    </div>
    <input type="number" inputmode="numeric" value="${fisik}"
           data-prod="${prodId}" data-sistem="${sistem}" data-rak="${rak_id}"
           data-level="${lv}" data-slot="${esc(sl)}" class="input-fisik" style="display:none">
    <button class="btn-reset" onclick="resetBarisOpname('${prodId}',${lv},'${esc(sl)}')" title="Hitung ulang">↺</button>`;
  wadah.appendChild(div);
  const inp = div.querySelector('.input-fisik');
  if (inp && modeOpname() === 'tambah') inp.style.display = 'none';
}

/* reset satu baris opname */
function resetBarisOpname(prodId, level, slot) {
  const rak_id = $('#opnameRak').value;
  if (!opnameTerpilih || !rak_id) return;
  /* tanpa level/slot (panggilan lama) tetap berlaku untuk semua baris barang tsb */
  const perLevel = (level !== undefined && level !== null && level !== '');
  konfirmasi('Hitung ulang barang ini dari nol?\n\n' + (perLevel
    ? 'Hanya baris L' + level + (slot ? ' / kotak ' + slot : '') + ' yang dihapus.'
    : 'Semua hasil hitung untuk barang ini di rak tersebut dihapus.'), 'Hitung Ulang', function () {
    const lama = GK.opnameItem(opnameTerpilih)
      .filter(x => x.produk_id === prodId && x.rak_id === rak_id &&
        (!perLevel || ((Number(x.level) || 0) === Number(level) && (x.slot || '') === (slot || ''))))
      .map(x => x.id);
    if (lama.length) GK.opnameItemHapus(lama);
    // hapus tampilan barisnya saja (bisa banyak baris: satu per level/kotak)
    barisOpnameSemua(prodId).forEach(function (b) { b.remove(); });
    if (!$('#opnameDaftar').children.length) {
      $('#opnameDaftar').innerHTML = '<div class="empty">Belum ada yang dihitung. Scan barang untuk memulai.</div>';
    }
    tampilkanRingkasOpname();
    toast('↺ Dihitung ulang dari nol');
    const inp = $('#opnameScanBarang');
    if (inp) inp.focus();
  }, 'Hitung ulang');
}

function simpanHitung() {
  const inp = this;
  if (inp.value === '') return;
  if (modeOpname() === 'tambah') return;  // mode scan: angka diisi otomatis
  const fisik = Number(inp.value);
  const prodId = inp.dataset.prod;
  const rakId = inp.dataset.rak;
  const lv = Number(inp.dataset.level) || 0, sl = inp.dataset.slot || '';

  const r = opnameSet(rakId, prodId, lv, sl, fisik);
  if (r.ditolak) return; // pesan sudah di-toast
  const sistem = r.sistem;
  const sel = fisik - sistem;

  // tandai barisnya
  const baris = barisOpname(prodId, lv, sl);
  if (baris) {
    baris.classList.remove('aktif', 'selesai', 'selisih');
    baris.classList.add(sel === 0 ? 'selesai' : 'selisih');
    const info = baris.querySelector('.item-sub');
    if (info) {
      const prod = GK.produkList().find(x => x.id === prodId);
      info.innerHTML = `<span class="lv-tag">L${lv}${sl ? '/' + esc(sl) : ''}</span>
        <span class="item-sku">${esc(prod ? prod.sku : '')}</span>
        sistem: <b>${sistem}</b> · fisik: <b>${fisik}</b>
        ${sel !== 0 ? `<span class="selisih-tag" style="color:#b91c1c">(${sel > 0 ? '+' : ''}${sel})</span>`
                    : '<span class="selisih-tag" style="color:#15803d">✓ cocok</span>'}`;
    }
  }

  toast(sel === 0 ? '✅ Cocok' : `⚠️ Selisih ${sel > 0 ? '+' : ''}${sel}`);
  tampilkanRingkasOpname();
  segarkanKepalaLevel();
  segarkan3D();

  // siap untuk scan berikutnya
  const inpScan = $('#opnameScanBarang');
  if (inpScan) {
    inpScan.value = '';
    inpScan.focus();
  }
}

/* Perbarui angka "n/m dihitung" pada kepala setiap level tanpa
   membangun ulang seluruh daftar (dipakai setelah scan/manual). */
function segarkanKepalaLevel() {
  const rak_id = $('#opnameRak').value;
  if (!rak_id || !opnameTerpilih) return;
  const pos = opnamePosisiTampil(rak_id);
  const sudah = GK.opnameItem(opnameTerpilih).filter(x => x.rak_id === rak_id);
  $$('#opnameDaftar .lv-kepala').forEach(kep => {
    /* baca level dari data-lv, BUKAN dari teks: teks diawali baris baru
       dan spasi template, jadi /^L(\d+)/ tidak pernah cocok. */
    const lv = Number(kep.getAttribute('data-lv'));
    if (isNaN(lv)) return;
    const punyaLv = pos.filter(p => (Number(p.level) || 0) === lv);
    const jml = punyaLv.length;
    /* posisi dianggap "sudah" kalau ada rekaman dengan level yang sama */
    const n = sudah.filter(s => (Number(s.level) || 0) === lv).length;
    const st = kep.querySelector('.lv-kepala-status');
    if (st) st.textContent = `${n}/${jml} dihitung`;
    kep.classList.toggle('lengkap', jml > 0 && n >= jml);
  });
}

function tutupOpname(id) {
  const its = GK.opnameItem(id);
  const sel = its.filter(x => x.selisih !== 0);
  if (sel.length) {
    const daftar = sel.map(x => {
      const p = GK.produkList().find(y => y.id === x.produk_id);
      return `<li>${esc(p ? p.nama + ' ' + (p.varian || '') : '?')} — selisih <b>${x.selisih > 0 ? '+' : ''}${x.selisih}</b></li>`;
    }).join('');
    konfirmasi('Ada ' + sel.length + ' item selisih:\n\n' +
      sel.map(x => {
        const p = GK.produkList().find(y => y.id === x.produk_id);
        return '• ' + (p ? p.nama : '?') + ': ' + (x.selisih > 0 ? '+' : '') + x.selisih;
      }).join('\n') +
      '\n\nTutup sesi sekarang? Selisih akan dicatat ke laporan.',
      'Tutup Sesi Opname', function () { tutupOpnameLanjut(id); }, 'Tutup sesi');
    return;
  }
  tutupOpnameLanjut(id);
}

function tutupOpnameLanjut(id) {
  const r = GK.opnameTutup(id);
  if (r && r.ok === false) { toast('⚠️ ' + (r.pesan || 'Gagal menutup opname')); return; }
  toast('Sesi ditutup');
  $('#opnameKerja').style.display = 'none';
  opnameTerpilih = null;
  renderOpname();
  renderLaporan();
}

function lihatOpname(id) {
  const its = GK.opnameItem(id);
  const sel = its.filter(x => x.selisih !== 0);
  const html = sel.length
    ? '<table style="width:100%;border-collapse:collapse;font-size:13px">' +
      '<tr style="background:#f1f5f9"><th style="text-align:left;padding:6px">Produk</th><th>Sistem</th><th>Fisik</th><th>Selisih</th></tr>' +
      sel.map(x => {
        const p = GK.produkList().find(y => y.id === x.produk_id);
        const warna = x.selisih < 0 ? '#b91c1c' : '#b45309';
        return `<tr><td style="padding:6px;border-bottom:1px solid #eee">${esc(p ? p.nama : '?')}<br><span style="font-size:11px;color:#64748b">${esc(p ? p.sku : '')}</span></td>
          <td style="text-align:center">${x.qty_sistem}</td>
          <td style="text-align:center">${x.qty_fisik}</td>
          <td style="text-align:center;font-weight:700;color:${warna}">${x.selisih > 0 ? '+' : ''}${x.selisih}</td></tr>`;
      }).join('') + '</table>'
    : '<p>Semua item cocok. Tidak ada selisih. 🎉</p>';
  modal('Detail Opname', html);
}

/* ---------- MASTER RAK ---------- */
/* WAJIB di-scope ke halaman yang sedang aktif.
   Dulu selector-nya global ($$('.tab-btn')), jadi memanggil tab di satu
   halaman ikut mematikan tab halaman lain — Master Rak kehilangan tabnya
   begitu saja dan tidak pulih, karena renderRak() tidak me-reset tab.
   Akar masalahnya di sini, bukan di pemanggilnya. */
function pindahTab(tab) {
  const scope = document.querySelector('.page.active') || document;
  scope.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  scope.querySelectorAll('.tab-pane').forEach(p => p.classList.toggle('active', p.id === 'pane-' + tab));
}

function renderRak() {
  const lok = GK.lokasiBoleh();
  const elLok = $('#listLokasi');
  elLok.innerHTML = lok.length ? lok.map(l => {
    const aktif = l.id === GK.getLokasiAktif();
    const jmlZ = GK.zonaList(l.id).length;
    return `<div class="item">
      <div class="item-top">
        <div>
          <div class="item-judul">${esc(l.nama)}</div>
          <div class="item-sub">${esc(l.kode)} · ${jmlZ} zona</div>
        </div>
        ${aktif ? '<span class="badge badge-hijau">Aktif</span>' : ''}
      </div>
      <button class="btn-mini" style="margin-top:8px" onclick="pakaiLokasi('${l.id}')">Gunakan</button>
      <button class="btn-mini" style="margin-top:8px;background:#fee2e2;color:#b91c1c" onclick="hapusLokasi('${l.id}')">Hapus</button>
    </div>`;
  }).join('') : '<div class="empty">Belum ada lokasi.</div>';

  // --- KUNCI KE SATU LOKASI ---
  // Master Rak hanya menampilkan zona & rak dari lokasi yang dipilih.
  // Tidak boleh campur antar cabang, supaya data sistem tidak tertukar.
  // Dropdown di tab Zona = sumber kebenaran; default lokasi aktif.
  const selLok = $('#zonaLokasi');
  const aktif = GK.getLokasiAktif();
  const boleh = GK.lokasiBoleh();
  // kalau dropdown belum ada isinya ATAU nilainya bukan lokasi yang sah,
  // set ke lokasi aktif
  const nilaiSah = selLok && selLok.value && boleh.some(l => l.id === selLok.value);
  if (!nilaiSah) {
    isiPilihanLokasi(selLok, aktif);
  } else if (selLok.options.length !== boleh.length) {
    isiPilihanLokasi(selLok, selLok.value);
  }
  const lokId = (selLok && selLok.value) || aktif || (lok[0] && lok[0].id) || null;

  // zona — HANYA lokasi terpilih
  const zona = lokId ? GK.zonaList(lokId) : [];
  const lokNama = (GK.lokasiList().find(x => x.id === lokId) || {}).kode || '?';
  $('#listZona').innerHTML = zona.length ? zona.map(z => {
    const jmlR = GK.rakList(z.id).length;
    return `<div class="item">
      <div class="item-top">
        <div>
          <div class="item-judul">${esc(z.nama)}</div>
          <div class="item-sub">${esc(lokNama)} · kode ${esc(z.kode)} · ${jmlR} rak</div>
        </div>
      </div>
      <button class="btn-mini" style="margin-top:8px;background:#fee2e2;color:#b91c1c" onclick="hapusZona('${z.id}')">Hapus</button>
    </div>`;
  }).join('') : `<div class="empty">Belum ada zona di <b>${esc(lokNama)}</b>.</div>`;

  // rak — HANYA rak milik zona di lokasi terpilih
  const idZona = zona.map(z => z.id);
  const rak = (GK.rakListLokasi ? GK.rakListLokasi(lokId) : GK.rakList())
    .filter(r => idZona.includes(r.zona_id))
    .map(r => ({ ...r, label: GK.rakLabel(r) }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const lokInfo = $('#rakLokasiInfo');
  if (lokInfo) {
    const l = GK.lokasiList().find(x => x.id === lokId);
    lokInfo.value = l ? `${l.kode} — ${l.nama}` : '(belum ada lokasi)';
  }

  $('#listRak').innerHTML = rak.length ? rak.map(r => {
    const isi = GK.posisiDiRak(r.id).reduce((s, p) => s + Number(p.qty), 0);
    return `<div class="item">
      <div class="item-top">
        <div>
          <div class="item-judul">${esc(r.label)}</div>
          <div class="item-sub">${esc(r.nama)} · ${r.level_count} level · ${isi} pcs${
            (r.rak && r.rak.peran === 'retur') ? ' · <b style="color:#b45309">☯️ RAK KARANTINA</b>' : ''}</div>
        </div>
        <span class="badge badge-biru">QR</span>
      </div>
      <button class="btn-mini" style="margin-top:8px" onclick="qbRak('${r.id}')">🏷 Cetak Label QR</button>
      <button class="btn-mini" style="margin-top:8px;${(r.rak && r.rak.peran === 'retur')
        ? 'background:#fef3c7;color:#92400e' : 'background:#e0f2fe;color:#075985'}"
        onclick="toggleKarantina('${r.id}')">${(r.rak && r.rak.peran === 'retur')
        ? '✅ Karantina — ubah ke normal' : '☯️ Tandai Karantina'}</button>
      <button class="btn-mini" style="margin-top:8px;background:#fee2e2;color:#b91c1c" onclick="hapusRak('${r.id}')">Hapus</button>
    </div>`;
  }).join('') : `<div class="empty">Belum ada rak di <b>${esc(lokNama)}</b>.</div>`;

  isiPilihanZona(null, lokId);
}

/* Tandai / lepaskan peran karantina sebuah rak.
   Rak karantina = tempat barang retur menunggu checked. */
function toggleKarantina(rakId) {
  const sekarang = GK.rakPeran(rakId);
  const jadi = sekarang === 'retur' ? 'gudang' : 'retur';
  const r = GK.rakSetPeran(rakId, jadi);
  if (!r.ok) { toast(r.pesan); return; }
  toast(jadi === 'retur'
    ? GK.rakLengkap(rakId).label + ' sekarang RAK KARANTINA'
    : GK.rakLengkap(rakId).label + ' kembali rak normal');
  renderRak();
  if (typeof Scene3D !== 'undefined' && Scene3D.perbarui) Scene3D.perbarui();
}

/* Dropdown zona untuk form "Tambah Rak" —
   HANYA zona dari lokasi tertentu (default: lokasi terpilih di Master Rak). */
function isiPilihanZona(terpilih, lokasi_id) {
  const sel = $('#rakZona');
  if (!sel) return;
  const lokId = lokasi_id || ($('#zonaLokasi') && $('#zonaLokasi').value) || GK.getLokasiAktif();
  const z = lokId ? GK.zonaList(lokId) : [];
  const kode = (GK.lokasiList().find(l => l.id === lokId) || {}).kode || '?';
  const jaga = terpilih || sel.value;   // pertahankan pilihan user
  sel.innerHTML = z.length ? z.map(x =>
    `<option value="${x.id}">${esc(kode)} · ${esc(x.nama)}</option>`).join('')
    : '<option value="">— buat zona dulu di cabang ini —</option>';
  if (jaga && z.some(x => x.id === jaga)) sel.value = jaga;
}

function pakaiLokasi(id) { GK.setLokasiAktif(id); segarkanLokasiPill(); toast('Lokasi aktif diubah'); renderRak(); }
function hapusLokasi(id) {
  konfirmasi('Hapus lokasi ini beserta zona & rak-nya?\n\nSemua isi di lokasi tersebut ikut hilang.', 'Hapus Lokasi', function () {
    GK.lokasiHapus(id); renderRak(); segarkanLokasiPill();
  }, 'Hapus');
}
function hapusZona(id) {
  konfirmasi('Hapus zona ini beserta rak-nya?\n\nIsi rak di zona ini juga ikut terhapus.', 'Hapus Zona', function () {
    GK.zonaHapus(id); renderRak();
  }, 'Hapus');
}
function hapusRak(id) {
  const lab = GK.rakLengkap(id).label;
  const isi = GK.posisiDiRak(id).reduce((s, p) => s + Number(p.qty), 0);
  konfirmasi('Hapus rak ' + lab + '?\n\n' +
    (isi ? 'Ada ' + isi + ' pcs di dalam rak ini — posisinya ikut terhapus.'
         : 'Rak ini masih kosong.'),
    'Hapus Rak', function () {
      GK.rakHapus(id); renderRak();
    }, 'Hapus');
}

function qbRak(id) {
  const r = GK.rakLengkap(id);
  modal('Label QR — ' + r.label,
    `<div style="text-align:center">
      <div id="qrbox" style="display:inline-block;background:#fff;padding:14px"></div>
      <h3 style="margin:12px 0 4px">${esc(r.label)}</h3>
      <p style="color:#64748b;font-size:13px">${esc(r.rak.nama)}<br>${esc(r.lokasi ? r.lokasi.nama : '')}</p>
      <button class="btn-primary" onclick="window.print()">🖨 Cetak</button>
    </div>`);
  gambarQR($('#qrbox'), r.label);
}

/* QR sederhana (tanpa pustaka luar) — pola kotak */
function gambarQR(el, teks) {
  const n = 21, sel = 7;
  let h = '<table style="border-collapse:collapse">';
  let hash = 0;
  for (let i = 0; i < teks.length; i++) hash = (hash * 31 + teks.charCodeAt(i)) >>> 0;
  for (let y = 0; y < n; y++) {
    h += '<tr>';
    for (let x = 0; x < n; x++) {
      const tepi = (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
      let isi;
      if (tepi) {
        const lx = x % 7, ly = y % 7;
        const dx = x >= n - 7 ? x - (n - 7) : x;
        const dy = y >= n - 7 ? y - (n - 7) : y;
        const px = dx % 7, py = dy % 7;
        const batas = px === 0 || px === 6 || py === 0 || py === 6;
        const tengah = px >= 2 && px <= 4 && py >= 2 && py <= 4;
        isi = batas || tengah;
        if (y >= n - 7 && x < 7) { isi = (lx === 0 || lx === 6 || ly === 0 || ly === 6) || (lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4); }
        if (x >= n - 7 && y < 7) { isi = (px === 0 || px === 6 || py === 0 || py === 6) || (px >= 2 && px <= 4 && py >= 2 && py <= 4); }
        if (x >= n - 7 && y >= n - 7) isi = false;
      } else {
        isi = ((x * 7 + y * 13 + hash) % 3) === 0;
      }
      h += `<td style="width:${sel}px;height:${sel}px;background:${isi ? '#000' : '#fff'};padding:0"></td>`;
    }
    h += '</tr>';
  }
  h += '</table>';
  el.innerHTML = h;
}

/* ---------- PRODUK ---------- */
function renderProduk() {
  /* Tidak mereset tab: pindahTab() sudah di-scope ke halaman aktif, jadi
     tab ini tidak bisa diganggu halaman lain. Kalau di-reset, user yang
     sedang import data sistem kehilangan tempatnya begitu saja. */
  isiPilihanLokasi($('#isLokasi'), GK.getLokasiAktif());
  segarkanInfoLokasiSistem();
  $('#jmlProduk').textContent = GK.produkList().length;
  const kata = ($('#cariProduk').value || '').trim();
  const list = kata ? GK.produkCari(kata) : GK.produkList();
  const lokId = GK.getLokasiAktif();

  // hitung ringkasan data iNOX
  const stokSistem = GK.stokSistemList(lokId);
  const jumlahAda = list.filter(p => GK.stokSistemBySku(p.sku, lokId)).length;

  let html = '';
  if (stokSistem.length) {
    const lokNama = (GK.lokasiList().find(l => l.id === lokId) || {}).kode || 'cabang ini';
    html += `<div class="item" style="background:var(--biru-muda);border-color:var(--biru-terang)">
      <div class="item-sub">
        📦 <b>${lokNama}</b> — <b>${stokSistem.length}</b> produk punya <b>stok sistem</b>.
        ${jumlahAda !== list.length ? `Dari daftar ini: <b>${jumlahAda}</b>.` : ''}
      </div>
    </div>`;
  }

  html += list.length ? list.slice(0, 100).map(p => {
    const stokRak = GK.stokProduk(p.id);
    const pos = GK.posisiProduk(p.id);
    const ss = GK.stokSistemBySku(p.sku, lokId);
    const adaSistem = !!ss;
    const adaRak = stokRak > 0;

    // ==== status keseluruhan ====
    let statusKls = 'badge-abu', statusTeks = 'Belum dipetakan';
    if (adaSistem && adaRak) {
      const sel = stokRak - Number(ss.stok);
      if (sel === 0) { statusKls = 'badge-hijau'; statusTeks = '✓ Cocok'; }
      else if (sel < 0) { statusKls = 'badge-merah'; statusTeks = `Kurang ${Math.abs(sel)}`; }
      else { statusKls = 'badge-kuning'; statusTeks = `Lebih ${sel}`; }
    } else if (adaRak && !adaSistem) {
      statusKls = 'badge-biru'; statusTeks = 'Di rak saja';
    }

    // ==== baris angka: iNOX vs RAK ====
    const barisAngka = `
      <div class="stok-pair">
        <div class="stok-box ${adaSistem ? 'ada' : 'kosong'}">
          <div class="stok-label">Stok Sistem</div>
          <div class="stok-num">${adaSistem ? ss.stok : '—'}</div>
        </div>
        <div class="stok-box ${adaRak ? 'ada' : 'kosong'}">
          <div class="stok-label">Di Rak</div>
          <div class="stok-num">${stokRak}</div>
        </div>
        <div class="stok-box selisih">
          <div class="stok-label">Selisih</div>
          <div class="stok-num" style="color:${adaSistem && adaRak ? (stokRak - Number(ss.stok) === 0 ? '#15803d' : '#b91c1c') : '#94a3b8'}">
            ${adaSistem && adaRak ? ((stokRak - Number(ss.stok)) > 0 ? '+' : '') + (stokRak - Number(ss.stok)) : '—'}
          </div>
        </div>
      </div>`;

    return `<div class="item">
      <div class="item-top">
        <div style="flex:1;min-width:0">
          <div class="item-judul">${esc(p.nama)}${p.varian ? ' — ' + esc(p.varian) : ''}</div>
          <div class="item-sub"><span class="item-sku">${esc(p.sku)}</span> · ${esc(p.kategori || '')}</div>
        </div>
        <span class="badge ${statusKls}">${statusTeks}</span>
      </div>
      ${barisAngka}
      ${pos.length ? `<div class="item-sub" style="margin-top:6px;font-size:11px">
        📍 ${pos.map(x => esc(GK.rakLengkap(x.rak_id).label) + ' (' + x.qty + ')').join(' · ')}
      </div>` : ''}
      ${(() => {
        const bc = GK.barcodeList(p);
        if (!bc.length) return '';
        return `<div class="item-sub" style="margin-top:6px;font-size:11px;display:flex;flex-wrap:wrap;gap:4px">
          ${bc.slice(0, 4).map(b =>
            `<span class="badge badge-abu" style="font-size:10px">${esc(b.kode)}${b.sumber !== 'internal' ? ' · ' + esc(b.sumber) : ''}</span>`
          ).join('')}
          ${bc.length > 4 ? `<span class="badge badge-abu" style="font-size:10px">+${bc.length - 4} lagi</span>` : ''}
        </div>`;
      })()}
      <button class="btn-mini" style="margin-top:8px" onclick="aturPosisi('${p.id}')">📍 Atur Posisi Rak</button>
      <button class="btn-mini" style="margin-top:8px" onclick="kelolaBarcode('${p.id}')">🏷 Barcode (${GK.barcodeList(p).length})</button>
      <button class="btn-mini" style="margin-top:8px;background:#fee2e2;color:#b91c1c" onclick="hapusProduk('${p.id}')">Hapus</button>
    </div>`;
  }).join('') : '<div class="empty">Belum ada produk.</div>';

  $('#listProduk').innerHTML = html;
}

function hapusProduk(id) {
  const p = GK.produkList().find(x => x.id === id) || {};
  konfirmasi('Hapus produk ini?\n\n' + (p.sku ? p.sku + ' — ' + (p.nama || '') + '\n' : '') +
    'Semua posisinya di rak ikut terhapus.', 'Hapus Produk', function () {
      const r = GK.produkHapus(id);
      if (!r.ok) { toast('⚠️ ' + r.pesan); return; }
      renderProduk();
    }, 'Hapus');
}

function hapusSemuaProduk() {
  const n = GK.produkList().length;
  if (!n) { toast('Belum ada produk'); return; }
  konfirmasi('HAPUS SEMUA ' + n + ' PRODUK?\n\nBiasanya dipakai untuk membatalkan hasil impor yang salah file.\nPosisi rak ikut dibersihkan. Riwayat mutasi/opname tetap tersimpan.\nBackup otomatis dibuat dulu.', 'Hapus Semua Produk', function () {
    const r = GK.produkHapusSemua();
    if (!r.ok) { toast('⚠️ ' + r.pesan); return; }
    toast(`🗑 ${r.dihapus} produk dihapus`);
    renderProduk(); renderBeranda();
  }, 'Hapus Semua');
}

/* ============================================================
   BARCODE ASING — daftarkan tanpa menyentuh CSV
   Dipanggil saat scan menghasilkan kode yang belum dikenal.
   Pengguna cukup pilih produknya, barcode tersimpan otomatis.
   ============================================================ */
function tawarkanDaftarkanBarcode(kode, setelahSimpan) {
  const k = String(kode || '').trim();
  if (!k) return;

  // kalau ternyata sudah terdaftar (mis. baru saja ditambah), langsung lanjut
  const sudah = GK.produkByBarcode(k);
  if (sudah) { toast('Barcode milik ' + sudah.sku); if (setelahSimpan) setelahSimpan(sudah); return; }

  const semua = GK.produkList();
  const opsi = semua.slice(0, 300).map(p =>
    `<option value="${p.id}">${esc(p.sku)} — ${esc(p.nama)}${p.varian ? ' ' + esc(p.varian) : ''}</option>`
  ).join('');

  modal('🏷 Barcode belum terdaftar', `
    <div class="item" style="background:#fef3c7;border:1px solid #fcd34d;margin-bottom:12px">
      <div class="item-sub">
        Barcode <b style="font-family:monospace;font-size:14px">${esc(k)}</b> belum ada di sistem.
        Pilih produk pemiliknya — barcode langsung tersimpan, tidak perlu isi CSV.
      </div>
    </div>

    <label>Cari produk</label>
    <input type="text" id="bcaCari" placeholder="Ketik SKU / nama produk…" autocomplete="off">

    <label style="margin-top:8px">Produk</label>
    <select id="bcaProduk" size="6" style="height:auto">${opsi || '<option value="">— belum ada produk —</option>'}</select>

    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
      <label style="flex:1;min-width:120px;margin:0">Sumber
        <select id="bcaSumber">
          ${GK.SUMBER_BARCODE.map(s => `<option value="${s}" ${s === 'supplier' ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
      </label>
      <label style="flex:1;min-width:120px;margin:0">Catatan
        <input type="text" id="bcaKet" placeholder="mis. nama supplier">
      </label>
    </div>

    <button class="btn-primary" style="margin-top:12px" id="bcaSimpan">
      ✔ Daftarkan ke Produk Ini
    </button>
    <button class="btn-outline" style="margin-top:8px" id="bcaBaru">
      ➕ Produk Baru dari Barcode Ini
    </button>
  `);

  // pasang aksi & pencarian (hindari onclick dengan string berkutip)
  setTimeout(() => {
    const bSimpan = document.querySelector('#bcaSimpan');
    if (bSimpan) bSimpan.addEventListener('click', () => simpanBarcodeAsing(k, !!setelahSimpan));
    const bBaru = document.querySelector('#bcaBaru');
    if (bBaru) bBaru.addEventListener('click', () => buatProdukBaruDariBarcode(k));

    const cari = document.querySelector('#bcaCari');
    const sel = document.querySelector('#bcaProduk');
    if (!cari || !sel) return;
    cari.focus();
    const asli = Array.from(sel.options).map(o => ({ v: o.value, t: o.text }));
    cari.addEventListener('input', () => {
      const q = cari.value.toLowerCase().trim();
      const hasil = q ? asli.filter(o => o.t.toLowerCase().includes(q)) : asli;
      sel.innerHTML = hasil.map(o => `<option value="${o.v}">${esc(o.t)}</option>`).join('')
        || '<option value="">— tidak ada yang cocok —</option>';
    });
    cari.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); simpanBarcodeAsing(k, !!setelahSimpan); }
    });
  }, 150);
}

function simpanBarcodeAsing(kode, setelahSimpan) {
  const sel = document.querySelector('#bcaProduk');
  const id = sel ? sel.value : '';
  if (!id) { toast('Pilih produk dulu'); return; }
  const sumber = (document.querySelector('#bcaSumber') || {}).value || 'supplier';
  const ket = (document.querySelector('#bcaKet') || {}).value || '';

  const r = GK.barcodeTambah(id, kode, sumber, ket);
  if (!r.ok) { toast('⚠️ ' + r.pesan); return; }

  const p = GK.produkList().find(x => x.id === id);
  toast(`✅ ${kode} → ${p ? p.sku : ''}`);
  tutupModal();
  renderProduk();
  if (setelahSimpan) {
    const prod = GK.produkByBarcode(kode);
    if (prod && typeof setelahSimpan === 'function') setelahSimpan(prod);
  }
}

/* bikin produk baru sekaligus tempel barcodenya */
function buatProdukBaruDariBarcode(kode) {
  modal('Produk Baru', `
    <div class="item-sub" style="margin-bottom:10px">
      Barcode <b style="font-family:monospace">${esc(kode)}</b> akan langsung ditautkan.
    </div>
    <label>SKU</label>
    <input type="text" id="npSku" placeholder="mis. INX1400" autocomplete="off">
    <label>Nama Produk</label>
    <input type="text" id="npNama" placeholder="mis. Lcd iPhone 12" autocomplete="off">
    <label>Varian (opsional)</label>
    <input type="text" id="npVarian" placeholder="mis. BPE Black">
    <label>Kategori</label>
    <input type="text" id="npKategori" value="SPAREPART">
    <label style="margin-top:8px">Sumber barcode</label>
    <select id="npSumber">
      ${GK.SUMBER_BARCODE.map(s => `<option value="${s}" ${s === 'supplier' ? 'selected' : ''}>${s}</option>`).join('')}
    </select>
    <button class="btn-primary" style="margin-top:12px" onclick="simpanProdukBaruBarcode('${esc(kode)}')">Simpan Produk</button>
  `);
  setTimeout(() => { const el = document.querySelector('#npSku'); if (el) el.focus(); }, 150);
}

function simpanProdukBaruBarcode(kode) {
  const sku = (document.querySelector('#npSku') || {}).value.trim();
  const nama = (document.querySelector('#npNama') || {}).value.trim();
  const varian = (document.querySelector('#npVarian') || {}).value.trim();
  const kategori = (document.querySelector('#npKategori') || {}).value.trim();
  const sumber = (document.querySelector('#npSumber') || {}).value || 'supplier';
  if (!sku || !nama) { toast('SKU & nama wajib'); return; }
  if (GK.produkBySku(sku)) { toast('SKU sudah ada'); return; }

  const p = GK.produkTambah(sku, nama, varian, kategori);
  if (p && p.ok === false) { toast('⚠️ ' + (p.pesan || 'Gagal membuat produk')); return; }
  const r = GK.barcodeTambah(p.id, kode, sumber, '');
  toast(r.ok ? `✅ ${sku} dibuat + barcode tertaut` : `Produk dibuat, barcode gagal: ${r.pesan}`);
  tutupModal();
  renderProduk();
}

/* ============================================================
   KELOLA BARCODE PRODUK
   Satu produk boleh punya banyak barcode — dari supplier
   berbeda, tapi masuk ke SKU internal yang sama.
   ============================================================ */
function kelolaBarcode(prodId) {
  const p = GK.produkList().find(x => x.id === prodId);
  if (!p) return;
  const daftar = GK.barcodeList(p);

  // kode barcode bisa berisi karakter khusus — simpan di data-attribute
  const baris = daftar.length ? daftar.map((b, i) => {
    const warna = { internal: 'badge-hijau', supplier: 'badge-biru', kemasan: 'badge-kuning', lain: 'badge-abu' }[b.sumber] || 'badge-abu';
    return `<div class="item" style="margin-bottom:8px">
      <div class="item-top">
        <div style="flex:1;min-width:0">
          <div class="item-judul" style="font-family:monospace;font-size:14px">${esc(b.kode)}</div>
          <div class="item-sub"><span class="badge ${warna}" style="font-size:10px">${esc(b.sumber)}</span>${b.ket ? ' · ' + esc(b.ket) : ''}</div>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn-mini" data-bc="${esc(b.kode)}" data-act="lihat">Lihat</button>
        <button class="btn-mini" data-bc="${esc(b.kode)}" data-act="ubah">Ubah</button>
        <button class="btn-mini" style="background:#fee2e2;color:#b91c1c" data-bc="${esc(b.kode)}" data-act="hapus">Hapus</button>
      </div>
    </div>`;
  }).join('') : '<div class="empty">Belum ada barcode.</div>';

  const opsiSumber = GK.SUMBER_BARCODE.map(s =>
    `<option value="${s}" ${s === 'supplier' ? 'selected' : ''}>${s}</option>`).join('');

  modal('🏷 Barcode — ' + p.nama + (p.varian ? ' ' + p.varian : ''), `
    <div class="item-sub" style="margin-bottom:10px">
      SKU: <b>${esc(p.sku)}</b> · ${daftar.length} barcode
    </div>

    <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:10px;margin-bottom:12px">
      <b style="font-size:13px">Tambah barcode</b>
      <div class="item-sub" style="margin:4px 0 8px">
        Scan barcode supplier, atau ketik manual. Boleh barcode apa saja yang menempel di barang ini.
      </div>
      <input type="text" id="bcKode" placeholder="Scan / ketik barcode…" inputmode="numeric" autocomplete="off">
      <label style="margin-top:8px">Sumber</label>
      <select id="bcSumber">${opsiSumber}</select>
      <label style="margin-top:8px">Catatan (opsional)</label>
      <input type="text" id="bcKet" placeholder="mis. nama supplier / nomor box">
      <button class="btn-primary" style="margin-top:10px" onclick="simpanBarcodeBaru('${prodId}')">➕ Tambah Barcode</button>
    </div>

    <b style="font-size:13px">Daftar barcode</b>
    <div style="margin-top:8px">${baris}</div>

    <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">
      <button class="btn-outline" onclick="cetakBarcodeProduk('${prodId}')">🖨 Cetak Semua</button>
      <button class="btn-outline" onclick="cetakBarcodeProduk('${prodId}', true)">🖨 Cetak Internal Saja</button>
    </div>
  `);

  // pasang aksi tombol per barcode (hindari onclick dengan string berkutip)
  setTimeout(() => {
    document.querySelectorAll('#modalBody [data-bc]').forEach(btn => {
      btn.addEventListener('click', () => {
        const kode = btn.getAttribute('data-bc');
        const act = btn.getAttribute('data-act');
        if (act === 'lihat') lihatBarcode(kode);
        else if (act === 'ubah') ubahBarcode(prodId, kode);
        else if (act === 'hapus') hapusBarcodeUI(prodId, kode);
      });
    });

    // fokus & auto-submit saat scan (pemindai biasanya kirim Enter)
    const inp = document.querySelector('#bcKode');
    if (inp) {
      inp.focus();
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); simpanBarcodeBaru(prodId); }
      });
    }
  }, 150);
}

function simpanBarcodeBaru(prodId) {
  const kode = (document.querySelector('#bcKode') || {}).value || '';
  const sumber = (document.querySelector('#bcSumber') || {}).value || 'supplier';
  const ket = (document.querySelector('#bcKet') || {}).value || '';
  if (!kode.trim()) { toast('Isi / scan barcode dulu'); return; }

  const r = GK.barcodeTambah(prodId, kode.trim(), sumber, ket);
  if (!r.ok) { toast('⚠️ ' + r.pesan); return; }
  toast('✅ Barcode ditambahkan');
  kelolaBarcode(prodId);   // render ulang modal
  renderProduk();
}

function hapusBarcodeUI(prodId, kode) {
  konfirmasi(`Hapus barcode ${kode}?`, 'Hapus Barcode', function () {
    GK.barcodeHapus(prodId, kode);
    toast('Barcode dihapus');
    kelolaBarcode(prodId);
    renderProduk();
  }, 'Hapus');
}

function ubahBarcode(prodId, kode) {
  const p = GK.produkList().find(x => x.id === prodId);
  const b = GK.barcodeList(p).find(x => x.kode === kode);
  if (!b) return;
  const opsi = GK.SUMBER_BARCODE.map(s =>
    `<option value="${s}" ${s === b.sumber ? 'selected' : ''}>${s}</option>`).join('');
  modal('Ubah Barcode', `
    <div class="item-sub" style="margin-bottom:10px;font-family:monospace">${esc(b.kode)}</div>
    <label>Sumber</label>
    <select id="bcUbahSumber">${opsi}</select>
    <label>Catatan</label>
    <input type="text" id="bcUbahKet" value="${esc(b.ket || '')}" placeholder="mis. nama supplier">
    <button class="btn-primary" style="margin-top:10px" id="bcUbahSimpan">Simpan</button>
  `);
  setTimeout(() => {
    const btn = document.querySelector('#bcUbahSimpan');
    if (btn) btn.addEventListener('click', () => simpanUbahBarcode(prodId, kode));
  }, 120);
}

function simpanUbahBarcode(prodId, kode) {
  const sumber = (document.querySelector('#bcUbahSumber') || {}).value;
  const ket = (document.querySelector('#bcUbahKet') || {}).value;
  GK.barcodeUbah(prodId, kode, sumber, ket);
  toast('Barcode diperbarui');
  kelolaBarcode(prodId);
}

function lihatBarcode(kode) {
  const bisa = Barcode.bisa(kode);
  modal('Barcode', `
    <div style="text-align:center">
      <div style="font-family:monospace;font-size:16px;margin-bottom:10px">${esc(kode)}</div>
      ${bisa
        ? `<div id="bcCanvasWrap" style="background:#fff;padding:8px;border-radius:8px;display:inline-block"></div>`
        : `<div class="item" style="background:#fee2e2"><div class="item-sub">⚠️ Tidak bisa dibuat barcode (karakter tidak didukung Code128)</div></div>`}
    </div>
  `);
  if (!bisa) return;
  setTimeout(() => {
    const wrap = document.querySelector('#bcCanvasWrap');
    if (!wrap) return;
    const c = document.createElement('canvas');
    Barcode.gambar(c, kode, { tinggi: 80, lebarModul: 2 });
    wrap.appendChild(c);
  }, 120);
}

/* cetak barcode produk — semua barcode atau hanya internal */
function cetakBarcodeProduk(prodId, internalSaja) {
  const p = GK.produkList().find(x => x.id === prodId);
  if (!p) return;
  let list = GK.barcodeList(p);
  if (internalSaja) list = list.filter(b => b.sumber === 'internal');
  if (!list.length) { toast('Tidak ada barcode untuk dicetak'); return; }

  const kartu = list.map(b => {
    if (!Barcode.bisa(b.kode)) return '';
    return `<div class="label">
      ${Barcode.svg(b.kode, { tinggi: 60, lebarModul: 2, margin: 6 })}
      <div class="nm">${esc(p.nama)}${p.varian ? ' ' + esc(p.varian) : ''}</div>
      <div class="sk">${esc(b.sumber)}${b.ket ? ' · ' + esc(b.ket) : ''}</div>
    </div>`;
  }).join('');

  const w = window.open('', '_blank');
  w.document.write(`<!doctype html><html><head><meta charset="utf-8">
    <title>Barcode — ${esc(p.nama)}</title>
    <style>
      body { font-family: system-ui, sans-serif; margin: 10px; }
      .label { display:inline-block; border:1px dashed #ccc; border-radius:6px;
               padding:6px; margin:4px; text-align:center; page-break-inside:avoid; }
      .nm { font-size:10px; font-weight:600; margin-top:3px; max-width:200px;
            overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .sk { font-size:8px; color:#666; }
      @media print { .label { border:none; } }
    </style></head><body>
    ${kartu}
    <script>setTimeout(()=>window.print(),400)<\/script>
    </body></html>`);
  w.document.close();
}

function aturPosisi(id) {
  const p = GK.produkList().find(x => x.id === id);
  if (!p) return;
  const pos = GK.posisiProduk(id);
  const rakOpt = semuaRak().map(r => `<option value="${r.id}">${esc(r.label)} — ${esc(r.nama)}</option>`).join('');
  const daftar = pos.length ? pos.map(x => {
    const r = GK.rakLengkap(x.rak_id);
    return `<div class="item">
      <div class="item-top">
        <div><div class="item-judul">${esc(r.label)}</div><div class="item-sub">Level ${x.level}</div></div>
        <span class="badge badge-biru">${x.qty} pcs</span>
      </div>
      <button class="btn-mini" style="margin-top:8px;background:#fee2e2;color:#b91c1c" onclick="hapusPosisi('${x.id}','${id}')">Hapus</button>
    </div>`;
  }).join('') : '<div class="empty">Belum ditempatkan.</div>';

  modal('Posisi Rak — ' + p.nama,
    `<div style="margin-bottom:14px">${daftar}</div>
     <hr style="border:0;border-top:1px solid #e2e8f0;margin:14px 0">
     <label>Pilih Rak</label>
     <select id="mpRak">${rakOpt || '<option value="">— belum ada rak —</option>'}</select>
     <label>Level</label>
     <input type="number" id="mpLevel" value="1" min="1">
     <label>Jumlah</label>
     <input type="number" id="mpQty" value="1" min="1">
     <button class="btn-primary" onclick="simpanPosisi('${id}')">Tambah / Set Posisi</button>`);
}

function simpanPosisi(prodId) {
  const rak_id = $('#mpRak').value;
  const level = Number($('#mpLevel').value) || 1;
  const qty = Number($('#mpQty').value) || 0;
  if (!rak_id) { toast('Pilih rak'); return; }
  GK.posisiSet(prodId, rak_id, level, qty);
  toast('Posisi disimpan');
  tutupModal();
  renderProduk();
}
function hapusPosisi(posId, prodId) { GK.posisiHapus(posId); tutupModal(); aturPosisi(prodId); renderProduk(); }

/* ---------- LAPORAN ---------- */
function renderLaporan() {
  const r = GK.ringkasan();
  $('#statLaporan').innerHTML = `
    <div class="stat"><div class="stat-num">${r.totalUnit.toLocaleString('id-ID')}</div><div class="stat-label">Total Unit</div></div>
    <div class="stat"><div class="stat-num">${r.skuAdaStok}</div><div class="stat-label">SKU Ada Stok</div></div>
    <div class="stat"><div class="stat-num">${r.rakTerpakai}</div><div class="stat-label">Rak Terisi</div></div>
    <div class="stat"><div class="stat-num">${r.totalSKU}</div><div class="stat-label">Total SKU</div></div>`;

  const sel = GK.laporanSelisih();
  $('#listSelisih').innerHTML = sel.length ? sel.slice(0, 40).map(x => {
    const p = x.produk;
    const warna = x.selisih < 0 ? 'merah' : 'kuning';
    return `<div class="item">
      <div class="item-top">
        <div><div class="item-judul">${esc(p ? p.nama : '?')}${p && p.varian ? ' — ' + esc(p.varian) : ''}</div>
        <div class="item-sub">${esc(x.rak.label)} · sistem ${x.qty_sistem} → fisik ${x.qty_fisik}</div></div>
        <span class="badge badge-${warna}">${x.selisih > 0 ? '+' : ''}${x.selisih}</span>
      </div>
    </div>`;
  }).join('') : '<div class="empty">Tidak ada selisih tercatat. 🎉</div>';

  // isi per rak
  const rak = semuaRak().filter(r => GK.posisiDiRak(r.id).length);
  $('#listIsiRak').innerHTML = rak.length ? rak.map(r => {
    const pos = GK.posisiDiRak(r.id);
    const tot = pos.reduce((s, p) => s + Number(p.qty), 0);
    return `<div class="item">
      <div class="item-top">
        <div class="item-judul">${esc(r.label)}</div>
        <span class="badge badge-biru">${tot} pcs</span>
      </div>
      <div class="item-sub">${pos.length} jenis barang</div>
    </div>`;
  }).join('') : '<div class="empty">Belum ada rak terisi.</div>';
}

function unduhCSV(nama, baris) {
  const isi = baris.map(b => b.map(v => {
    const s = String(v == null ? '' : v);
    return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(';')).join('\n');
  const blob = new Blob(['\ufeff' + isi], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nama;
  a.click();
  toast('File diunduh: ' + nama);
}

function eksporSelisih() {
  const sel = GK.laporanSelisih();
  if (!sel.length) { toast('Tidak ada selisih'); return; }
  unduhCSV('selisih-opname.csv', [
    ['SKU', 'Produk', 'Varian', 'Rak', 'Qty Sistem', 'Qty Fisik', 'Selisih', 'Alasan'],
    ...sel.map(x => [x.produk ? x.produk.sku : '', x.produk ? x.produk.nama : '', x.produk ? x.produk.varian : '', x.rak.label, x.qty_sistem, x.qty_fisik, x.selisih, x.alasan])
  ]);
}

/* ============================================================
   RIAWAT STOK — render + filter + ekspor
   ============================================================ */
function renderRiwayatStok() {
  const lokId = GK.getLokasiAktif();
  const el = $('#listRiwayat');
  const kosong = $('#rhKosong');

  /* isi dropdown produk & rak */
  const selProduk = $('#rhProduk');
  const selRak = $('#rhRak');
  const selTipe = $('#rhTipe');

  selProduk.innerHTML = '<option value="">Semua Produk</option>' +
    GK.produkList().map(p => `<option value="${p.id}">${esc(p.sku)} — ${esc(p.nama)}${p.varian ? ' (' + esc(p.varian) + ')' : ''}</option>`).join('');
  selRak.innerHTML = '<option value="">Semua Rak</option>' +
    (GK.petaRak(lokId) || []).filter(x => !x.kosong).map(x => `<option value="${x.rak.id}">${esc(x.label)}</option>`).join('');
  selTipe.innerHTML = '<option value="">Semua Tipe</option>' +
    ['Masuk','Keluar','Pindah Rak','Rusak','Servis','Retur','Opname','Impor Sistem'].map(t => `<option value="${t}">${esc(t)}</option>`).join('');

  const items = GK.riwayatStok({ lokasi_id: lokId });

  if (!items.length) {
    el.innerHTML = '';
    kosong.style.display = '';
    return;
  }
  kosong.style.display = 'none';

  const html = '<table class="tabel-riwayat">' +
    '<thead><tr>' +
    '<th>Waktu</th><th>Produk</th><th>SKU</th><th>Rak / Lvl / Kotak</th>' +
    '<th>Tipe</th><th>Qty</th><th>Stok Setelah</th><th>Referensi</th><th>Oleh</th>' +
    '</tr></thead><tbody>' +
    items.map(it => {
      const wk = new Date(it.waktu).toLocaleString('id-ID', { dateStyle:'short', timeStyle:'short' });
      const qtyClass = it.qty > 0 ? 'qty-plus' : (it.qty < 0 ? 'qty-minus' : 'qty-zero');
      const qtySign = it.qty > 0 ? '+' : (it.qty < 0 ? '−' : '');
      const tipeClass = 'rh-' + it.tipe.toLowerCase().replace(' ', '-').replace('sistem','');
      const stokSetelah = it.stok_setelah === '-' ? '-' : Number(it.stok_setelah).toLocaleString('id-ID');
      const levelSlot = (it.level ? 'L' + it.level : '') + (it.slot ? ' / K' + it.slot : '');
      const rakDisp = it.rak_label === '-' ? '-' : it.rak_label + (levelSlot ? ' · ' + levelSlot : '');
      const zonaDisp = it.zona_kode === '-' ? '' : '[' + esc(it.zona_kode) + '] ';
      return '<tr>' +
        '<td>' + esc(wk) + '</td>' +
        '<td>' + esc(it.nama) + (it.varian ? '<br><small>' + esc(it.varian) + '</small>' : '') + '</td>' +
        '<td class="rh-sku">' + esc(it.sku) + '</td>' +
        '<td>' + zonaDisp + esc(rakDisp) + '</td>' +
        '<td><span class="rh-badge ' + tipeClass + '">' + esc(it.tipe) + '</span></td>' +
        '<td class="' + qtyClass + '">' + qtySign + Math.abs(it.qty).toLocaleString('id-ID') + ' pcs</td>' +
        '<td>' + esc(stokSetelah) + '</td>' +
        '<td><small>' + esc(it.ref) + '</small><br><small style="color:#64748b">' + esc(it.alasan) + '</small></td>' +
        '<td><small>' + esc(it.oleh) + '</small></td>' +
        '</tr>';
    }).join('') +
    '</tbody></table>';
  el.innerHTML = html;
}

function eksporRiwayatStok() {
  const lokId = GK.getLokasiAktif();
  const items = GK.riwayatStok({ lokasi_id: lokId });
  if (!items.length) { toast('Tidak ada data'); return; }

  const tglDari = $('#rhTglDari').value;
  const tglSampai = $('#rhTglSampai').value;
  const tipe = $('#rhTipe').value;

  let filtered = items;
  if (tglDari) filtered = filtered.filter(i => i.waktu >= tglDari);
  if (tglSampai) filtered = filtered.filter(i => i.waktu <= tglSampai);
  if (tipe) filtered = filtered.filter(i => i.tipe === tipe);

  const baris = [
    ['Waktu', 'SKU', 'Produk', 'Varian', 'Rak', 'Level', 'Kotak', 'Tipe', 'Qty', 'Stok Setelah', 'Referensi', 'Alasan', 'Oleh']
  ];
  filtered.forEach(it => {
    baris.push([
      new Date(it.waktu).toLocaleString('id-ID'),
      it.sku, it.nama, it.varian, it.rak_label, it.level || '', it.slot || '',
      it.tipe, it.qty, it.stok_setelah === '-' ? '-' : it.stok_setelah,
      it.ref, it.alasan, it.oleh
    ]);
  });
  unduhCSV('riwayat-stok.csv', baris);
}

function eksporRiwayatStokExcel() {
  const lokId = GK.getLokasiAktif();
  const items = GK.riwayatStok({ lokasi_id: lokId });
  if (!items.length) { toast('Tidak ada data'); return; }

  const tglDari = $('#rhTglDari').value;
  const tglSampai = $('#rhTglSampai').value;
  const tipe = $('#rhTipe').value;

  let filtered = items;
  if (tglDari) filtered = filtered.filter(i => i.waktu >= tglDari);
  if (tglSampai) filtered = filtered.filter(i => i.waktu <= tglSampai);
  if (tipe) filtered = filtered.filter(i => i.tipe === tipe);

  const baris = [
    ['Waktu', 'SKU', 'Produk', 'Varian', 'Rak', 'Level', 'Kotak', 'Tipe', 'Qty', 'Stok Setelah', 'Referensi', 'Alasan', 'Oleh']
  ];
  filtered.forEach(it => {
    baris.push([
      new Date(it.waktu).toLocaleString('id-ID'),
      it.sku, it.nama, it.varian, it.rak_label, it.level || '', it.slot || '',
      it.tipe, it.qty, it.stok_setelah === '-' ? '-' : it.stok_setelah,
      it.ref, it.alasan, it.oleh
    ]);
  });

  if (typeof XLSX !== 'undefined') {
    const ukuran = XLSX.unduh('riwayat-stok.xlsx', 'Riwayat Stok', baris);
    toast('📊 Excel diunduh (' + Math.round(ukuran / 1024) + ' KB)');
  } else {
    unduhExcel('riwayat-stok.xls', 'Riwayat Stok', baris);
  }
}

function renderRiwayatPerProduk() {
  const lokId = GK.getLokasiAktif();
  const el = $('#listRiwayatProduk');
  const kosong = $('#rpKosong');
  const selProduk = $('#rpProduk');

  /* isi dropdown produk */
  selProduk.innerHTML = '<option value="">— pilih produk —</option>' +
    GK.produkList().map(p => `<option value="${p.id}">${esc(p.sku)} — ${esc(p.nama)}${p.varian ? ' (' + esc(p.varian) + ')' : ''}</option>`).join('');

  /* baca riwayat gabungan */
  const items = GK.riwayatStok({ lokasi_id: lokId });

  /* kelompokkan per produk */
  const perProduk = {};
  items.forEach(it => {
    if (!it.produk_id) return;
    if (!perProduk[it.produk_id]) perProduk[it.produk_id] = [];
    perProduk[it.produk_id].push(it);
  });

  if (!selProduk.value && !items.length) {
    el.innerHTML = '';
    kosong.style.display = '';
    return;
  }

  kosong.style.display = 'none';

  /* render tabel untuk produk yang dipilih, atau daftar produk jika belum pilih */
  if (!selProduk.value) {
    /* daftar produk yang punya riwayat */
    const rows = Object.entries(perProduk).map(([pid, its]) => {
      const produk = GK.produkList().find(x => x.id === pid);
      const totalMasuk = its.filter(i => i.tipe === 'Masuk').reduce((s, i) => s + i.qty, 0);
      const totalKeluar = its.filter(i => i.tipe === 'Keluar' || i.tipe === 'Rusak' || i.tipe === 'Servis' || i.tipe === 'Retur').reduce((s, i) => s + Math.abs(i.qty), 0);
      const terakhir = its[0].waktu;
      return `<div class="item" style="cursor:pointer" onclick="pilihProdukRiwayat('${pid}')">
        <div class="item-top">
          <div class="item-judul">${esc(produk ? produk.nama : '-')}${produk && produk.varian ? ' — ' + esc(produk.varian) : ''}</div>
          <span class="badge badge-biru">${its.length} gerak</span>
        </div>
        <div class="item-sub">
          SKU: ${esc(produk ? produk.sku : '-')} · Masuk +${totalMasuk} · Keluar −${totalKeluar} · Terakhir: ${new Date(terakhir).toLocaleString('id-ID', {dateStyle:'short'})}
        </div>
      </div>`;
    }).join('');
    el.innerHTML = rows || '<div class="empty">Belum ada gerak stok untuk produk apa pun.</div>';
    return;
  }

  /* render detail produk yang dipilih */
  const produk = GK.produkList().find(x => x.id === selProduk.value);
  const its = perProduk[selProduk.value] || [];
  if (!its.length) {
    el.innerHTML = '<div class="empty">Produk ini belum punya gerak stok.</div>';
    return;
  }

  const html = '<table class="tabel-riwayat">' +
    '<thead><tr>' +
    '<th>Waktu</th><th>Rak / Lvl / Kotak</th>' +
    '<th>Tipe</th><th>Qty</th><th>Stok Setelah</th><th>Referensi</th><th>Oleh</th>' +
    '</tr></thead><tbody>' +
    its.map(it => {
      const wk = new Date(it.waktu).toLocaleString('id-ID', { dateStyle:'short', timeStyle:'short' });
      const qtyClass = it.qty > 0 ? 'qty-plus' : (it.qty < 0 ? 'qty-minus' : 'qty-zero');
      const qtySign = it.qty > 0 ? '+' : (it.qty < 0 ? '−' : '');
      const tipeClass = 'rh-' + it.tipe.toLowerCase().replace(' ', '-').replace('sistem','');
      const stokSetelah = it.stok_setelah === '-' ? '-' : Number(it.stok_setelah).toLocaleString('id-ID');
      const levelSlot = (it.level ? 'L' + it.level : '') + (it.slot ? ' / K' + it.slot : '');
      const rakDisp = it.rak_label === '-' ? '-' : it.rak_label + (levelSlot ? ' · ' + levelSlot : '');
      return '<tr>' +
        '<td>' + esc(wk) + '</td>' +
        '<td>' + esc(rakDisp) + '</td>' +
        '<td><span class="rh-badge ' + tipeClass + '">' + esc(it.tipe) + '</span></td>' +
        '<td class="' + qtyClass + '">' + qtySign + Math.abs(it.qty).toLocaleString('id-ID') + ' pcs</td>' +
        '<td>' + esc(stokSetelah) + '</td>' +
        '<td><small>' + esc(it.ref) + '</small><br><small style="color:#64748b">' + esc(it.alasan) + '</small></td>' +
        '<td><small>' + esc(it.oleh) + '</small></td>' +
        '</tr>';
    }).join('') +
    '</tbody></table>';
  el.innerHTML = '<h3 style="margin:0 0 8px">' + esc(produk ? produk.nama : '-') + (produk && produk.varian ? ' · ' + esc(produk.varian) : '') + '</h3>' + html;
}

function pilihProdukRiwayat(pid) {
  $('#rpProduk').value = pid;
  renderRiwayatPerProduk();
}

function eksporRiwayatPerProduk() {
  const pid = $('#rpProduk').value;
  if (!pid) { toast('Pilih produk dulu'); return; }
  const lokId = GK.getLokasiAktif();
  const items = GK.riwayatStok({ lokasi_id: lokId }).filter(i => i.produk_id === pid);
  if (!items.length) { toast('Tidak ada data'); return; }

  const produk = GK.produkList().find(x => x.id === pid);
  const namaFile = 'riwayat-' + (produk ? produk.sku : 'produk') + '-' + pid + '.csv';

  const baris = [
    ['Waktu', 'Rak', 'Level', 'Kotak', 'Tipe', 'Qty', 'Stok Setelah', 'Referensi', 'Alasan', 'Oleh']
  ];
  items.forEach(it => {
    baris.push([
      new Date(it.waktu).toLocaleString('id-ID'),
      it.rak_label, it.level || '', it.slot || '',
      it.tipe, it.qty, it.stok_setelah === '-' ? '-' : it.stok_setelah,
      it.ref, it.alasan, it.oleh
    ]);
  });
  unduhCSV(namaFile, baris);
}

function eksporRiwayatPerProdukExcel() {
  const pid = $('#rpProduk').value;
  if (!pid) { toast('Pilih produk dulu'); return; }
  const lokId = GK.getLokasiAktif();
  const items = GK.riwayatStok({ lokasi_id: lokId }).filter(i => i.produk_id === pid);
  if (!items.length) { toast('Tidak ada data'); return; }

  const produk = GK.produkList().find(x => x.id === pid);
  const namaFile = 'riwayat-' + (produk ? produk.sku : 'produk') + '-' + pid + '.xlsx';

  const baris = [
    ['Waktu', 'Rak', 'Level', 'Kotak', 'Tipe', 'Qty', 'Stok Setelah', 'Referensi', 'Alasan', 'Oleh']
  ];
  items.forEach(it => {
    baris.push([
      new Date(it.waktu).toLocaleString('id-ID'),
      it.rak_label, it.level || '', it.slot || '',
      it.tipe, it.qty, it.stok_setelah === '-' ? '-' : it.stok_setelah,
      it.ref, it.alasan, it.oleh
    ]);
  });

  if (typeof XLSX !== 'undefined') {
    const ukuran = XLSX.unduh(namaFile, 'Riwayat ' + (produk ? produk.nama : 'Produk'), baris);
    toast('📊 Excel diunduh (' + Math.round(ukuran / 1024) + ' KB)');
  } else {
    unduhExcel(namaFile.replace('.xlsx', '.xls'), 'Riwayat ' + (produk ? produk.nama : 'Produk'), baris);
  }
}

/* ============================================================
   EKSPOR ISI RAK — BERSARANG
   Struktur: Lokasi > Zona > Rak > Item
   Setiap tingkat punya baris ringkasan + subtotal.
   ============================================================ */
function eksporIsiRak() {
  const lokId = GK.getLokasiAktif();
  const lok = GK.lokasiList().find(l => l.id === lokId);
  const peta = GK.petaRak(lokId).filter(x => !x.kosong);
  if (!peta.length) { toast('Belum ada rak terisi'); return; }

  const baris = [];
  baris.push(['LAPORAN ISI RAK — BERSARANG']);
  baris.push(['Cabang', (lok ? lok.kode + ' — ' + lok.nama : '-')]);
  baris.push(['Dicetak', new Date().toLocaleString('id-ID')]);
  baris.push([]);
  baris.push(['Tingkat', 'Kode', 'SKU', 'Produk', 'Varian', 'Level', 'Kotak', 'Qty', 'Jumlah Jenis']);

  // kelompokkan per zona
  const perZona = {};
  peta.forEach(x => {
    const info = GK.rakLengkap(x.rak.id);
    const zk = info.zona ? info.zona.kode + ' — ' + info.zona.nama : '(tanpa zona)';
    if (!perZona[zk]) perZona[zk] = [];
    perZona[zk].push(x);
  });

  let grandUnit = 0, grandJenis = 0, grandRak = 0;

  Object.keys(perZona).sort().forEach(zk => {
    const daftarRak = perZona[zk];
    const unitZona = daftarRak.reduce((s, r) => s + r.total, 0);
    const jenisZona = daftarRak.reduce((s, r) => s + r.jenis, 0);

    // ==== baris ZONA ====
    baris.push(['ZONA', zk, '', '', '', '', '', unitZona, jenisZona]);

    daftarRak.forEach(x => {
      // ==== baris RAK ====
      baris.push(['  RAK', x.label, '', x.rak.nama || '', '', '', '', x.total, x.jenis]);

      // ==== baris ITEM ====
      x.isi.forEach(i => {
        baris.push([
          '    ITEM', x.label, i.produk.sku,
          i.produk.nama, i.produk.varian || '',
          i.level, i.slot || '', i.qty, ''
        ]);
      });
      grandRak++;
    });

    // subtotal zona
    baris.push([]);
    grandUnit += unitZona;
    grandJenis += jenisZona;
  });

  // ==== TOTAL ====
  baris.push([]);
  baris.push(['TOTAL', grandRak + ' rak', '', '', '', '', '', grandUnit, grandJenis]);
  baris.push(['Rata-rata per rak', Math.round(grandUnit / (grandRak || 1)) + ' pcs']);

  unduhCSV('isi-rak-bersarang-' + (lok ? lok.kode : 'gudang') + '.csv', baris);
}

/* versi Excel asli — struktur bersarang sama */
function eksporIsiRakExcel() {
  const lokId = GK.getLokasiAktif();
  const lok = GK.lokasiList().find(l => l.id === lokId);
  const peta = GK.petaRak(lokId).filter(x => !x.kosong);
  if (!peta.length) { toast('Belum ada rak terisi'); return; }

  const baris = [];
  baris.push(['LAPORAN ISI RAK — BERSARANG']);
  baris.push(['Cabang', (lok ? lok.kode + ' — ' + lok.nama : '-')]);
  baris.push(['Dicetak', new Date().toLocaleString('id-ID')]);
  baris.push([]);
  baris.push(['Tingkat', 'Kode', 'SKU', 'Produk', 'Varian', 'Level', 'Kotak', 'Qty', 'Jumlah Jenis']);

  const perZona = {};
  peta.forEach(x => {
    const info = GK.rakLengkap(x.rak.id);
    const zk = info.zona ? info.zona.kode + ' — ' + info.zona.nama : '(tanpa zona)';
    if (!perZona[zk]) perZona[zk] = [];
    perZona[zk].push(x);
  });

  let grandUnit = 0, grandJenis = 0, grandRak = 0;
  Object.keys(perZona).sort().forEach(zk => {
    const daftarRak = perZona[zk];
    const unitZona = daftarRak.reduce((s, r) => s + r.total, 0);
    const jenisZona = daftarRak.reduce((s, r) => s + r.jenis, 0);
    baris.push(['ZONA', zk, '', '', '', '', '', unitZona, jenisZona]);
    daftarRak.forEach(x => {
      baris.push(['  RAK', x.label, '', x.rak.nama || '', '', '', '', x.total, x.jenis]);
      x.isi.forEach(i => {
        baris.push(['    ITEM', x.label, i.produk.sku, i.produk.nama,
                    i.produk.varian || '', i.level, i.slot || '', i.qty, '']);
      });
      grandRak++;
    });
    baris.push([]);
    grandUnit += unitZona; grandJenis += jenisZona;
  });

  baris.push([]);
  baris.push(['TOTAL', grandRak + ' rak', '', '', '', '', '', grandUnit, grandJenis]);
  baris.push(['Rata-rata per rak', Math.round(grandUnit / (grandRak || 1)) + ' pcs']);

  // pakai pembuat XLSX asli kalau tersedia
  if (typeof XLSX !== 'undefined') {
    const ukuran = XLSX.unduh('isi-rak-' + (lok ? lok.kode : 'gudang') + '.xlsx', 'Isi Rak', baris);
    toast('📊 Excel diunduh (' + Math.round(ukuran / 1024) + ' KB)');
  } else {
    unduhExcel('isi-rak-' + (lok ? lok.kode : 'gudang') + '.xls', 'Isi Rak', baris);
  }
}

/* ============================================================
   EKSPOR HASIL SCAN OPNAME — riwayat hitung per sesi, per rak.
   mode 'aktif' = sesi yang sedang dibuka (opnameTerpilih).
   mode 'semua' = semua sesi di lokasi aktif.
   ============================================================ */
function eksporHasilScanExcel(mode) {
  const tgl = v => { try { return new Date(v).toLocaleString('id-ID'); } catch { return v || ''; } };
  let daftar = [];
  if (mode === 'aktif') {
    if (!opnameTerpilih) { toast('Buka dulu sesinya (Lanjut Hitung), baru export'); return; }
    const o = GK.opnameList().find(x => x.id === opnameTerpilih);
    if (!o) { toast('⚠️ Sesi tidak ditemukan'); return; }
    daftar = [o];
  } else {
    daftar = GK.opnameList(GK.getLokasiAktif());
    if (!daftar.length) { toast('Belum ada sesi opname'); return; }
  }

  const baris = [];
  baris.push(['HASIL SCAN OPNAME']);
  baris.push(['Dicetak', new Date().toLocaleString('id-ID')]);
  baris.push([]);

  daftar.forEach(o => {
    const lok = GK.lokasiList().find(l => l.id === o.lokasi_id);
    baris.push(['SESI', o.kode, (lok ? lok.kode + ' — ' + lok.nama : '-'),
      'Mulai: ' + tgl(o.mulai), o.selesai ? 'Selesai: ' + tgl(o.selesai) : 'Berjalan',
      'Oleh: ' + (o.oleh || '-')]);
    baris.push(['Rak', 'Level', 'Kotak', 'SKU', 'Produk', 'Varian',
      'Sistem', 'Fisik', 'Selisih', 'Jam Scan', 'Petugas']);
    const its = GK.opnameItem(o.id);
    const perRak = {};
    its.forEach(it => { (perRak[it.rak_id] = perRak[it.rak_id] || []).push(it); });
    let totFisik = 0;
    Object.keys(perRak).sort().forEach(rid => {
      const label = GK.rakLengkap(rid).label;
      perRak[rid].forEach(it => {
        const p = GK.produkList().find(x => x.id === it.produk_id) || {};
        baris.push([label, it.level || '', it.slot || '', p.sku || '', p.nama || '',
          p.varian || '', it.qty_sistem, it.qty_fisik, it.selisih,
          tgl(it.waktu), it.oleh || o.oleh || '']);
        totFisik += Number(it.qty_fisik) || 0;
      });
      const sub = perRak[rid].reduce((s, x) => s + (Number(x.qty_fisik) || 0), 0);
      baris.push(['', '', '', '', '', 'Subtotal ' + label, '', sub, '', '', '']);
    });
    if (!its.length) baris.push(['(belum ada item dihitung)', '', '', '', '', '', '', '', '', '', '']);
    baris.push(['TOTAL SESI', '', '', '', '', its.length + ' baris', '', totFisik, '', '', '']);
    baris.push([]);
  });

  const nama = 'hasil-scan-' + (mode === 'aktif' ? daftar[0].kode : 'semua-sesi');
  if (typeof XLSX !== 'undefined') {
    const ukuran = XLSX.unduh(nama + '.xlsx', 'Hasil Scan', baris);
    toast('📊 Excel diunduh (' + Math.round(ukuran / 1024) + ' KB)');
  } else {
    unduhExcel(nama + '.xls', 'Hasil Scan', baris);
  }
}

/* ============================================================
   CETAK LAPORAN OPNAME — struk kertas per sesi (print/PDF).
   Isi = Excel hasil scan, ditambah kotak tanda tangan.
   ============================================================ */
function cetakLaporanOpname(opnameId) {
  const o = GK.opnameList().find(x => x.id === opnameId);
  if (!o) { toast('⚠️ Sesi tidak ditemukan'); return; }
  const lok = GK.lokasiList().find(l => l.id === o.lokasi_id);
  const tgl = v => { try { return new Date(v).toLocaleString('id-ID'); } catch { return v || ''; } };
  const e2 = v => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const its = GK.opnameItem(o.id);
  const perRak = {};
  its.forEach(it => { (perRak[it.rak_id] = perRak[it.rak_id] || []).push(it); });
  let totFisik = 0, totSelisih = 0;
  const badan = Object.keys(perRak).sort().map(rid => {
    const label = GK.rakLengkap(rid).label;
    const rows = perRak[rid].map(it => {
      const p = GK.produkList().find(x => x.id === it.produk_id) || {};
      totFisik += Number(it.qty_fisik) || 0;
      if (Number(it.selisih) !== 0) totSelisih++;
      return `<tr><td>${e2(label)}</td><td style="text-align:center">${e2(it.level || '')}</td>` +
        `<td>${e2(p.sku || '')}</td><td>${e2(p.nama || '')}${p.varian ? ' — ' + e2(p.varian) : ''}</td>` +
        `<td style="text-align:right">${e2(it.qty_sistem)}</td><td style="text-align:right"><b>${e2(it.qty_fisik)}</b></td>` +
        `<td style="text-align:right">${e2(it.selisih)}</td><td>${e2(it.oleh || '')}</td></tr>`;
    }).join('');
    const sub = perRak[rid].reduce((s, x) => s + (Number(x.qty_fisik) || 0), 0);
    return rows + `<tr class="sub"><td colspan="5">Subtotal ${e2(label)}</td><td style="text-align:right"><b>${sub}</b></td><td></td><td></td></tr>`;
  }).join('');

  const w = window.open('', '_blank');
  if (!w) { toast('Izinkan popup untuk mencetak'); return; }
  w.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Laporan ${e2(o.kode)}</title>
    <style>
      body{font-family:-apple-system,'Segoe UI',sans-serif;margin:18px;color:#111;font-size:12px}
      h1{font-size:18px;margin:0}h2{font-size:13px;margin:16px 0 6px}
      .meta{color:#444;margin:4px 0 12px}.meta b{color:#111}
      table{width:100%;border-collapse:collapse}
      th,td{border:1px solid #999;padding:4px 6px;text-align:left}
      th{background:#eee}tr.sub td{background:#f5f5f5;font-weight:700}
      .total{margin-top:10px;font-size:13px}
      .ttd{display:flex;gap:24px;margin-top:28px}
      .ttd div{flex:1;text-align:center}.ttd .garis{margin-top:64px;border-top:1px solid #111;padding-top:4px}
      @media print{.noprint{display:none}body{margin:10px}}
    </style></head><body>
    <h1>LAPORAN HASIL OPNAME</h1>
    <div class="meta">Sesi <b>${e2(o.kode)}</b> · ${e2((lok ? lok.kode + ' — ' + lok.nama : '') + ' · ' + (o.cakupan || 'Semua'))}<br>
    Mulai: ${e2(tgl(o.mulai))} · ${o.selesai ? 'Selesai: ' + e2(tgl(o.selesai)) : 'Berjalan'} · Oleh: ${e2(o.oleh || '-')}</div>
    <table><thead><tr><th>Rak</th><th>Lv</th><th>SKU</th><th>Produk</th>
    <th>Sistem</th><th>Fisik</th><th>Selisih</th><th>Petugas</th></tr></thead><tbody>
    ${badan || '<tr><td colspan="8">Belum ada item dihitung.</td></tr>'}
    </tbody></table>
    <div class="total">Total fisik: <b>${totFisik}</b> pcs · ${its.length} baris · ${totSelisih} baris selisih</div>
    <div class="ttd"><div>Dihitung oleh<div class="garis">( nama & tanda tangan )</div></div>
    <div>Diperiksa oleh<div class="garis">( nama & tanda tangan )</div></div></div>
    <div class="noprint" style="margin-top:16px"><button onclick="window.print()">🖨 Cetak / Simpan PDF</button></div>
    <script>setTimeout(()=>window.print(),600)<\/script>
    </body></html>`);
  w.document.close();
}



/* ============================================================
   EKSPOR EXCEL ASLI (.xls, format SpreadsheetML)
   Dibuka langsung di Excel/Numbers, ada kolom terpisah.
   ============================================================ */
function unduhExcel(nama, judul, baris) {
  const esc = v => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<?mso-application progid="Excel.Sheet"?>\n';
  xml += '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"\n';
  xml += ' xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n';
  xml += '<Styles>\n';
  xml += '<Style ss:ID="judul"><Font ss:Bold="1" ss:Size="14"/></Style>\n';
  xml += '<Style ss:ID="kepala"><Font ss:Bold="1" ss:Color="#FFFFFF"/>';
  xml += '<Interior ss:Color="#1B4B8F" ss:Pattern="Solid"/></Style>\n';
  xml += '<Style ss:ID="zona"><Font ss:Bold="1" ss:Color="#1B4B8F"/>';
  xml += '<Interior ss:Color="#E8F0FC" ss:Pattern="Solid"/></Style>\n';
  xml += '<Style ss:ID="rak"><Font ss:Bold="1"/>';
  xml += '<Interior ss:Color="#F4F7FB" ss:Pattern="Solid"/></Style>\n';
  xml += '<Style ss:ID="total"><Font ss:Bold="1"/>';
  xml += '<Interior ss:Color="#DCFCE7" ss:Pattern="Solid"/></Style>\n';
  xml += '</Styles>\n';
  xml += '<Worksheet ss:Name="' + esc(judul.slice(0, 31)) + '"><Table>\n';

  baris.forEach(r => {
    if (!r || !r.length) { xml += '<Row></Row>\n'; return; }
    const tingkat = String(r[0] || '');
    let gaya = '';
    if (tingkat === 'ZONA') gaya = ' ss:StyleID="zona"';
    else if (tingkat === '  RAK' || tingkat === 'RAK') gaya = ' ss:StyleID="rak"';
    else if (tingkat === 'TOTAL' || tingkat === 'LAPORAN ISI RAK — BERSARANG') gaya = ' ss:StyleID="total"';
    else if (tingkat === 'Tingkat') gaya = ' ss:StyleID="kepala"';
    xml += '<Row' + gaya + '>';
    r.forEach(v => {
      const angka = typeof v === 'number';
      xml += '<Cell><Data ss:Type="' + (angka ? 'Number' : 'String') + '">' + esc(v) + '</Data></Cell>';
    });
    xml += '</Row>\n';
  });

  xml += '</Table></Worksheet></Workbook>';

  const blob = new Blob(['\ufeff' + xml], { type: 'application/vnd.ms-excel' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nama;
  a.click();
  toast('📊 File Excel diunduh: ' + nama);
}

/* ---------- EKSPOR JSON 3D (scene untuk viewer Three.js) ---------- */
function eksporJSON3D() {
  const lokId = GK.getLokasiAktif();
  const lok = GK.lokasiList().find(l => l.id === lokId);
  if (!lok) { toast('Pilih cabang dulu'); return; }
  const nama = 'gudang-' + (lok.kode || 'lokasi') + '.json';
  const data = GK.ekspor3D(lokId);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nama;
  a.click();
  toast('⬇ Scene 3D diunduh: ' + nama);
}

/* ---------- EVENT ---------- */
function pasangEvent() {
  $('#btnMenu').onclick = () => bukaDrawer(true);
  $('#btnTutupDrawer').onclick = () => bukaDrawer(false);
  $('#overlay').onclick = () => bukaDrawer(false);
  $$('.nav-item').forEach(n => n.onclick = () => pindahPage(n.dataset.page));
  $('#btnModalTutup').onclick = tutupModal;
  $('#modal').onclick = e => { if (e.target.id === 'modal') tutupModal(); };

  // beranda
  $('#scanCepat').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); aksiScanCepat($('#scanCepat'), true); } });
  $('#btnScanCepat').onclick = () => aksiScanCepat($('#scanCepat'), true);

  // scan
  $('#scanUtama').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); renderCari($('#scanUtama').value); } });
  $('#scanUtama').addEventListener('input', () => { if ($('#scanUtama').value.length >= 3) renderCari($('#scanUtama').value); });
  $('#btnScanUtama').onclick = () => renderCari($('#scanUtama').value);

  // masuk
  $('#masukProduk').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); cariProdukMasuk(); } });
  $('#btnMasukProduk').onclick = cariProdukMasuk;
  $('#btnSimpanMasuk').onclick = simpanMasuk;
  $('#masukRak').addEventListener('change', () => isiPilihanLevel($('#masukLevel'), $('#masukRak').value));

  // keluar
  $('#keluarProduk').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); cariProdukKeluar(); } });
  $('#btnKeluarProduk').onclick = cariProdukKeluar;
  $('#btnSimpanKeluar').onclick = simpanKeluar;
  /* tombol cepat jenis keluar (Penjualan / Servis / Rusak) */
  $$('[data-jenis]').forEach(function (b) {
    b.onclick = function () {
      const sel = $('#keluarJenis');
      if (!sel) return;
      sel.value = b.getAttribute('data-jenis');
      $$('[data-jenis]').forEach(function (x) { x.classList.toggle('aktif', x === b); });
      const al = $('#keluarAlasan');
      if (al && !al.value) {
        al.placeholder = sel.value === 'Servis' ? 'mis. diambil teknisi Raffa' :
          sel.value === 'Rusak' ? 'mis. retak layar,IMEI drop' : 'mis. penjualan ke customer';
      }
      toast('Jenis keluar: ' + sel.value);
    };
  });
  /* tombol riwayat pada daftar produk & peta */
  window.lihatRiwayatBarang = function (pid) { if (window.GKAlur) window.GKAlur.riwayatBarang(pid); };

  // opname
  /* JANGAN `= mulaiOpname` langsung: browser meneruskan objek Event sebagai
     argumen pertama, jadi zonaId berisi PointerEvent → sesi tersimpan dengan
     cakupan "Zona [object PointerEvent]" dan tidak terikat zona/rak mana pun. */
  $('#btnMulaiOpname').onclick = function () {
    const t = $('#opnameCakupan');
    const tipe = t ? t.value : 'semua';
    if (tipe === 'zona') {
      const zid = $('#opnameCakupanZona') ? $('#opnameCakupanZona').value : '';
      if (!zid) { toast('Pilih zonanya dulu'); return; }
      mulaiOpname(zid, '');
    } else if (tipe === 'rak') {
      const rid = $('#opnameCakupanRak') ? $('#opnameCakupanRak').value : '';
      if (!rid) { toast('Pilih raknya dulu'); return; }
      const lv = $('#opnameCakupanLevel') ? $('#opnameCakupanLevel').value : 0;
      mulaiOpname('', rid, lv);
    } else mulaiOpname();
  };
  /* rak berubah → pilihan level dibangun ulang, jumlah level tiap rak berbeda.
     Kalau tidak, user bisa memilih level yang tidak ada di rak itu. */
  $('#opnameRak').addEventListener('change', function () {
    isiPilihanLevelOpname();
    renderHitung();
  });
  if ($('#opnameLevel')) $('#opnameLevel').addEventListener('change', gantiLevelOpname);
  if ($('#opnameScanBarang')) {
    $('#opnameScanBarang').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); scanBarangOpname(); }
    });
  }
  if ($('#btnOpnameScanBarang')) $('#btnOpnameScanBarang').onclick = scanBarangOpname;
  document.querySelectorAll('input[name="modeOpname"]').forEach(r => {
    r.addEventListener('change', gantiModeOpname);
  });

  // transfer
  $('#btnTrfBuat').onclick = buatTransfer;
  $('#btnTrfProduk').onclick = cariProdukTrf;
  $('#trfProduk').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); cariProdukTrf(); } });
  $('#btnTrfTambahItem').onclick = tambahItemTrf;

  // pindah rak
  $('#pdRakAsal').addEventListener('change', gantiRakAsalLokal);
  // transfer: rak asal & tujuan (dulu tidak ada handler sama sekali)
  if ($('#trfRakAsal')) $('#trfRakAsal').addEventListener('change', gantiRakAsalTransfer);
  if ($('#trfRakTujuan')) $('#trfRakTujuan').addEventListener('change', gantiRakTujuanTransfer);
  if ($('#trfDari')) $('#trfDari').addEventListener('change', gantiLokasiTransfer);
  if ($('#trfKe')) $('#trfKe').addEventListener('change', gantiLokasiTujuanTransfer);
  $('#pdRakTujuan').addEventListener('change', pastikanRakBerbeda);
  $('#btnPdProses').onclick = prosesPindah;

  // pindah level
  $('#lvRak').addEventListener('change', () => { lvTerpilih = null; renderIsiLevel(); renderPilihanLevelTujuan(); });
  $('#btnLvProses').onclick = prosesPindahLevel;

  // notifikasi
  $('#btnNotifBaca').onclick = () => { GK.notifBacaSemua(); toast('Semua ditandai dibaca'); renderNotif(); };

  // hak akses
  if ($('#btnHaTambah')) $('#btnHaTambah').onclick = tambahUser;
  if ($('#haUserAktif')) $('#haUserAktif').addEventListener('change', e => pakaiUser(e.target.value));
  if ($('#haPeran')) $('#haPeran').addEventListener('change', presetIzinPeran);
  $('#btnJadwalTambah').onclick = tambahJadwal;

  // retur
  if ($('#btnReturMasuk')) {
    $('#btnReturMasuk').onclick = returMasukUI;
    $('#returDari').onchange = isiPilihanLevelRetur;
    $('#returProduk').onchange = isiPilihanLevelRetur;
  }

  // rak
  $$('.tab-btn').forEach(b => b.onclick = () => pindahTab(b.dataset.tab));
  $('#btnLokasiTambah').onclick = () => {
    const n = $('#lokasiNama').value.trim(), k = $('#lokasiKode').value.trim();
    if (!n) { toast('Isi nama lokasi'); return; }
    const l = GK.lokasiTambah(n, k);
    if (l && l.ok === false) { toast('⚠️ ' + (l.pesan || 'Gagal menambah lokasi')); return; }
    if (!GK.getLokasiAktif()) { GK.setLokasiAktif(l.id); segarkanLokasiPill(); }
    $('#lokasiNama').value = ''; $('#lokasiKode').value = '';
    toast('Lokasi ditambahkan'); renderRak();
  };
  // Master Rak: ganti lokasi → tampilkan zona lokasi itu saja
  if ($('#zonaLokasi')) $('#zonaLokasi').addEventListener('change', () => {
    renderRak();   // render ulang semuanya, terkunci ke lokasi baru
  });
  if ($('#btnZonaTambah')) $('#btnZonaTambah').onclick = () => {
    const lok = $('#zonaLokasi').value, n = $('#zonaNama').value.trim(), k = $('#zonaKode').value.trim();
    if (!lok) { toast('Pilih lokasi dulu'); return; }
    if (!n) { toast('Isi nama zona'); return; }
    const zr = GK.zonaTambah(lok, n, k);
    if (zr && zr.ok === false) { toast('⚠️ ' + (zr.pesan || 'Gagal menambah zona')); return; }
    $('#zonaNama').value = ''; $('#zonaKode').value = '';
    const kode = (GK.lokasiList().find(l => l.id === lok) || {}).kode || '?';
    toast('Zona ditambahkan ke ' + kode); renderRak();
  };
  $('#btnRakTambah').onclick = () => {
    const z = $('#rakZona').value, k = $('#rakKode').value.trim(), n = $('#rakNama').value.trim(), lv = $('#rakLevel').value;
    if (!z) { toast('Buat zona dulu untuk cabang ini'); return; }
    if (!k) { toast('Isi kode rak'); return; }
    // pastikan zona memang milik lokasi yang sedang dipilih
    const lokId = $('#zonaLokasi').value;
    const zc = GK.zonaList().find(x => x.id === z);
    if (!zc || (lokId && zc.lokasi_id !== lokId)) {
      toast('⚠️ Zona bukan milik cabang yang dipilih'); return;
    }
    const rr = GK.rakTambah(z, k, n, lv);
    if (rr && rr.ok === false) { toast('⚠️ ' + (rr.pesan || 'Gagal menambah rak')); return; }
    $('#rakKode').value = ''; $('#rakNama').value = '';
    const kode = (GK.lokasiList().find(l => l.id === lokId) || {}).kode || '?';
    toast('Rak ditambahkan ke ' + kode); renderRak();
  };

  // produk
  $('#btnProdukTambah').onclick = () => {
    const sku = $('#pSku').value.trim(), nama = $('#pNama').value.trim();
    if (!sku || !nama) { toast('SKU & nama wajib'); return; }
    if (GK.produkBySku(sku)) { toast('SKU sudah ada'); return; }
    const pp = GK.produkTambah(sku, nama, $('#pVarian').value.trim(), $('#pKategori').value.trim());
    if (pp && pp.ok === false) { toast('⚠️ ' + (pp.pesan || 'Gagal menambah produk')); return; }
    $('#pSku').value = ''; $('#pNama').value = ''; $('#pVarian').value = ''; $('#pKategori').value = '';
    toast('Produk ditambahkan'); renderProduk();
  };
  $('#cariProduk').addEventListener('input', renderProduk);
  if ($('#btnImporPratinjau')) $('#btnImporPratinjau').onclick = imporPratinjauUI;
  if ($('#btnImporJalankan')) $('#btnImporJalankan').onclick = imporJalankanUI;
  /* produk-saja: boleh dari file CSV/Excel, TIDAK perlu pilih cabang */
  if ($('#btnImpPilihFile')) $('#btnImpPilihFile').onclick = () => $('#impFile').click();
  if ($('#impFile')) $('#impFile').onchange = () =>
    pasangPembacaFile('#impFile', '#imporTeks', '#impNamaFile', imporPratinjauUI);

  // laporan
  $('#btnEksporSelisih').onclick = eksporSelisih;
  if ($('#btnCekKonsistensi')) $('#btnCekKonsistensi').onclick = renderKonsistensi;

  // riwayat stok
  if ($('#rhReset')) $('#rhReset').onclick = function () {
    $('#rhTglDari').value = ''; $('#rhTglSampai').value = '';
    $('#rhProduk').value = ''; $('#rhRak').value = ''; $('#rhTipe').value = '';
    renderRiwayatStok();
  };
  if ($('#rhEkspor')) $('#rhEkspor').onclick = eksporRiwayatStok;
  if ($('#rhEksporXls')) $('#rhEksporXls').onclick = eksporRiwayatStokExcel;
  ['rhTglDari','rhTglSampai','rhProduk','rhRak','rhTipe'].forEach(function (id) {
    const e = $('#' + id);
    if (e) e.addEventListener('change', renderRiwayatStok);
  });

  // riwayat per produk
  if ($('#rpProduk')) $('#rpProduk').addEventListener('change', renderRiwayatPerProduk);
  if ($('#rpEkspor')) $('#rpEkspor').onclick = eksporRiwayatPerProduk;
  if ($('#rpEksporXls')) $('#rpEksporXls').onclick = eksporRiwayatPerProdukExcel;

  // bandingkan iNOX
  if ($('#btnBdPratinjau')) $('#btnBdPratinjau').onclick = () => pratinjauStokSistem('bd');
  if ($('#btnBdImpor')) $('#btnBdImpor').onclick = () => imporStokSistemUI('bd');
  if ($('#btnBdPilihFile')) $('#btnBdPilihFile').onclick = () => $('#bdFile').click();
  if ($('#bdFile')) $('#bdFile').onchange = tanganiFileStok;
  /* data sistem di menu Produk — form sama, prefix id berbeda */
  if ($('#btnIsPratinjau')) $('#btnIsPratinjau').onclick = () => pratinjauStokSistem('is');
  if ($('#btnIsImpor')) $('#btnIsImpor').onclick = () => imporStokSistemUI('is');
  if ($('#btnIsPilihFile')) $('#btnIsPilihFile').onclick = () => $('#isFile').click();
  if ($('#isFile')) $('#isFile').onchange = () =>
    pasangPembacaFile('#isFile', '#isTeks', '#isNamaFile', () => pratinjauStokSistem('is'));
  if ($('#isLokasi')) $('#isLokasi').addEventListener('change', function () {
    /* pratinjau lama milik cabang lain bisa menyesatkan — perjelas */
    if ($('#isTeks').value.trim()) pratinjauStokSistem('is');
    else segarkanInfoLokasiSistem();
  });
  if ($('#btnBdBandingkan')) $('#btnBdBandingkan').onclick = jalankanBandingkan;
  if ($('#btnBdHapus')) $('#btnBdHapus').onclick = hapusStokSistemUI;
  if ($('#bdLokasi')) $('#bdLokasi').addEventListener('change', () => {
    renderStokSistemInfo();
    $('#bdHasilBanding').innerHTML = '';
  });
  if ($('#btnBersihkan')) $('#btnBersihkan').onclick = bersihkanCacatUI;
  $('#btnEksporRak').onclick = eksporIsiRak;
  if ($('#btnEksporRakXls')) $('#btnEksporRakXls').onclick = eksporIsiRakExcel;
  if ($('#btnEkspor3D')) $('#btnEkspor3D').onclick = eksporJSON3D;
  if ($('#btnEkspor3DSet')) $('#btnEkspor3DSet').onclick = eksporJSON3D;

  // pengaturan
  $('#btnIsiContoh').onclick = () => {
    konfirmasi('Isi data contoh KWSN?\n\nData lama tetap ada, yang baru ditambahkan.', 'Isi Data Contoh', function () {
      GK.isiContoh(); segarkanLokasiPill(); toast('Data contoh dimuat'); renderBeranda(); renderRak(); renderProduk();
    }, 'Isi contoh');
  };

  /* ---------- BACKUP & RESTORE ----------
     Hanya Admin. Alasannya bukan sekadar "biar aman": file backup berisi
     seluruh database — termasuk tabel users. Versi lama menulis PIN apa adanya,
     jadi file yang dikirim_lewat WhatsApp = PIN semua akun ikut bocar. */
  window.bolehKelolaBackup = function () {
    if (!GK.sudahLogin || !GK.sudahLogin()) return false;
    const r = GK.hakRingkas ? GK.hakRingkas() : null;
    return !!r && r.peran === 'Admin';
  };

  window.gambarRiwayatBackup = function () {
    const wadah = $('#bkRiwayat'); if (!wadah) return;
    const daftar = GK.backupDaftar ? GK.backupDaftar() : [];
    if (!daftar.length) { wadah.innerHTML = '<div class="empty">Belum ada backup otomatis.</div>'; return; }
    wadah.innerHTML = daftar.map(b => {
      const r = b.ringkas || {};
      const t = new Date(b.waktu);
      return `<div class="item">
        <div class="item-top">
          <span class="item-judul">${t.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })} · ${t.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
          <span class="badge">${Math.round(b.ukuran / 1024)} KB</span>
        </div>
        <div class="item-sub">${esc(b.catatan || 'otomatis')} · ${r.rak || 0} rak · ${r.produk || 0} produk · ${r.posisi || 0} posisi</div>
        <div style="display:flex;gap:6px;margin-top:8px">
          <button class="btn-mini" onclick="pulihkanBackup('${b.id}')">♻ Pulihkan</button>
          <button class="btn-mini" style="background:#fee2e2;color:#b91c1c" onclick="hapusBackup('${b.id}')">🗑 Hapus</button>
        </div>
      </div>`;
    }).join('');
  };

  window.pulihkanBackup = function (id) {
    const b = GK.backupAmbil ? GK.backupAmbil(id) : null;
    if (!b) { toast('⚠️ Backup tidak ditemukan'); return; }
    const r = b.meta.ringkas || {};
    konfirmasi(
      'Pulihkan data dari backup?\n\n' +
      'Waktu: ' + new Date(b.meta.waktu).toLocaleString('id-ID') + '\n' +
      'Isi: ' + (r.rak || 0) + ' rak · ' + (r.produk || 0) + ' produk · ' + (r.posisi || 0) + ' posisi\n\n' +
      '⚠️ Data SEKARANG akan diganti. Backup dari data sekarang dibuat otomatis dulu.',
      'Pulihkan Backup', function () {
        try {
          if (GK.backupSimpan) GK.backupSimpan('sebelum pulihkan backup');
          GK.backupTerapkan(b.json);
          toast('✅ Data dipulihkan');
          segarkanLokasiPill(); renderPengaturan(); renderBeranda(); renderRak(); renderProduk();
          gambarRiwayatBackup();
          if (typeof Scene3D !== 'undefined' && Scene3D.perbarui) Scene3D.perbarui();
        } catch (e) { toast('⚠️ Backup rusak / tidak valid'); }
      }, 'Pulihkan');
  };
  window.hapusBackup = function (id) {
    konfirmasi('Hapus backup ini?', 'Hapus Backup', function () {
      if (GK.backupHapus) GK.backupHapus(id);
      gambarRiwayatBackup(); toast('🗑 Backup dihapus');
    }, 'Hapus');
  };

  function unduhBackup(ostsertaAkun) {
    const json = GK.eksporSemua({ sertaAkun: !!ostsertaAkun });
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const st = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    a.download = 'gudangku-backup-' + st + '.json';
    a.click();
    toast(ostsertaAkun ? '⚠️ Backup diunduh — PIN ikut serta' : '✅ Backup diunduh (tanpa PIN)');
  }

  const btnEkspor = $('#btnEksporData');
  if (btnEkspor) {
    btnEkspor.onclick = function () {
      const ikut = $('#bkSertaAkun') && $('#bkSertaAkun').checked;
      if (ikut) {
        konfirmasi('PIN semua akun AKAN ikut ditulis dalam file backup.\n\nJangan kirim file ini lewat WhatsApp atau email.', 'Sertakan PIN?', function () {
          unduhBackup(true);
        }, 'Ya, sertakan');
        return;
      }
      unduhBackup(false);
    };
  }

  const btnPulih = $('#btnPulihFile');
  if (btnPulih) {
    btnPulih.onclick = function () {
      const f = $('#bkFile') && $('#bkFile').files && $('#bkFile').files[0];
      if (!f) { toast('Pilih file .json dulu'); return; }
      const fr = new FileReader();
      fr.onload = function () {
        konfirmasi('Pulihkan data dari file?\n\n⚠️ Data sekarang akan diganti (backup otomatis dibuat dulu).', 'Pulihkan dari File', function () {
          try {
            if (GK.backupSimpan) GK.backupSimpan('sebelum pulihkan file');
            GK.backupTerapkan(String(fr.result));
            toast('✅ Data dipulihkan dari file');
            segarkanLokasiPill(); renderPengaturan(); renderBeranda(); renderRak(); renderProduk();
            gambarRiwayatBackup();
            if (typeof Scene3D !== 'undefined' && Scene3D.perbarui) Scene3D.perbarui();
          } catch (e) { toast('⚠️ File bukan backup GudangKu yang valid'); }
        }, 'Pulihkan');
      };
      fr.onerror = function () { toast('⚠️ File tidak bisa dibaca'); };
      fr.readAsText(f);
    };
  }

  const btnBk = $('#btnBackupSekarang');
  if (btnBk) {
    btnBk.onclick = function () {
      const b = GK.backupSimpan ? GK.backupSimpan('manual') : null;
      if (b) { toast('✅ Backup dibuat (' + Math.round(b.ukuran / 1024) + ' KB)'); gambarRiwayatBackup(); }
      else toast('⚠️ Gagal membuat backup — penyimpanan penuh?');
    };
  }

  const btnReset = $('#btnReset');
  if (btnReset) btnReset.onclick = () => {
    konfirmasi('HAPUS SEMUA DATA?\n\nSemua lokasi, rak, produk, opname, dan mutasi hilang.\nBackup otomatis dibuat lebih dulu.', 'Reset Semua Data', function () {
      GK.resetSemua(); segarkanLokasiPill(); toast('Data direset'); renderBeranda(); gambarRiwayatBackup();
    }, 'Hapus semua');
  };
}

/* ---------- START ---------- */
document.addEventListener('DOMContentLoaded', () => {
  // buka izin audio pada sentuhan pertama (aturan iOS)
  const bukaSekali = () => {
    if (typeof Suara !== 'undefined' && Suara.bukaKunci) Suara.bukaKunci();
    document.removeEventListener('touchstart', bukaSekali);
    document.removeEventListener('click', bukaSekali);
  };
  document.addEventListener('touchstart', bukaSekali, { passive: true });
  document.addEventListener('click', bukaSekali);

  pasangEvent();
  pasangScanRak();
  pasangEventLogin();

  // gerbang login: kalau belum masuk, kunci aplikasi
  if (!GK.sudahLogin()) {
    tampilkanLogin(true);
    return;
  }
  tampilkanLogin(false);
  mulaiSesi();

  // fokus otomatis untuk scanner Bluetooth
  document.addEventListener('click', e => {
    const aktif = $('.page.active');
    if (!aktif) return;
    if (aktif.id === 'page-scan' && !e.target.closest('input,select,button')) $('#scanUtama').focus();
    if (aktif.id === 'page-home' && !e.target.closest('input,select,button')) $('#scanCepat').focus();
  });
});

/* ============================================================
   app.js — RILIS 2 : Transfer antar lokasi, Notifikasi, Jadwal
   ============================================================ */

let trfAktif = null;
let trfProdukTerpilih = null;

/* ---------- TRANSFER ---------- */
function renderTransfer() {
  isiPilihanLokasi($('#trfDari'), GK.getLokasiAktif());
  isiPilihanLokasi($('#trfKe'));
  // pastikan asal != tujuan
  const dari = $('#trfDari').value, ke = $('#trfKe').value;
  if (dari === ke) {
    const lain = GK.lokasiList().find(l => l.id !== dari);
    if (lain) $('#trfKe').value = lain.id;
  }
  isiPilihanRak($('#trfRakAsal'), null, dari);
  isiPilihanRak($('#trfRakTujuan'), null, ke);
  tandaiRakTujuanTransfer();

  if (trfAktif) {
    $('#trfKerja').style.display = 'block';
    const t = GK.transferAmbil(trfAktif);
    if (t) {
      $('#trfKerjaJudul').textContent = 'Tambah Item — ' + t.kode;
      renderTrfItem();
    }
  }

  const r = GK.transferRingkas();
  $('#trfRingkas').textContent = `${r.transit} transit · ${r.total} total`;

  const list = GK.transferList();
  $('#trfDaftar').innerHTML = list.length ? list.map(t => {
    const dr = GK.lokasiList().find(l => l.id === t.dari_lokasi);
    const ke = GK.lokasiList().find(l => l.id === t.ke_lokasi);
    const items = GK.transferItem(t.id);
    const st = t.status;
    const warna = st === 'Dalam Transit' ? 'kuning' : st === 'Selesai' ? 'hijau' : st === 'Ada Selisih' ? 'merah' : 'abu';
    let aksi = '';
    if (st === 'Dalam Transit') {
      aksi = `<button class="btn-mini" style="margin-top:8px" onclick="bukaTerima('${t.id}')">📥 Terima Barang</button>
              <button class="btn-mini" style="margin-top:8px" onclick="aktifkanTrf('${t.id}')">+ Item</button>
              <button class="btn-mini" style="margin-top:8px;background:#fee2e2;color:#b91c1c" onclick="batalTrf('${t.id}')">Batalkan</button>`;
    } else {
      aksi = `<button class="btn-mini" style="margin-top:8px" onclick="lihatTrf('${t.id}')">Lihat Detail</button>`;
    }
    return `<div class="item">
      <div class="item-top">
        <div>
          <div class="item-judul">${esc(t.kode)}</div>
          <div class="item-sub">${esc(dr ? dr.kode : '?')} → ${esc(ke ? ke.kode : '?')} · ${items.length} item · ${items.reduce((s, i) => s + i.qty_kirim, 0)} pcs</div>
        </div>
        <span class="badge badge-${warna}">${esc(st)}</span>
      </div>
      <div class="item-sub">Dikirim ${new Date(t.tgl_kirim).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })} oleh ${esc(t.oleh_kirim)}</div>
      ${t.catatan ? '<div class="item-sub">📝 ' + esc(t.catatan) + '</div>' : ''}
      ${aksi}
    </div>`;
  }).join('') : '<div class="empty">Belum ada transfer.</div>';
}

function buatTransfer() {
  const dari = $('#trfDari').value, ke = $('#trfKe').value;
  if (!dari || !ke) { toast('Pilih lokasi asal & tujuan'); return; }
  if (dari === ke) { toast('Lokasi asal & tujuan tidak boleh sama'); return; }
  const hasil = GK.transferBuat(dari, ke, $('#trfCatatan').value.trim());
  if (!hasil.ok) { toast('⚠️ ' + hasil.pesan); return; }
  const t = hasil.transfer;
  trfAktif = t.id;
  $('#trfCatatan').value = '';
  toast('Transfer ' + t.kode + ' dibuat — tambahkan item');
  renderTransfer();
  segarkanBadgeNotif();
}

function aktifkanTrf(id) {
  trfAktif = id;
  renderTransfer();
  $('#trfKerja').scrollIntoView({ behavior: 'smooth' });
}

function cariProdukTrf() {
  const kata = $('#trfProduk').value.trim();
  if (!kata) return;
  const p = GK.produkByBarcode(kata) || GK.produkCari(kata)[0];
  if (!p) {
    $('#trfProdukInfo').innerHTML = `⚠️ Produk <b>${esc(kata)}</b> tidak ditemukan.`;
    trfProdukTerpilih = null;
    return;
  }
  trfProdukTerpilih = p;
  $('#trfProduk').value = p.sku;
  const t = GK.transferAmbil(trfAktif);
  // tampilkan posisi di lokasi asal
  const rakAsalIds = GK.rakList().filter(r => {
    const z = GK.zonaList().find(x => x.id === r.zona_id);
    return z && z.lokasi_id === t.dari_lokasi;
  }).map(r => r.id);
  const pos = GK.posisiProduk(p.id).filter(x => rakAsalIds.includes(x.rak_id));
  const info = pos.length
    ? pos.map(x => `${GK.rakLengkap(x.rak_id).label} (${x.qty})`).join(', ')
    : '⚠️ tidak ada stok di lokasi asal';
  $('#trfProdukInfo').innerHTML = `<b>${esc(p.nama)}${p.varian ? ' — ' + esc(p.varian) : ''}</b><br>SKU: ${esc(p.sku)}<br>Di lokasi asal: ${esc(info)}`;
  // auto pilih rak asal yang ada stok
  if (pos.length) $('#trfRakAsal').value = pos[0].rak_id;
}

function tambahItemTrf() {
  if (!trfAktif) { toast('Buat transfer dulu'); return; }
  if (!trfProdukTerpilih) { toast('Pilih produk dulu'); return; }
  const rak_asal = $('#trfRakAsal').value;
  const rak_tujuan = $('#trfRakTujuan').value;
  const qty = Number($('#trfQty').value);
  if (!rak_asal || !rak_tujuan) { toast('Pilih rak asal & tujuan'); return; }
  if (!qty || qty <= 0) { toast('Jumlah tidak valid'); return; }

  const pos = GK.posisiProduk(trfProdukTerpilih.id).find(x => x.rak_id === rak_asal);
  const stok = pos ? Number(pos.qty) : 0;
  if (qty > stok) { toast(`Stok di rak asal hanya ${stok} pcs`); return; }

  GK.transferItemTambah(trfAktif, trfProdukTerpilih.id, rak_asal, rak_tujuan, qty);
  toast(`✅ ${qty} pcs ditambahkan ke transfer`);
  $('#trfQty').value = 1;
  $('#trfProduk').value = '';
  $('#trfProdukInfo').innerHTML = '';
  trfProdukTerpilih = null;
  renderTrfItem();
  renderTransfer();
}

function renderTrfItem() {
  const items = GK.transferItem(trfAktif);
  $('#trfItemList').innerHTML = items.length
    ? items.map(it => {
        const p = GK.produkList().find(x => x.id === it.produk_id);
        return `<div class="item">
          <div class="item-top">
            <div><div class="item-judul">${esc(p ? p.nama : '?')}${p && p.varian ? ' — ' + esc(p.varian) : ''}</div>
            <div class="item-sub">${esc(GK.rakLengkap(it.rak_asal).label)} → ${esc(GK.rakLengkap(it.rak_tujuan).label)}</div></div>
            <span class="badge badge-biru">${it.qty_kirim} pcs</span>
          </div>
        </div>`;
      }).join('')
    : '<div class="empty">Belum ada item. Tambahkan di atas.</div>';
}

function bukaTerima(id) {
  const t = GK.transferAmbil(id);
  const items = GK.transferItem(id);
  const dr = GK.lokasiList().find(l => l.id === t.dari_lokasi);
  const ke = GK.lokasiList().find(l => l.id === t.ke_lokasi);
  const html = `
    <p style="margin-top:0"><b>${esc(t.kode)}</b><br>
    ${esc(dr ? dr.nama : '?')} → ${esc(ke ? ke.nama : '?')}</p>
    <p style="font-size:13px;color:#64748b">Hitung fisik barang yang diterima. Kosongkan jika sesuai.</p>
    <div id="terimaRows">
    ${items.map(it => {
      const p = GK.produkList().find(x => x.id === it.produk_id);
      return `<div style="display:flex;align-items:center;gap:8px;padding:9px 0;border-bottom:1px solid #eee">
        <div style="flex:1">
          <div style="font-weight:600;font-size:13px">${esc(p ? p.nama : '?')}${p && p.varian ? ' — ' + esc(p.varian) : ''}</div>
          <div style="font-size:11px;color:#64748b">kirim: <b>${it.qty_kirim}</b> pcs → ${esc(GK.rakLengkap(it.rak_tujuan).label)}</div>
        </div>
        <input type="number" inputmode="numeric" placeholder="${it.qty_kirim}" value="${it.qty_kirim}"
               data-item="${it.id}" class="input-terima" style="width:72px;text-align:center;font-weight:700">
      </div>`;
    }).join('')}
    </div>
    <button class="btn-primary" onclick="konfirmasiTerima('${id}')">✓ Konfirmasi Penerimaan</button>`;
  modal('Terima Transfer', html);
}

function konfirmasiTerima(id) {
  const map = {};
  $$('.input-terima').forEach(inp => { map[inp.dataset.item] = Number(inp.value); });
  const hasil = GK.transferTerima(id, map);
  if (!hasil || !hasil.ok) { toast('⚠️ ' + (hasil ? hasil.pesan : 'Gagal menerima')); return; }
  const t = hasil.transfer;
  tutupModal();
  toast(t.status === 'Selesai' ? '✅ Transfer selesai — cocok' : '⚠️ Transfer diterima dengan selisih');
  renderTransfer();
  renderBeranda();
  segarkanBadgeNotif();
}

function batalTrf(id) {
  konfirmasi('Batalkan transfer ini?\n\nStok akan dikembalikan ke rak asal.', 'Batalkan Transfer', function () {
    GK.transferBatal(id);
    toast('Transfer dibatalkan');
    renderTransfer();
  }, 'Batalkan');
}

function lihatTrf(id) {
  const t = GK.transferAmbil(id);
  const items = GK.transferItem(id);
  const html = '<table style="width:100%;border-collapse:collapse;font-size:13px">' +
    '<tr style="background:#f1f5f9"><th style="text-align:left;padding:6px">Produk</th><th>Kirim</th><th>Terima</th><th>Sel</th></tr>' +
    items.map(it => {
      const p = GK.produkList().find(x => x.id === it.produk_id);
      const sel = it.selisih;
      const w = sel === 0 ? '#15803d' : '#b91c1c';
      return `<tr><td style="padding:6px;border-bottom:1px solid #eee">${esc(p ? p.nama : '?')}<br><span style="font-size:11px;color:#64748b">${esc(p ? p.sku : '')}</span></td>
        <td style="text-align:center">${it.qty_kirim}</td>
        <td style="text-align:center">${it.qty_terima === null ? '—' : it.qty_terima}</td>
        <td style="text-align:center;font-weight:700;color:${w}">${sel === null ? '—' : (sel > 0 ? '+' : '') + sel}</td></tr>`;
    }).join('') + '</table>';
  modal('Detail ' + t.kode, html);
}

/* ---------- NOTIFIKASI ---------- */
function segarkanBadgeNotif() {
  const n = GK.notifJumlah();
  const b = $('#badgeNotif');
  if (!b) return;
  b.textContent = n;
  b.classList.toggle('tampil', n > 0);
}

function renderNotif() {
  const list = GK.notifList();
  $('#listNotif').innerHTML = list.length ? list.slice(0, 40).map(n => {
    const ico = n.jenis === 'transfer' ? '🔁' : n.jenis === 'opname' ? '📋' : n.jenis === 'selisih' ? '⚠️' : '🔔';
    return `<div class="item" style="${n.dibaca ? 'opacity:.6' : ''}">
      <div class="item-top">
        <div>
          <div class="item-judul">${ico} ${esc(n.judul)}</div>
          <div class="item-sub">${esc(n.pesan)}</div>
        </div>
        ${n.dibaca ? '' : '<span class="badge badge-merah">Baru</span>'}
      </div>
      <div class="item-sub">${new Date(n.waktu).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
    </div>`;
  }).join('') : '<div class="empty">Tidak ada notifikasi.</div>';

  // jadwal opname
  const jd = GK.jadwalList();
  $('#listJadwal').innerHTML = jd.length ? jd.map(j => {
    const lok = GK.lokasiList().find(l => l.id === j.lokasi_id);
    const lewat = new Date(j.target_berikut) <= new Date();
    return `<div class="item">
      <div class="item-top">
        <div>
          <div class="item-judul">${esc(j.nama)}</div>
          <div class="item-sub">${esc(lok ? lok.kode : '?')} · ${esc(j.frekuensi)} · ${esc(j.cakupan)}</div>
        </div>
        <span class="badge badge-${lewat ? 'merah' : 'hijau'}">${lewat ? 'Jatuh tempo' : 'Terjadwal'}</span>
      </div>
      <div class="item-sub">Berikutnya: ${new Date(j.target_berikut).toLocaleDateString('id-ID')}</div>
      <button class="btn-mini" style="margin-top:8px" onclick="selesaiJadwal('${j.id}')">✓ Tandai Selesai</button>
      <button class="btn-mini" style="margin-top:8px;background:#fee2e2;color:#b91c1c" onclick="hapusJadwal('${j.id}')">Hapus</button>
    </div>`;
  }).join('') : '<div class="empty">Belum ada jadwal opname.</div>';

  segarkanBadgeNotif();
}

function tambahJadwal() {
  const nama = $('#jdNama').value.trim();
  if (!nama) { toast('Isi nama jadwal'); return; }
  const lok = GK.getLokasiAktif() || (GK.lokasiList()[0] || {}).id;
  if (!lok) { toast('Buat lokasi dulu'); return; }
  GK.jadwalTambah(lok, nama, $('#jdFrekuensi').value, $('#jdCakupan').value.trim());
  $('#jdNama').value = ''; $('#jdCakupan').value = '';
  toast('Jadwal ditambahkan');
  renderNotif();
}
function selesaiJadwal(id) { GK.jadwalSelesai(id); toast('Jadwal direset ke periode berikutnya'); renderNotif(); }
function hapusJadwal(id) {
  konfirmasi('Hapus jadwal opname ini?', 'Hapus Jadwal', function () {
    GK.jadwalHapus(id); renderNotif();
  }, 'Hapus');
}

/* jalankan cek pengingat → tulis ke notifikasi (sekali per hari) */
function jalankanPengingat() {
  const kunci = 'gk_pengingat_' + new Date().toISOString().slice(0, 10);
  if (localStorage.getItem(kunci)) return;
  const daftar = GK.cekPengingat();
  daftar.forEach(d => GK.notifTambah(d.jenis, d.judul, d.pesan, d.ref));
  localStorage.setItem(kunci, '1');
  segarkanBadgeNotif();
}

/* ============================================================
   app.js — RILIS 3 : Pindah Rak (dalam lokasi yang sama)
   Operasi atomik: kurangi asal + tambah tujuan sekaligus.
   ============================================================ */

let pdKeranjang = {};   // {produk_id: qty}

/* ---------- PINDAH RAK ---------- */
/* Inisialisasi halaman pindah rak — hanya saat halaman dibuka */
function renderPindah() {
  const lokId = GK.getLokasiAktif();
  isiPilihanRak($('#pdRakAsal'), null, lokId);
  isiPilihanRak($('#pdRakTujuan'), null, lokId);
  pdKeranjang = {};

  // pastikan rak asal != tujuan + tandai yang tidak bisa
  tandaiRakSama();
  pastikanRakBerbeda();

  // tampilkan isi rak asal
  renderIsiRakPindah();
  renderKeranjangPindah();
  renderRiwayatPindah();

  // panel pindah level
  lvTerpilih = null;
  renderPindahLevel();
}

/* ============================================================
   TRANSFER — dropdown rak asal & tujuan
   ============================================================ */
/* tandai rak tujuan yang sama dengan rak asal (transfer dalam 1 lokasi) */
function tandaiRakTujuanTransfer() {
  const asal = $('#trfRakAsal'), tujuan = $('#trfRakTujuan');
  if (!asal || !tujuan) return;
  const a = asal.value;
  Array.from(tujuan.options).forEach(o => {
    const sama = o.value === a;
    o.disabled = sama;
    if (sama && !/— tidak bisa/.test(o.text)) o.text = o.text + ' — tidak bisa';
    else if (!sama) o.text = o.text.replace(' — tidak bisa', '');
  });
  if (tujuan.value === a) {
    const lain = Array.from(tujuan.options).find(o => o.value !== a && !o.disabled);
    if (lain) tujuan.value = lain.value;
    toast('⚠️ Rak tujuan tidak boleh sama dengan rak asal');
  }
}

/* saat rak asal transfer diganti */
function gantiRakAsalTransfer() {
  tandaiRakTujuanTransfer();
  segarkanTrfAsal();
}

/* saat rak tujuan transfer diganti */
function gantiRakTujuanTransfer() {
  const asal = $('#trfRakAsal'), tujuan = $('#trfRakTujuan');
  if (asal && tujuan && asal.value === tujuan.value) {
    toast('⚠️ Rak tujuan tidak boleh sama dengan rak asal');
    tandaiRakTujuanTransfer();
  }
}

/* perbarui info stok di rak asal setelah rak diganti
   (tanpa membangun ulang dropdown) */
function segarkanTrfAsal() {
  const rakId = $('#trfRakAsal') ? $('#trfRakAsal').value : '';
  const info = $('#trfProdukInfo');
  if (info) info.innerHTML = '';       // info produk lama tidak relevan lagi
  trfProdukTerpilih = null;
  if ($('#trfProduk')) $('#trfProduk').value = '';
  if ($('#trfQty')) $('#trfQty').value = 1;
  const rakTujuan = $('#trfRakTujuan') ? $('#trfRakTujuan').value : '';
  if (rakId && rakTujuan && rakId === rakTujuan) tandaiRakTujuanTransfer();
}

/* saat lokasi ASAL transfer diganti → rak asal menyesuaikan */
function gantiLokasiTransfer() {
  const dari = $('#trfDari').value;
  isiPilihanRak($('#trfRakAsal'), null, dari);
  // jangan biarkan tujuan == asal
  if ($('#trfKe').value === dari) {
    const lain = GK.lokasiBoleh().find(l => l.id !== dari);
    if (lain) {
      $('#trfKe').value = lain.id;
      isiPilihanRak($('#trfRakTujuan'), null, lain.id);
    }
  }
  tandaiRakTujuanTransfer();
  segarkanTrfAsal();
}

/* saat lokasi TUJUAN transfer diganti → rak tujuan menyesuaikan */
function gantiLokasiTujuanTransfer() {
  const ke = $('#trfKe').value;
  isiPilihanRak($('#trfRakTujuan'), null, ke);
  tandaiRakTujuanTransfer();
}

/* Saat rak asal diganti — JANGAN bangun ulang dropdown */
function gantiRakAsal() {
  pdKeranjang = {};                    // keranjang dikosongkan (barang beda rak)
  renderKeranjangPindah();
  renderIsiRakPindah();                // perbarui isi raknya
  tandaiRakSama();                     // tandai rak tujuan yang sama (tidak bisa dipilih)
  const asal = $('#pdRakAsal').value;
  const tujuan = $('#pdRakTujuan').value;
  if (asal === tujuan) {
    // pilih otomatis rak lain supaya user tidak bingung
    const lain = semuaRak().find(r => r.id !== asal);
    if (lain) {
      $('#pdRakTujuan').value = lain.id;
      toast('Rak tujuan disesuaikan (tidak boleh sama dengan rak asal)');
    }
  }
}

/* Pastikan rak tujuan tidak sama dengan rak asal.
   Kalau sama → beri tahu dengan jelas, JANGAN diam-diam dibalikkan. */
function pastikanRakBerbeda() {
  const asal = $('#pdRakAsal').value;
  const tujuan = $('#pdRakTujuan').value;
  if (!asal || !tujuan) return;

  if (asal === tujuan) {
    const lab = GK.rakLengkap(asal).label;
    toast(`⚠️ Rak tujuan tidak boleh sama dengan rak asal (${lab})`);
    // tunjukkan daftar rak yang bisa dipilih
    tandaiRakSama();
    return;
  }
  bersihkanTandaRakSama();
}

/* tandai opsi rak yang sama dengan rak asal */
function tandaiRakSama() {
  const asal = $('#pdRakAsal').value;
  const sel = $('#pdRakTujuan');
  Array.from(sel.options).forEach(o => {
    if (o.value === asal) {
      o.disabled = true;
      if (!/\s— tidak bisa/.test(o.text)) o.text = o.text + ' — tidak bisa';
    } else {
      o.disabled = false;
      o.text = o.text.replace(' — tidak bisa', '');
    }
  });
}
function bersihkanTandaRakSama() {
  const sel = $('#pdRakTujuan');
  if (!sel) return;
  Array.from(sel.options).forEach(o => {
    o.disabled = false;
    o.text = o.text.replace(' — tidak bisa', '');
  });
}

/* saat rak asal pindah-rak diganti, tujuan tetap satu lokasi */
function gantiRakAsalLokal() {
  gantiRakAsal();
  const lokId = GK.getLokasiAktif();
  const asal = $('#pdRakAsal').value;
  // pastikan rak tujuan masih di lokasi yang sama
  const tujuanSekarang = $('#pdRakTujuan').value;
  const masih = rakLokasi(lokId).some(r => r.id === tujuanSekarang);
  if (!masih) {
    isiPilihanRak($('#pdRakTujuan'), null, lokId);
    tandaiRakSama();
    pastikanRakBerbeda();
  }
  renderIsiRakPindah();
  renderKeranjangPindah();
}

function renderIsiRakPindah() {
  const rak_id = $('#pdRakAsal').value;
  const el = $('#pdIsiRak');
  if (!rak_id) { el.innerHTML = '<div class="empty">Pilih rak asal dulu.</div>'; return; }
  const pos = GK.posisiDiRak(rak_id).filter(p => Number(p.qty) > 0);
  if (!pos.length) {
    const info = GK.rakLengkap(rak_id);
    el.innerHTML = `<div class="empty">Rak <b>${esc(info.label)}</b> kosong.<br>Pilih rak lain.</div>`;
    return;
  }

  /* satu produk bisa ada di beberapa level → satukan jadi SATU baris.
     Dulu baris per posisi, tapi pdKeranjang di-key produk_id, jadi satu produk
     di 2 level jadi 2 baris yang berbagi 1 nilai → checkbox & jumlah ngaco.
     Level tetap ditampilkan; pindahRak ambil dari level terendah. */
  const baris = [];
  pos.forEach(p => {
    const b = baris.find(x => x.produk_id === p.produk_id);
    const lv = Number(p.level) || 1;
    if (b) { b.qty += Number(p.qty) || 0; if (b.lv.indexOf(lv) < 0) b.lv.push(lv); }
    else baris.push({ produk_id: p.produk_id, qty: Number(p.qty) || 0, lv: [lv] });
  });

  el.innerHTML = baris.map(b => {
    const prod = GK.produkList().find(x => x.id === b.produk_id);
    if (!prod) return '';
    const cek = pdKeranjang[prod.id] !== undefined;
    const qtyVal = cek ? pdKeranjang[prod.id] : b.qty;
    const lv = b.lv.slice().sort((x, y) => x - y).map(n => 'L' + n).join(', ');
    return `<div class="pindah-row ${cek ? 'terpilih' : ''}">
      <input type="checkbox" data-prod="${prod.id}" data-max="${b.qty}" class="pd-cek" ${cek ? 'checked' : ''}>
      <div class="info">
        <div class="item-judul" style="font-size:13px">${esc(prod.nama)}${prod.varian ? ' — ' + esc(prod.varian) : ''}</div>
        <div class="item-sub"><span class="item-sku">${esc(prod.sku)}</span> tersedia: <b>${b.qty}</b> pcs
          · <b>${lv}</b></div>
      </div>
      <input type="number" inputmode="numeric" value="${qtyVal}" min="1" max="${b.qty}"
             data-prod="${prod.id}" data-max="${b.qty}" class="pd-qty">
    </div>`;
  }).join('');

  // pasang event
  $$('.pd-cek').forEach(c => {
    c.onchange = () => {
      const pid = c.dataset.prod;
      if (c.checked) pdKeranjang[pid] = Number(c.dataset.max);
      else delete pdKeranjang[pid];
      renderIsiRakPindah();
      renderKeranjangPindah();
    };
  });
  $$('.pd-qty').forEach(q => {
    q.onblur = () => {
      const pid = q.dataset.prod;
      let v = Number(q.value);
      const max = Number(q.dataset.max);
      if (!v || v <= 0) v = 1;
      if (v > max) { v = max; toast(`Maksimal ${max} pcs`); q.value = v; }
      if (pdKeranjang[pid] !== undefined) { pdKeranjang[pid] = v; renderKeranjangPindah(); }
    };
    q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); q.blur(); } };
  });
}

function renderKeranjangPindah() {
  const ids = Object.keys(pdKeranjang);
  const el = $('#pdKeranjang');
  if (!ids.length) {
    el.innerHTML = '<div class="empty">Centang barang di atas untuk dipindah.</div>';
    return;
  }
  el.innerHTML = ids.map(pid => {
    const prod = GK.produkList().find(x => x.id === pid);
    if (!prod) return '';
    return `<div class="item">
      <div class="item-top">
        <div class="item-judul">${esc(prod.nama)}${prod.varian ? ' — ' + esc(prod.varian) : ''}</div>
        <span class="badge badge-biru">${pdKeranjang[pid]} pcs</span>
      </div>
      <div class="item-sub"><span class="item-sku">${esc(prod.sku)}</span></div>
    </div>`;
  }).join('') + `<div class="item" style="background:var(--biru-muda);border-color:var(--biru-terang)">
      <div class="item-top">
        <div class="item-judul">Total dipindah</div>
        <span class="badge badge-hijau">${ids.reduce((s, k) => s + Number(pdKeranjang[k]), 0)} pcs</span>
      </div>
    </div>`;
}

function prosesPindah() {
  const rak_asal = $('#pdRakAsal').value;
  const rak_tujuan = $('#pdRakTujuan').value;
  const catatan = $('#pdCatatan').value.trim();
  const ids = Object.keys(pdKeranjang);

  if (!rak_asal || !rak_tujuan) { toast('Pilih rak asal & tujuan'); return; }
  if (rak_asal === rak_tujuan) { toast('Rak asal & tujuan sama'); return; }
  if (!ids.length) { toast('Centang barang yang mau dipindah'); return; }

  const labAsal = GK.rakLengkap(rak_asal).label;
  const labTujuan = GK.rakLengkap(rak_tujuan).label;
  const total = ids.reduce((s, k) => s + Number(pdKeranjang[k]), 0);
  const daftar = ids.map(pid => ({ produk_id: pid, rak_asal, qty: pdKeranjang[pid] }));

  konfirmasi(`Pindahkan ${ids.length} jenis barang (${total} pcs)\n\n${labAsal}  →  ${labTujuan}\n\nLanjutkan?`,
    'Pindah Rak', function () {
      const hasil = GK.pindahRakMassal(daftar, rak_tujuan, catatan);
      if (hasil.gagal) {
        toast(`⚠️ ${hasil.sukses} berhasil, ${hasil.gagal} gagal`);
      } else {
        toast(`✅ ${hasil.sukses} barang dipindah ke ${labTujuan}`);
      }
      $('#pdCatatan').value = '';
      renderPindah();
    }, 'Pindahkan');
}

/* Baris riwayat PINDAH — dipakai bersama oleh Pindah Rak & Pindah Level.
   Dulu tiap menu menulis ke #pdRiwayat sendiri-sendiri, dan
   renderRiwayatLevel() dipanggil belakangan sehingga MENIMPA isi #pdRiwayat.
   Akibatnya panel berlabel "Riwayat Pindah Rak" ikut menampilkan baris
   "Pindah Level" — user mengira ada mutasi pindah rak yang tidak pernah terjadi.
   Sekarang satu helper + dua elemen terpisah, jadi isinya tidak bisa berbeda lagi. */
function barisMutasiPindah(m, ikon) {
  const p = GK.produkList().find(x => x.id === m.produk_id);
  /* Produk yang sudah dihapus tetap punya riwayat. Dulu tampil '?' polos,
     jadi user tidak tahu baris itu milik barang apa. */
  const nama = p ? esc(p.nama) + (p.varian ? ' — ' + esc(p.varian) : '')
    : `<span style="color:#f59e0b">⚠️ produk terhapus (${esc(m.produk_id || 'tanpa id')})</span>`;
  const waktu = new Date(m.waktu).toLocaleString('id-ID',
    { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  return `<div class="item">
    <div class="item-top">
      <div class="item-judul">${ikon} ${nama}</div>
      <span class="badge badge-biru">${esc(m.qty)} pcs</span>
    </div>
    <div class="item-sub">${esc(m.tipe)} · ${esc(m.dari_label || '?')} → <b>${esc(m.ke_label || '?')}</b></div>
    <div class="item-sub">${waktu} · ${esc(m.oleh)}</div>
    ${m.alasan ? '<div class="item-sub">📝 ' + esc(m.alasan) + '</div>' : ''}
  </div>`;
}

function renderRiwayatPindah() {
  const r = GK.riwayatPindah(12);
  const el = $('#pdRiwayat');
  if (!el) return;
  el.innerHTML = r.length ? r.map(m => barisMutasiPindah(m, '↔️')).join('')
    : '<div class="empty">Belum ada riwayat pindah rak.</div>';
}

/* ============================================================
   app.js — PINDAH LEVEL (dalam rak yang sama)
   ============================================================ */

let lvTerpilih = null;   // {produk_id, level, qty}

function renderPindahLevel() {
  const selRak = $('#lvRak');
  isiPilihanRak(selRak);
  renderIsiLevel();
  renderPilihanLevelTujuan();
  renderRiwayatLevel();
}

function renderIsiLevel() {
  const rak_id = $('#lvRak').value;
  const el = $('#lvIsi');
  if (!rak_id) { el.innerHTML = '<div class="empty">Pilih rak dulu.</div>'; return; }
  const perLevel = GK.isiRakPerLevel(rak_id);
  if (!perLevel.some(l => l.isi.length)) {
    el.innerHTML = '<div class="empty">Rak ini kosong.</div>';
    return;
  }
  el.innerHTML = perLevel.map(l => `
    <div class="level-blok">
      <div class="level-head">
        <span>Level ${l.level}</span>
        <span class="jml">${l.total} pcs${l.pakaiKotak ? ' · ' + l.kotak.filter(k => k.slot).length + ' kotak' : ''}</span>
      </div>
      <div class="level-isi">
        ${l.isi.length ? l.kotak.map(kt => `
          ${kt.slot ? `<div class="kotak-label">📦 Kotak ${esc(kt.slot)} <span class="jml">${kt.total} pcs</span></div>` : ''}
          ${kt.isi.map(x => {
            const dipilih = lvTerpilih && lvTerpilih.produk_id === x.produk_id && Number(lvTerpilih.level) === l.level && (lvTerpilih.slot || '') === (x.slot || '');
            /* produk yang sama bisa ada di beberapa level → sebutkan level lain
               supaya tidak tertukar saat memilih */
            const lain = perLevel.filter(o => o.level !== l.level &&
              o.isi.some(y => y.produk_id === x.produk_id)).map(o => o.level).sort((a, b) => a - b);
            return `<div class="lv-item" style="${dipilih ? 'background:#e8f0fc;border-radius:6px;padding-left:6px' : ''}">
              <div class="nm">${esc(x.produk.nama)}${x.produk.varian ? ' — ' + esc(x.produk.varian) : ''}
                <div class="item-sub" style="margin-top:2px"><span class="item-sku">${esc(x.produk.sku)}</span></div>
              </div>
              <span class="qt">${x.qty} pcs<div class="item-sub" style="margin-top:2px">
                <b>L${l.level}</b>${lain.length ? ' · juga di L' + lain.join(', L') : ''}</div></span>
              <button class="btn-mini" onclick="pilihLevel('${x.produk_id}',${l.level},${x.qty},'${esc(x.slot || '')}')">Pilih</button>
            </div>`;
          }).join('')}
        `).join('') : '<div class="level-kosong">— kosong —</div>'}
      </div>
    </div>`).join('');

  if (lvTerpilih) {
    el.insertAdjacentHTML('afterbegin', `<div class="item" style="background:var(--biru-muda);border-color:var(--biru-terang)">
      <div class="item-top">
        <div class="item-judul">Akan dipindah</div>
        <span class="badge badge-biru">Level ${lvTerpilih.level}${lvTerpilih.slot ? '/K' + esc(lvTerpilih.slot) : ''} → ?</span>
      </div>
      <div class="item-sub" id="lvRingkas">${esc(namaProduk(lvTerpilih.produk_id))} · ${lvTerpilih.qty} pcs${lvTerpilih.slot ? ' · Kotak ' + esc(lvTerpilih.slot) : ''}</div>
    </div>`);
  }
}

function namaProduk(pid) {
  const p = GK.produkList().find(x => x.id === pid);
  return p ? p.nama + (p.varian ? ' — ' + p.varian : '') : '?';
}

function renderPilihanLevelTujuan() {
  const rak_id = $('#lvRak').value;
  const sel = $('#lvTujuan');
  const rak = GK.rakList().find(r => r.id === rak_id);
  const n = rak ? Number(rak.level_count) || 1 : 1;
  let html = '';
  for (let i = 1; i <= n; i++) {
    const dari = lvTerpilih && Number(lvTerpilih.level) === i;
    html += `<option value="${i}" ${dari ? 'disabled' : ''}>Level ${i}${dari ? ' (asal)' : ''}</option>`;
  }
  sel.innerHTML = html;
  if (lvTerpilih && Number(sel.value) === Number(lvTerpilih.level)) {
    const lain = Array.from(sel.options).find(o => !o.disabled);
    if (lain) sel.value = lain.value;
  }
}

function pilihLevel(produk_id, level, qty, slot) {
  const sl = slot || '';
  if (lvTerpilih && lvTerpilih.produk_id === produk_id && Number(lvTerpilih.level) === Number(level) && (lvTerpilih.slot || '') === sl) {
    lvTerpilih = null;  // batal
  } else {
    lvTerpilih = { produk_id, level: Number(level), qty: Number(qty), max: Number(qty), slot: sl };
    const elSlot = $('#lvSlotTujuan');
    if (elSlot && !elSlot.value) elSlot.value = sl;
  }
  renderIsiLevel();
  renderPilihanLevelTujuan();
}

function prosesPindahLevel() {
  if (!lvTerpilih) { toast('Pilih barang dulu (tombol Pilih)'); return; }
  const rak_id = $('#lvRak').value;
  const tujuan = Number($('#lvTujuan').value);
  const catatan = $('#lvCatatan').value.trim();

  if (tujuan === lvTerpilih.level) { toast('Level tujuan sama dengan asal'); return; }

  const rak = GK.rakList().find(r => r.id === rak_id);
  const n = rak ? Number(rak.level_count) || 1 : 1;
  if (tujuan < 1 || tujuan > n) { toast(`Level tujuan harus 1–${n}`); return; }

  // tanya jumlah kalau stok lebih dari 1
  let qty = lvTerpilih.max;
  if (lvTerpilih.max > 1) {
    const jawab = prompt(`Berapa yang dipindah? (1–${lvTerpilih.max})`, String(lvTerpilih.max));
    if (jawab === null) return;
    qty = Number(jawab);
    if (!qty || qty <= 0 || qty > lvTerpilih.max) { toast('Jumlah tidak valid'); return; }
  }

  const lab = GK.rakLengkap(rak_id).label;
  konfirmasi(`Pindahkan ${qty} pcs\n\n${esc(namaProduk(lvTerpilih.produk_id))}\n${lab} · Level ${lvTerpilih.level} → Level ${tujuan}`,
    'Pindah Level', function () {
      const slotTujuan = ($('#lvSlotTujuan').value || '').trim().toUpperCase();
      const r = GK.pindahLevel(lvTerpilih.produk_id, rak_id, lvTerpilih.level, tujuan, qty, catatan, lvTerpilih.slot, slotTujuan);
      if (r.ok) {
        toast(`✅ ${qty} pcs dipindah ke Level ${tujuan}${slotTujuan ? ' · Kotak ' + slotTujuan : ''}`);
        lvTerpilih = null;
        $('#lvCatatan').value = '';
        $('#lvSlotTujuan').value = '';
        renderIsiLevel();
        renderPilihanLevelTujuan();
        renderRiwayatLevel();
      } else {
        toast('⚠️ ' + r.pesan);
      }
    }, 'Pindahkan');
}

function renderRiwayatLevel() {
  const el = $('#lvRiwayat');
  if (!el) return;
  const r = GK.riwayatPindahLevel(10);
  el.innerHTML = r.length ? r.map(m => barisMutasiPindah(m, '🎯')).join('')
    : '<div class="empty">Belum ada riwayat pindah level.</div>';
}

/* ============================================================
   app.js — LABEL QR RAK + SCAN RAK
   Tujuan: minim salah input — staf scan QR yang nempel di rak,
   rak langsung terisi otomatis.
   ============================================================ */

/* QR berisi KODE rak saja (mis. "KWSN-B-B1") supaya pendek & mudah dibaca */
function kodeQRRak(rak_id) { return GK.rakLengkap(rak_id).label; }

/* cari rak dari hasil scan — HANYA lokasi aktif (terkunci per cabang) */
function rakDariScan(teks) {
  const t = String(teks).trim().toUpperCase();
  if (!t) return null;
  const semua = semuaRak(GK.getLokasiAktif());
  // cocokkan label lengkap dulu
  let r = semua.find(x => x.label.toUpperCase() === t);
  if (r) return r;
  // lalu kode rak saja
  r = semua.find(x => (x.kode || '').toUpperCase() === t);
  if (r) return r;
  // label tanpa kode lokasi (mis. "B-B1")
  r = semua.find(x => x.label.toUpperCase().endsWith('-' + t));
  if (r) return r;
  // terakhir: mengandung, tetap hanya di cabang ini
  return semua.find(x => x.label.toUpperCase().includes(t)) || null;
}

/* ---------- CETAK LABEL ---------- */
function renderLabel() {
  isiPilihanRak($('#lbRak'), $('#lbRak').value, GK.getLokasiAktif());
  const jml = semuaRak().length;
  $('#lbJumlahRak').textContent = jml;
  tampilkanPreviewLabel();
}

function tampilkanPreviewLabel() {
  const rak_id = $('#lbRak').value;
  const el = $('#lbPreview');
  if (!rak_id) { el.innerHTML = '<div class="empty">Pilih rak dulu.</div>'; return; }
  el.innerHTML = kartuLabel(rak_id, 140);
}

function kartuLabel(rak_id, px) {
  const r = GK.rakLengkap(rak_id);
  const kode = r.label;
  const div = document.createElement('div');
  QR.gambar(div, kode, px);
  const svg = div.innerHTML;
  return `<div class="label-kartu" style="display:inline-block;text-align:center;padding:12px;border:1px solid #dbe2ea;border-radius:10px;background:#fff">
    ${svg}
    <div style="font-weight:800;font-size:16px;margin-top:8px;font-family:ui-monospace,monospace">${esc(kode)}</div>
    <div style="font-size:12px;color:#64748b;margin-top:2px">${esc(r.rak.nama)}${r.lokasi ? ' · ' + esc(r.lokasi.nama) : ''}</div>
  </div>`;
}

function cetakSatuLabel() {
  const rak_id = $('#lbRak').value;
  if (!rak_id) { toast('Pilih rak dulu'); return; }
  const uk = $('#lbUkuran').value;
  const px = uk === 'kecil' ? 130 : uk === 'besar' ? 260 : 190;
  const cm = uk === 'kecil' ? '5cm' : uk === 'besar' ? '10cm' : '7cm';
  const r = GK.rakLengkap(rak_id);
  const div = document.createElement('div');
  QR.gambar(div, r.label, px);

  const w = window.open('', '_blank');
  if (!w) { toast('Izinkan popup untuk mencetak'); return; }
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Label ${r.label}</title>
    <style>
      body{font-family:-apple-system,sans-serif;margin:0;padding:16px;text-align:center}
      .kartu{width:${cm};display:inline-block;text-align:center;border:1.5px dashed #999;border-radius:8px;padding:10px;page-break-inside:avoid}
      .kode{font-weight:800;font-size:${uk === 'kecil' ? 13 : uk === 'besar' ? 20 : 16}px;font-family:ui-monospace,monospace;margin-top:6px}
      .nm{font-size:11px;color:#555;margin-top:2px}
      @media print{.kartu{border:0}}
    </style></head><body>
    <div class="kartu">${div.innerHTML}<div class="kode">${esc(r.label)}</div><div class="nm">${esc(r.rak.nama)}${r.lokasi ? '<br>' + esc(r.lokasi.nama) : ''}</div></div>
    <script>setTimeout(()=>window.print(),400)<\/script>
    </body></html>`);
  w.document.close();
}

function cetakSemuaLabel() {
  const list = semuaRak();
  if (!list.length) { toast('Belum ada rak'); return; }
  const uk = $('#lbUkuran').value;
  const px = uk === 'kecil' ? 110 : uk === 'besar' ? 200 : 150;
  const cm = uk === 'kecil' ? '5cm' : uk === 'besar' ? '10cm' : '7cm';

  let kartu = '';
  list.forEach(r => {
    const div = document.createElement('div');
    QR.gambar(div, r.label, px);
    kartu += `<div class="kartu">${div.innerHTML}
      <div class="kode">${esc(r.label)}</div>
      <div class="nm">${esc(r.rak.nama)}${r.lokasi ? '<br>' + esc(r.lokasi.nama) : ''}</div></div>`;
  });

  const w = window.open('', '_blank');
  if (!w) { toast('Izinkan popup untuk mencetak'); return; }
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Label Semua Rak</title>
    <style>
      body{font-family:-apple-system,sans-serif;margin:0;padding:10px;display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-start}
      .kartu{width:${cm};text-align:center;border:1.5px dashed #999;border-radius:8px;padding:8px;page-break-inside:avoid;box-sizing:border-box}
      .kode{font-weight:800;font-size:${uk === 'kecil' ? 12 : 15}px;font-family:ui-monospace,monospace;margin-top:5px}
      .nm{font-size:10px;color:#555;margin-top:2px}
      @media print{.kartu{border:0}}
    </style></head><body>${kartu}
    <script>setTimeout(()=>window.print(),600)<\/script>
    </body></html>`);
  w.document.close();

  $('#lbPreviewSemua').innerHTML = `<div class="hint">${list.length} label disiapkan untuk dicetak.</div>`;
}

/* ---------- AKSI SCAN RAK ---------- */
function isiRakDariScan(inputId, selectId, infoId) {
  const inp = $(inputId);
  inp.focus();
  const kata = inp.value.trim();
  if (!kata) { toast('Scan QR rak dulu'); return; }
  const r = rakDariScan(kata);
  if (!r) { toast(`QR "${kata}" tidak dikenali sebagai rak`); return; }
  /* sesi opname bercakupan → tolak rak luar cakupan (termasuk QR). */
  if (selectId === '#opnameRak' && opnameTerpilih) {
    const o = GK.opnameList().find(x => x.id === opnameTerpilih);
    const cak = cakupanSesi(o);
    if (cak) {
      const diDalam = cak.tipe === 'rak' ? r.id === cak.id
        : (GK.rakListLokasi(o.lokasi_id).find(x => x.id === r.id) || {}).zona_id === cak.id;
      if (!diDalam) { toast('⚠️ Rak ini di luar cakupan sesi (' + (o.cakupan || '') + ')'); return; }
    }
  }
  $(selectId).value = r.id;
  $(selectId).dispatchEvent(new Event('change', { bubbles: true }));
  inp.value = '';
  toast('📍 ' + r.label);
  if (infoId && $(infoId)) $(infoId).innerHTML = `<b>📍 ${esc(r.label)}</b> — ${esc(r.nama)}`;
}

function pasangScanRak() {
  const peta = [
    ['#pdScanRak', '#pdRakAsal', null],
    ['#pdScanTujuan', '#pdRakTujuan', null],
    ['#lvScanRak', '#lvRak', null],
    ['#opnameScanRak', '#opnameRak', null],
    ['#masukScanRak', '#masukRak', '#masukProdukInfo'],
    ['#keluarScanRak', '#keluarRak', '#keluarProdukInfo'],
  ];
  peta.forEach(([inp, sel, info]) => {
    if (!$(inp)) return;
    $(inp).addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); isiRakDariScan(inp, sel, info); }
    });
  });
  if ($('#btnPdScanRak')) $('#btnPdScanRak').onclick = () => isiRakDariScan('#pdScanRak', '#pdRakAsal', null);
  if ($('#btnPdScanTujuan')) $('#btnPdScanTujuan').onclick = () => isiRakDariScan('#pdScanTujuan', '#pdRakTujuan', null);
  if ($('#btnLvScanRak')) $('#btnLvScanRak').onclick = () => isiRakDariScan('#lvScanRak', '#lvRak', null);
  if ($('#btnOpnameScanRak')) $('#btnOpnameScanRak').onclick = () => isiRakDariScan('#opnameScanRak', '#opnameRak', null);
  if ($('#btnMasukScanRak')) $('#btnMasukScanRak').onclick = () => isiRakDariScan('#masukScanRak', '#masukRak', '#masukProdukInfo');
  if ($('#btnKeluarScanRak')) $('#btnKeluarScanRak').onclick = () => isiRakDariScan('#keluarScanRak', '#keluarRak', '#keluarProdukInfo');
  /* rak keluar berubah → daftar level berubah (tiap rak punya isi berbeda) */
  if ($('#keluarRak')) $('#keluarRak').addEventListener('change', isiPilihanLevelKeluar);

  if ($('#btnLbCetakSatu')) $('#btnLbCetakSatu').onclick = cetakSatuLabel;
  if ($('#btnLbCetakSemua')) $('#btnLbCetakSemua').onclick = cetakSemuaLabel;

  // peta rak
  if ($('#btnPetaStandar')) $('#btnPetaStandar').onclick = buatRakStandarUI;
  if ($('#petaLokasi')) $('#petaLokasi').addEventListener('change', () => {
    renderPetaIsi();
    pkRakTerpilih = '';
    renderPetakanRak();
    denahMuat($('#petaLokasi').value);
  });
  if ($('#pkRakPilih')) $('#pkRakPilih').addEventListener('change', () => {
    pkRakTerpilih = $('#pkRakPilih').value;
    renderPkRakInfo();
    renderPkDaftarProduk();
  });
  if ($('#pkCariProduk')) $('#pkCariProduk').addEventListener('input', renderPkDaftarProduk);
  if ($('#btnPkSimpan')) $('#btnPkSimpan').onclick = pkSimpan;
  if ($('#btnPkScanRak')) $('#btnPkScanRak').onclick = () => {
    const kata = $('#pkScanRak').value.trim();
    const r = rakDariScan(kata);
    if (!r) { toast('QR rak tidak dikenali'); return; }
    $('#pkRakPilih').value = r.id;
    pkRakTerpilih = r.id;
    $('#pkScanRak').value = '';
    renderPkRakInfo(); renderPkDaftarProduk();
    toast('📍 ' + r.label);
  };
  if ($('#pkScanRak')) $('#pkScanRak').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); $('#btnPkScanRak').click(); }
  });
  if ($('#pkCariProduk')) $('#pkCariProduk').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault();
      const kata = $('#pkCariProduk').value.trim();
      const p = GK.produkByBarcode(kata) || GK.produkCari(kata)[0];
      if (p) { pkToggle(p.id); $('#pkCariProduk').value = ''; }
      else toast('Barang tidak ditemukan');
    }
  });
  if ($('#petaCari')) $('#petaCari').addEventListener('input', renderPetaIsi);
  if ($('#btnPetaSembunyikan')) $('#btnPetaSembunyikan').onclick = () => {
    petaHanyaKosong = !petaHanyaKosong;
    $('#btnPetaSembunyikan').textContent = petaHanyaKosong ? 'Tampilkan semua rak' : 'Tampilkan hanya yang kosong';
    renderPetaIsi();
  };
  if ($('#lbRak')) $('#lbRak').addEventListener('change', tampilkanPreviewLabel);
}

/* ============================================================
   app.js — HAK AKSES (CRUD per lokasi)
   ============================================================ */

function renderHakAkses() {
  // dropdown pengguna aktif
  const sel = $('#haUserAktif');
  const users = GK.userList();
  const aktif = GK.userAktif();
  sel.innerHTML = users.map(u =>
    `<option value="${u.id}" ${aktif && u.id === aktif.id ? 'selected' : ''}>${esc(u.nama)} — ${esc(u.peran)}</option>`
  ).join('');

  // ringkasan hak
  const r = GK.hakRingkas();
  const iko = { 'Lihat': '👁', 'Tambah': '➕', 'Ubah': '✏️', 'Hapus': '🗑' };
  $('#haRingkas').innerHTML = `
    <b>${esc(r.nama)}</b> · ${esc(r.peran)}<br>
    📍 ${esc(r.lokasi)}<br>
    ${r.akses.map(a => (iko[a] || '•') + ' ' + a).join(' &nbsp; ')}`;

  // daftar lokasi untuk pilihan
  $('#haLokasi').innerHTML = GK.lokasiList().length
    ? GK.lokasiList().map(l => `<label class="lok-izin">
        <input type="checkbox" class="ha-lok" value="${l.id}">
        <span>${esc(l.kode)} — ${esc(l.nama)}</span>
      </label>`).join('')
    : '<div class="empty">Belum ada lokasi. Buat di Master Rak dulu.</div>';

  $('#haJumlah').textContent = users.length;
  $('#haDaftar').innerHTML = users.map(u => {
    const peranKls = u.peran === 'Admin' ? 'peran-admin' : u.peran === 'Kepala Gudang' ? 'peran-kepala' : 'peran-staf';
    const lok = u.peran === 'Admin' || !u.lokasi.length
      ? (u.peran === 'Admin' ? 'Semua lokasi' : '⚠️ belum ada lokasi')
      : GK.lokasiList().filter(l => u.lokasi.includes(l.id)).map(l => l.kode).join(', ');
    const aksesNama = {
      'lokasi.tambah': 'Lokasi+', 'lokasi.hapus': 'Lokasi-',
      'zona.tambah': 'Zona+', 'zona.hapus': 'Zona-',
      'rak.tambah': 'Rak+', 'rak.hapus': 'Rak-',
      'produk.tambah': 'Produk+', 'produk.hapus': 'Produk-',
      'mutasi.tambah': 'Stok±', 'opname.tambah': 'Opname', 'opname.tutup': 'TutupOpname',
      'retur.masuk': 'Retur+', 'retur.tentukan': 'Retur✓'
    };
    const akses = Object.keys(u.akses || {}).filter(k => u.akses[k]).map(k => aksesNama[k] || k).join(', ') || '—';
    const sedang = GK.userAktif() && GK.userAktif().id === u.id;
    return `<div class="item">
      <div class="item-top">
        <div>
          <div class="item-judul">${esc(u.nama)} ${sedang ? '<span class="badge badge-hijau">Aktif</span>' : ''}</div>
          <div class="item-sub">@${esc(u.username || '-')} · ${esc(lok)}</div>
        </div>
        <span class="badge-peran ${peranKls}">${esc(u.peran)}</span>
      </div>
      <div class="item-sub">Izin: ${esc(akses)}</div>
      <button class="btn-mini" style="margin-top:8px" onclick="pakaiUser('${u.id}')">Pakai</button>
      <button class="btn-mini" style="margin-top:8px" onclick="resetPin('${u.id}')">🔑 Reset PIN</button>
      ${u.peran !== 'Admin' ? `<button class="btn-mini" style="margin-top:8px;background:#fee2e2;color:#b91c1c" onclick="hapusUser('${u.id}')">Hapus</button>` : ''}
    </div>`;
  }).join('');
}

function pakaiUser(id) {
  GK.userSetAktif(id);
  toast('Pengguna aktif: ' + (GK.userAktif() || {}).nama);
  segarkanLokasiPill();
  renderHakAkses();
}

function hapusUser(id) {
  konfirmasi('Hapus pengguna ini?', 'Hapus Pengguna', function () {
    const r = GK.userHapus(id);
    if (!r.ok) { toast('⚠️ ' + r.pesan); return; }
    toast('Pengguna dihapus');
    renderHakAkses();
  }, 'Hapus');
}

function resetPin(id) {
  const u = GK.userList().find(x => x.id === id);
  if (!u) return;
  const baru = prompt(`PIN baru untuk ${u.nama} (min. 4 angka):`, '');
  if (baru === null) return;
  if (!baru || baru.length < 4) { toast('PIN minimal 4 angka'); return; }
  GK.userUbah(id, { pin: String(baru) });
  toast('🔑 PIN ' + u.nama + ' direset');
  renderHakAkses();
}

function tambahUser() {
  const nama = $('#haNama').value.trim();
  if (!nama) { toast('Isi nama'); return; }
  const peran = $('#haPeran').value;
  const username = $('#haUsername').value.trim() || nama.toLowerCase().replace(/\s+/g, '');
  const lokasi = $$('.ha-lok').filter(c => c.checked).map(c => c.value);
  const akses = {
    'lokasi.tambah': $('#haFiturLokasiTambah').checked,
    'lokasi.hapus': $('#haFiturLokasiHapus').checked,
    'zona.tambah': $('#haFiturZonaTambah').checked,
    'zona.hapus': $('#haFiturZonaHapus').checked,
    'rak.tambah': $('#haFiturRakTambah').checked,
    'rak.hapus': $('#haFiturRakHapus').checked,
    'produk.tambah': $('#haFiturProdukTambah').checked,
    'produk.hapus': $('#haFiturProdukHapus').checked,
    'mutasi.tambah': $('#haFiturMutasiTambah').checked,
    'opname.tambah': $('#haFiturOpnameTambah').checked,
    'opname.tutup': $('#haFiturOpnameTutup').checked,
    'retur.masuk': $('#haFiturReturMasuk').checked,
    'retur.tentukan': $('#haFiturReturTentukan').checked
  };
  if (peran !== 'Admin' && !lokasi.length) {
    toast('Pilih minimal 1 lokasi (atau jadikan Admin)');
    return;
  }
  const pin = $('#haPin').value.trim();
  if (pin && pin.length < 4) { toast('PIN minimal 4 angka'); return; }
  GK.userTambah(nama, username, peran, lokasi, akses, pin || '1234');
  $('#haNama').value = ''; $('#haUsername').value = ''; $('#haPin').value = '';
  toast('Pengguna ditambahkan');
  renderHakAkses();
}

/* preset kotak izin mengikuti peran */
function presetIzinPeran() {
  const peran = $('#haPeran').value;
  const p = GK.PRESET_AKSES[peran] || GK.PRESET_AKSES['Staf Gudang'];
  $('#haFiturLokasiTambah').checked = !!p['lokasi.tambah'];
  $('#haFiturLokasiHapus').checked = !!p['lokasi.hapus'];
  $('#haFiturZonaTambah').checked = !!p['zona.tambah'];
  $('#haFiturZonaHapus').checked = !!p['zona.hapus'];
  $('#haFiturRakTambah').checked = !!p['rak.tambah'];
  $('#haFiturRakHapus').checked = !!p['rak.hapus'];
  $('#haFiturProdukTambah').checked = !!p['produk.tambah'];
  $('#haFiturProdukHapus').checked = !!p['produk.hapus'];
  $('#haFiturMutasiTambah').checked = !!p['mutasi.tambah'];
  $('#haFiturOpnameTambah').checked = !!p['opname.tambah'];
  $('#haFiturOpnameTutup').checked = !!p['opname.tutup'];
  $('#haFiturReturMasuk').checked = !!p['retur.masuk'];
  $('#haFiturReturTentukan').checked = !!p['retur.tentukan'];
}

/* ============================================================
   app.js — LOGIN & SESI
   Aplikasi terkunci sampai pengguna masuk dengan nama + PIN.
   ============================================================ */

function tampilkanLogin(tampil) {
  const el = $('#loginLayar');
  if (!el) return;
  el.classList.toggle('tersembunyi', !tampil);
  if (tampil) {
    setTimeout(() => { const u = $('#loginUser'); if (u) u.focus(); }, 200);
  }
}

function cobaLogin() {
  const user = $('#loginUser').value.trim();
  const pin = $('#loginPin').value.trim();
  const err = $('#loginError');
  err.textContent = '';

  if (!user) { err.textContent = 'Isi nama pengguna'; $('#loginUser').focus(); return; }
  if (!pin) { err.textContent = 'Isi PIN'; $('#loginPin').focus(); return; }

  const r = GK.login(user, pin);
  if (!r.ok) {
    err.textContent = '⚠️ ' + r.pesan;
    $('#loginPin').value = '';
    $('#loginPin').focus();
    return;
  }
  // sukses
  $('#loginPin').value = '';
  tampilkanLogin(false);
  mulaiSesi();
  toast('Selamat datang, ' + r.user.nama);
}

/* Setelah login aplikasi langsung dibuka di TAMPILAN 3D — itu "peta" gudang.
   Kalau belum ada rak/lokasi, 3D tidak ada yang ditampilkan → jatuh ke Beranda. */
function mulaiSesi() {
  segarkanLokasiPill();
  segarkanBadgeNotif();
  renderBeranda();
  jalankanPengingat();
  pindahPage(adaPetaRak() ? '3d' : 'home');
}
/* true kalau ada minimal satu rak di lokasi aktif */
function adaPetaRak() {
  try {
    const lok = GK.getLokasiAktif();
    if (!lok) return false;
    const peta = GK.petaRak(lok) || [];
    if (peta.length) return true;
    return (GK.lokasiList() || []).some(l => (GK.petaRak(l.id) || []).length > 0);
  } catch (e) { return false; }
}

function cobaLogout() {
  konfirmasi('Keluar dari GudangKu?', 'Keluar', function () {
    GK.logout();
    tampilkanLogin(true);
    $('#loginUser').value = '';
    $('#loginPin').value = '';
    $('#loginError').textContent = '';
  }, 'Keluar');
}

function tampilkanDaftarUser() {
  const el = $('#loginDaftarUser');
  el.classList.toggle('tampil');
  if (!el.classList.contains('tampil')) return;
  const users = GK.userPublik();
  el.innerHTML = users.map(u => `
    <div class="login-user-item" onclick="pilihUserLogin('${esc(u.username)}')">
      <div class="login-avatar">${esc((u.nama || '?')[0].toUpperCase())}</div>
      <div>
        <div class="login-user-nm">${esc(u.nama)}</div>
        <div class="login-user-un">@${esc(u.username)}</div>
      </div>
    </div>`).join('');
}

function pilihUserLogin(username) {
  $('#loginUser').value = username;
  $('#loginDaftarUser').classList.remove('tampil');
  $('#loginPin').focus();
}

function togglePin() {
  const inp = $('#loginPin');
  inp.type = inp.type === 'password' ? 'text' : 'password';
}

/* ---------- PENGATURAN AKUN ---------- */
function renderPengaturan() {
  const u = GK.userAktif();
  const info = $('#setAkunInfo');
  /* ===== Backup & Restore: hanya Admin =====
     Isinya disembunyikan total untuk peran lain — bukan sekadar disabled,
     supaya Staff/Kepala Gudang tidak mengira tombolnya bisa dipakai. */
  const boleh = (u && u.peran === 'Admin');
  const bkIsi = $('#bkIsi');
  if (bkIsi) bkIsi.style.display = boleh ? '' : 'none';
  const bkAkses = $('#bkInfoAkses');
  if (bkAkses) {
    bkAkses.innerHTML = boleh
      ? 'Anda <b>Admin</b> — bisa mengunduh, memulihkan, dan mereset data.'
      : '🔒 Backup &amp; Restore hanya untuk <b>Admin</b>.<br>Peran Anda: <b>' +
        esc((u && u.peran) || '—') + '</b>. Hubungi admin bila perlu backup.';
  }
  if (boleh && typeof gambarRiwayatBackup === 'function') gambarRiwayatBackup();
  if (info) {
    if (u) {
      const r = GK.hakRingkas();
      info.innerHTML = `<b>${esc(u.nama)}</b> · ${esc(u.peran)}<br>@${esc(u.username)}<br>📍 ${esc(r.lokasi)}`;
    } else {
      info.innerHTML = 'Belum masuk.';
    }
  }
  const kap = $('#setKapasitasLevel');
  if (kap) kap.value = GK.kapasitasLevel ? GK.kapasitasLevel() : 120;
  const infoK = $('#setInfoKapasitas');
  if (infoK) {
    const n = GK.kapasitasLevel ? GK.kapasitasLevel() : 120;
    const lok = GK.getLokasiAktif();
    let terisiPenuh = 0, totalRak = 0;
    if (lok) {
      (GK.petaRak(lok) || []).forEach(r => {
        totalRak++;
        const per = GK.posisiDiRak(r.rak.id);
        for (let lv = 1; lv <= (r.rak.level_count || 1); lv++) {
          const q = per.filter(p => Number(p.level) === lv).reduce((s, p) => s + Number(p.qty), 0);
          if (q >= n) terisiPenuh++;
        }
      });
    }
    infoK.innerHTML = n > 0
      ? `Batas: <b>${n} pcs</b> per level.<br>Saat ini <b>${terisiPenuh}</b> level sudah penuh dari ${totalRak} rak.`
      : 'Batas dimatikan — semua level dianggap tidak penuh.';
  }
}

function simpanKapasitasLevel() {
  const el = $('#setKapasitasLevel');
  if (!el) return;
  let n = Number(el.value);
  if (!isFinite(n) || n < 0) { toast('Isi angka >= 0'); return; }
  n = Math.round(n);
  if (!GK.pengaturanSimpan) { toast('⚠️ Pengaturan belum tersedia'); return; }
  GK.pengaturanSimpan('kapasitas_level', n);
  toast(n > 0 ? `✅ Kapasitas level = ${n} pcs` : '✅ Batas kapasitas dimatikan');
  renderPengaturan();
  if (window.GKAlur) window.GKAlur.pingKapasitas();
  if (typeof Scene3D !== 'undefined' && Scene3D.perbarui) Scene3D.perbarui();
}

function gantiPinSaya() {
  const u = GK.userAktif();
  if (!u) { toast('Belum masuk'); return; }
  const lama = $('#pinLama').value.trim();
  const baru = $('#pinBaru').value.trim();
  if (!lama || !baru) { toast('Isi PIN lama & baru'); return; }
  const r = GK.gantiPin(u.id, lama, baru);
  if (!r.ok) { toast('⚠️ ' + r.pesan); return; }
  $('#pinLama').value = ''; $('#pinBaru').value = '';
  toast('✅ PIN berhasil diganti');
}

function pasangEventLogin() {
  if ($('#btnLogin')) $('#btnLogin').onclick = cobaLogin;
  if ($('#loginPin')) $('#loginPin').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); cobaLogin(); }
  });
  if ($('#loginUser')) $('#loginUser').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); $('#loginPin').focus(); }
  });
  if ($('#btnPinToggle')) $('#btnPinToggle').onclick = togglePin;
  if ($('#btnPilihUser')) $('#btnPilihUser').onclick = tampilkanDaftarUser;
  if ($('#btnLogout')) $('#btnLogout').onclick = cobaLogout;
  if ($('#btnGantiPin')) $('#btnGantiPin').onclick = gantiPinSaya;
  if ($('#btnSimpanKapasitas')) $('#btnSimpanKapasitas').onclick = simpanKapasitasLevel;
  pasangSuara();
}

/* ---------- CEK KONSISTENSI ---------- */
function renderKonsistensi() {
  const masalah = GK.cekKonsistensi();
  const angka = GK.ringkasAngka();
  const el = $('#hasilKonsistensi');

  const n = v => Number(v).toLocaleString('id-ID');
  const saldo = angka.saldoAwal || 0;
  const perkiraan = angka.dariMutasi + saldo + angka.selisihTransfer;
  const adaSelisih = Math.abs(angka.totalPosisi - perkiraan) > 0.001;

  // hitung mundur saldo awal (stok lama yang tidak punya catatan mutasi)
  const saldoImplisit = angka.totalPosisi - angka.dariMutasi - angka.selisihTransfer;

  const dupeSku = masalah.filter(m => m.jenis === 'sku_duplikat');

  let html = `<div class="item" style="background:${adaSelisih ? '#fef3c7' : '#dcfce7'};border-color:${adaSelisih ? '#fcd34d' : '#86efac'}">
    <div class="item-top">
      <div class="item-judul">${adaSelisih ? 'ℹ️ Ada selisih angka' : '✅ Angka cocok'}</div>
      <span class="badge ${adaSelisih ? 'badge-kuning' : 'badge-hijau'}">${adaSelisih ? 'Perlu dicek' : 'Sehat'}</span>
    </div>
    <div class="item-sub">
      Total stok di rak: <b>${n(angka.totalPosisi)}</b><br>
      Dari mutasi: masuk ${n(angka.totalMasuk)} − keluar ${n(angka.totalKeluar)} = <b>${n(angka.dariMutasi)}</b><br>
      ${angka.selisihTransfer ? `Selisih transfer: ${n(angka.selisihTransfer)}<br>` : ''}
      ${angka.totalTransit ? `Transit belum diterima: ${angka.totalTransit}<br>` : ''}
      ${adaSelisih ? `<span style="color:#b45309">Selisih terhadap catatan mutasi: <b>${n(saldoImplisit)}</b> — biasanya ini <b>saldo awal</b> (stok lama/impor yang tidak punya catatan mutasi).</span>` : ''}
    </div>
  </div>
  <div class="hint" style="padding:8px 2px">
    ℹ️ Selisih terhadap mutasi <b>wajar</b> kalau ada stok dari data lama atau impor.
    Yang benar-benar berbahaya: <b>qty negatif</b> dan <b>posisi yatim</b> — keduanya diperiksa di atas.
  </div>`;

  if (!masalah.length) {
    html += '<div class="item"><div class="item-judul">✅ Tidak ditemukan data cacat</div><div class="item-sub">Semua posisi menunjuk produk & rak yang benar, tidak ada qty negatif.</div></div>';
  } else {
    if (dupeSku.length) {
      const tot = dupeSku.reduce((s, m) => s + (m.data.length - 1), 0);
      html += `<div class="item" style="background:#fee2e2;border-color:#fca5a5">
        <div class="item-top">
          <div class="item-judul">🔴 SKU dobel: ${dupeSku.length} SKU</div>
          <span class="badge badge-merah">${tot} baris lebih</span>
        </div>
        <div class="item-sub">Satu SKU hanya boleh jadi SATU produk. Selama dobel masih ada,
        opname &amp; banding bisa menghitung produk yang salah.
        ${dupeSku.slice(0, 6).map(m => esc(m.pesan)).join('<br>')}</div>
        <button class="btn-primary" style="margin-top:8px" id="btnGabungSku">🔗 Gabungkan Sekarang</button>
      </div>`;
    }
    const jenis = {};
    masalah.forEach(m => { jenis[m.jenis] = (jenis[m.jenis] || 0) + 1; });
    html += `<div class="item"><div class="item-judul">Ditemukan ${masalah.length} masalah</div>
      <div class="item-sub">${Object.keys(jenis).map(k => `${k}: ${jenis[k]}`).join(' · ')}</div></div>`;
    masalah.slice(0, 25).forEach(m => {
      html += `<div class="item"><div class="item-sub">⚠️ ${esc(m.pesan)}</div></div>`;
    });
    if (masalah.length > 25) html += `<div class="item"><div class="item-sub">… dan ${masalah.length - 25} lagi</div></div>`;
  }
  el.innerHTML = html;

  const bG = document.getElementById('btnGabungSku');
  if (bG) bG.onclick = gabungSkuDuplikatUI;
}

/* Gabungkan produk bereSKU sama. Posisi/barcode ikut pindah ke produk
   yang dipertahankan supaya stok TIDAK hilang. */
function gabungSkuDuplikatUI() {
  const m = GK.cekKonsistensi().filter(x => x.jenis === 'sku_duplikat');
  if (!m.length) { toast('Tidak ada SKU dobel'); return; }
  const tot = m.reduce((s, x) => s + (x.data.length - 1), 0);
  const nama = m.slice(0, 8).map(x => '• ' + esc(x.data[0].sku) + ' — ' + (x.data.length - 1) + ' baris lebih').join('\n');
  konfirmasi(`Gabungkan ${tot} produk duplikat?\n\n${nama}${m.length > 8 ? '\n…' : ''}\n\n` +
    'Yang dipertahankan: produk yang punya stok di rak. Baris dobel dihapus, ' +
    'posisinya dipindahkan — stok tidak berkurang.', 'Gabungkan SKU Dobel', function () {
      const r = GK.gabungSkuDuplikat();
      toast(`✅ ${r.dihapus} produk duplikat digabung`);
      segarkanLokasiPill(); renderProduk(); renderKonsistensi(); renderBeranda();
      if (typeof Scene3D !== 'undefined' && Scene3D.perbarui) Scene3D.perbarui();
    }, 'Gabungkan');
}

function bersihkanCacatUI() {
  const m = GK.cekKonsistensi();
  if (!m.length) { toast('✅ Tidak ada data cacat'); return; }
  konfirmasi(`Ditemukan ${m.length} data cacat.\n\nBersihkan sekarang? (qty nol/negatif & posisi yatim akan dihapus)`,
    'Bersihkan Data Cacat', function () {
      const r = GK.bersihkanCacat();
      toast(`🧹 ${r.dibuang} data cacat dibuang · sisa ${r.sisa} posisi`);
      renderKonsistensi();
    }, 'Bersihkan');
}

/* ---------- IMPOR MASSAL ---------- */
function imporPratinjauUI() {
  const teks = $('#imporTeks').value;
  const el = $('#imporHasil');
  if (!teks.trim()) { toast('Tempel data dulu'); return; }
  const r = GK.imporPratinjau(teks);
  if (!r.ok) { toast('⚠️ ' + r.pesan); return; }

  const namaKolom = k => k === null ? '—' : (r.header[k] || '(tanpa nama)');
  el.innerHTML = `
    <div class="item" style="background:var(--biru-muda);border-color:var(--biru-terang)">
      <div class="item-top">
        <div class="item-judul">Pratinjau Impor</div>
        <span class="badge badge-biru">${r.total} baris</span>
      </div>
      <div class="item-sub">
        Kolom terdeteksi — SKU: <b>${esc(namaKolom(r.kolom.sku))}</b> ·
        Produk: <b>${esc(namaKolom(r.kolom.nama))}</b> ·
        Varian: <b>${esc(namaKolom(r.kolom.varian))}</b> ·
        Kategori: <b>${esc(namaKolom(r.kolom.kategori))}</b>
      </div>
      <div class="item-sub" style="margin-top:8px">
        <span class="badge badge-hijau">${r.baru} baru</span>
        <span class="badge badge-kuning">${r.update} diperbarui</span>
        ${r.dilewati ? `<span class="badge badge-abu">${r.dilewati} dilewati</span>` : ''}
      </div>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:8px">
      <tr style="background:#f1f5f9">
        <th style="text-align:left;padding:5px">SKU</th>
        <th style="text-align:left;padding:5px">Produk</th>
        <th style="text-align:left;padding:5px">Varian</th>
        <th style="padding:5px">Status</th>
      </tr>
      ${r.contoh.map(c => `<tr>
        <td style="padding:5px;border-bottom:1px solid #eee;font-family:monospace;font-size:11px">${esc(c.sku)}</td>
        <td style="padding:5px;border-bottom:1px solid #eee">${esc(c.nama)}</td>
        <td style="padding:5px;border-bottom:1px solid #eee;color:#64748b">${esc(c.varian || '—')}</td>
        <td style="padding:5px;border-bottom:1px solid #eee;text-align:center">
          <span class="badge badge-${c.status === 'baru' ? 'hijau' : 'kuning'}">${c.status}</span></td>
      </tr>`).join('')}
    </table>
    <p class="hint">Menampilkan ${r.contoh.length} baris pertama dari ${r.total}.</p>`;
}

function imporJalankanUI() {
  const teks = $('#imporTeks').value;
  if (!teks.trim()) { toast('Tempel data dulu'); return; }
  const pra = GK.imporPratinjau(teks);
  if (!pra.ok) { toast('⚠️ ' + pra.pesan); return; }
  konfirmasi(`Impor sekarang?\n\n${pra.baru} produk baru\n${pra.update} produk diperbarui${pra.dilewati ? '\n' + pra.dilewati + ' dilewati' : ''}`,
    'Impor Massal', function () {
      const r = GK.imporJalankan(teks);
      if (!r.ok) { toast('⚠️ ' + r.pesan); return; }
      $('#imporHasil').innerHTML = `
        <div class="item" style="background:#dcfce7;border-color:#86efac">
          <div class="item-top">
            <div class="item-judul">✅ Impor selesai</div>
          </div>
          <div class="item-sub">
            <b>${r.baru}</b> produk baru · <b>${r.update}</b> diperbarui${r.dilewati ? ' · ' + r.dilewati + ' dilewati' : ''}<br>
            Total produk sekarang: <b>${GK.produkList().length}</b>
          </div>
        </div>`;
      toast(`✅ ${r.baru} baru, ${r.update} diperbarui`);
      renderProduk();
    }, 'Impor');
}

/* ============================================================
   BANDINGKAN DENGAN iNOX
   Impor stok resmi iNOX → bandingkan dengan hasil hitung fisik
   ============================================================ */

function renderBanding() {
  isiPilihanLokasi($('#bdLokasi'), GK.getLokasiAktif());
  renderStokSistemInfo();
  renderRingkasCabang();
  renderRiwayatImpor();

  // sembunyikan kartu stok kalau belum ada
  const lokId = $('#bdLokasi').value;
  const ada = lokId && GK.stokSistemList(lokId).length;
  $('#bdStokAda').style.display = ada ? 'block' : 'none';
}

function renderStokSistemInfo() {
  const lokId = $('#bdLokasi').value;
  if (!lokId) return;
  const list = GK.stokSistemList(lokId);
  const ada = list.length;
  $('#bdStokAda').style.display = ada ? 'block' : 'none';
  if (!ada) return;
  const total = list.reduce((s, x) => s + Number(x.stok), 0);
  const lok = GK.lokasiList().find(l => l.id === lokId);
  const meta = GK.stokSistemMeta().find(m => m.lokasi_id === lokId);
  $('#bdInfoStok').innerHTML = `
    <b>${esc(lok ? lok.kode + ' · ' + lok.nama : '?')}</b><br>
    ${ada} produk · <b>${total.toLocaleString('id-ID')}</b> unit<br>
    <span style="color:#64748b;font-size:12px">Diimpor ${meta ? new Date(meta.waktu).toLocaleString('id-ID', {day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}) : '-'} oleh ${meta ? esc(meta.oleh) : '-'}</span>`;
}

/* Baca file CSV/XLSX yang dipilih pengguna, lalu isi textarea
     dan langsung tampilkan pratinjau. */


  function pratinjauStokSistem(pfx) {
    pfx = pfx || 'bd';
    const teks = $('#' + pfx + 'Teks').value;
  const el = $('#' + pfx + 'HasilImpor');
  const lokId = $('#' + pfx + 'Lokasi').value;
  const lok = GK.lokasiList().find(l => l.id === lokId);
  if (!lokId) { toast('⚠️ Pilih cabang dulu'); if (el) el.innerHTML = `<div class="item" style="background:#fee2e2"><div class="item-sub">⚠️ Cabang belum dipilih — data sistem harus milik satu cabang.</div></div>`; return; }
  if (!teks.trim()) { toast('Tempel data atau pilih file dulu'); return; }
  const r = GK.imporTerpaduPratinjau(teks, lokId);
  if (!r.ok) { toast('⚠️ ' + r.pesan); if (el) el.innerHTML = `<div class="item" style="background:#fee2e2"><div class="item-sub">⚠️ ${esc(r.pesan)}</div></div>`; return; }
  const nm = k => k === null ? '—' : (r.header[k] || '(tanpa nama)');
  el.innerHTML = `
    <div class="item" style="background:var(--biru-muda);border-color:var(--biru-terang)">
      <div class="item-top">
        <div class="item-judul">Pratinjau Impor Stok</div>
        <span class="badge badge-biru">${r.jumlah} produk</span>
      </div>
      <div class="item-sub" style="background:#fef3c7;border:1px solid #fcd34d;border-radius:8px;padding:7px;margin-bottom:6px">
        🏪 Masuk ke cabang: <b>${esc(lok ? lok.kode + ' · ' + lok.nama : '?')}</b>
        — stok lama cabang ini akan <b>diganti</b>, cabang lain tidak tersentuh.
      </div>
      ${r.dicampur ? `<div class="item-sub" style="background:#fee2e2;border:1px solid #fca5a5;border-radius:8px;padding:7px;margin-bottom:6px">
        🚨 File ini berisi <b>${r.semuaCabang.length} cabang</b>: ${r.semuaCabang.map(esc).join(', ')}.<br>
        Hanya baris <b>${esc(r.dipakaiCabang || '?')}</b> yang dipakai; baris cabang lain
        <b>dibuang</b>. Sebaiknya ekspor per cabang saja.
        ${r.tanpaCabang ? `<br>${r.tanpaCabang} baris tanpa nilai cabang juga dilewati (bukan milik cabang mana pun).` : ''}
      </div>` : ''}
      ${r.gabungBaris ? `<div class="item-sub" style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:7px;margin-bottom:6px">
        ℹ️ <b>${r.gabungBaris}</b> baris digabung jadi satu karena SKU-nya sama.
        Nilainya <b>dijumlahkan</b>, bukan ditimpa.
      </div>` : ''}
      <div class="item-sub">
        Kolom — SKU: <b>${esc(nm(r.kolom.sku))}</b> ·
        Produk: <b>${esc(nm(r.kolom.nama))}</b> ·
        Stok: <b>${esc(nm(r.kolom.stok))}</b>
      </div>
      <div class="item-sub" style="margin-top:8px">
        <span class="badge badge-hijau">+${r.produkBaru} produk baru</span>
        <span class="badge badge-abu">${r.produkAda} sudah ada</span>
        <span class="badge badge-kuning">${r.totalUnit.toLocaleString('id-ID')} unit</span>
        ${r.dilewati ? `<span class="badge badge-abu">${r.dilewati} dilewati</span>` : ''}
      </div>
      ${(r.peringatan && r.peringatan.length) ? `
      <div class="item-sub" style="margin-top:8px;background:${r.bermasalah ? '#fee2e2' : '#fef3c7'};border:1px solid ${r.bermasalah ? '#fca5a5' : '#fcd34d'};border-radius:8px;padding:8px">
        <b>${r.bermasalah ? '⛔ Data terlihat bermasalah' : '⚠️ Perhatian'}</b>
        <ul style="margin:6px 0 0 16px;padding:0">
          ${r.peringatan.map(p => `<li>${esc(p)}</li>`).join('')}
        </ul>
        ${r.bermasalah ? '<div style="margin-top:6px;font-size:12px">Periksa cara menyalin dari Excel: pastikan kolom tidak bergeser (idealnya simpan sebagai CSV lalu buka dengan teks editor).</div>' : ''}
      </div>` : ''}
      <div class="item-sub" style="margin-top:6px;color:#64748b">
        Total produk setelah impor: <b>${(r.totalProdukSekarang + r.produkBaru).toLocaleString('id-ID')}</b>
        ${r.pemisah ? ` · pemisah kolom: <b>${r.pemisah === '\t' ? 'TAB' : r.pemisah === ';' ? 'titik-koma' : 'koma'}</b>` : ''}
      </div>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:8px">
      <tr style="background:#f1f5f9">
        <th style="text-align:left;padding:5px">SKU</th>
        <th style="text-align:left;padding:5px">Produk</th>
        <th style="padding:5px">Stok</th>
      </tr>
      ${r.contoh.map(c => `<tr>
        <td style="padding:5px;border-bottom:1px solid #eee;font-family:monospace;font-size:11px">${esc(c.sku)}</td>
        <td style="padding:5px;border-bottom:1px solid #eee">${esc(c.nama)}${c.varian ? ' <span style="color:#64748b">— ' + esc(c.varian) + '</span>' : ''}</td>
        <td style="padding:5px;border-bottom:1px solid #eee;text-align:center;font-weight:700">${c.stok}</td>
      </tr>`).join('')}
    </table>`;
}

/* Baca file CSV/Excel lalu isi ke textarea. Satu helper untuk semua form
   impor supaya tidak ada dua implementasi yang bisa berbeda.
   sesudahBaca dipanggil setelah teks terisi (biasanya pratinjau). */
  async function pasangPembacaFile(inputFile, targetTeks, infoEl, setelahBaca) {
    const file = $(inputFile).files && $(inputFile).files[0];
    if (!file) return;
    const tampil = (warna, teks) => {
      const el = $(infoEl);
      if (!el) return;
      el.style.display = 'block';
      el.style.color = warna;
      el.innerHTML = teks;
    };

    if (typeof XLSXBaca === 'undefined') {
      tampil('#b91c1c', '❌ Pembaca file tidak termuat. Muat ulang halaman.');
      return;
    }
    tampil('#64748b', `⏳ Membaca <b>${esc(file.name)}</b> (${(file.size / 1024).toFixed(1)} KB)…`);

    try {
      const hasil = await XLSXBaca.bacaFile(file);
      $(targetTeks).value = hasil.teks;
      const jml = hasil.baris ? hasil.baris.length : hasil.teks.split('\n').filter(l => l.trim()).length;
      tampil('#15803d',
        `✅ <b>${esc(file.name)}</b> — ${jml} baris terbaca (${esc(String(hasil.jenis || '').toUpperCase())}).<br>` +
        `<span style="font-size:12px">Isi ke kotak di atas. Pratinjau dibuat otomatis.</span>`);
      if (setelahBaca) setelahBaca();
    } catch (e) {
      tampil('#b91c1c', `❌ Gagal membaca <b>${esc(file.name)}</b><br>${esc(e.message)}`);
    } finally {
      $(inputFile).value = '';   // supaya file yang sama bisa dipilih lagi
    }
  }

  async function tanganiFileStok(ev) {
    return pasangPembacaFile('#bdFile', '#bdTeks', '#bdNamaFile', function () {
      pratinjauStokSistem('bd');
    });
  }

  /* Tampilkan cabang tujuan + stok sistem yang sudah tersimpan di sana.
   Supaya sebelum impor user tahu data lama cabang mana yang akan diganti. */
function segarkanInfoLokasiSistem() {
  const el = $('#isInfoLokasi');
  if (!el) return;
  const sel = $('#isLokasi');
  const lokId = sel ? sel.value : '';
  const lok = GK.lokasiList().find(l => l.id === lokId);
  if (!lok) { el.innerHTML = '<b style="color:#b91c1c">Belum ada cabang.</b> Buat dulu di menu 🗄️ Master Rak → Lokasi.'; return; }
  const simpan = GK.stokSistemList(lokId);
  const aktif = GK.getLokasiAktif() === lokId;
  el.innerHTML = `Data akan masuk ke <b>${esc(lok.kode)} · ${esc(lok.nama)}</b>` +
    (aktif ? ' <span class="badge badge-hijau">lokasi aktif</span>' : ' <span class="badge">bukan lokasi aktif</span>') +
    (simpan.length
      ? `<br>⚠️ Sudah ada <b>${simpan.length}</b> baris stok sistem untuk cabang ini — akan <b>DIGANTI</b>.`
      : '<br>Belum ada stok sistem tersimpan untuk cabang ini.');
}

/* Impor stok sistem. `pfx` = awalan id elemen, supaya form yang sama
   dipakai di dua tempat tanpa menyalin logika:
     'bd' → kartu di menu Banding
     'is' → kartu "Impor Data Sistem" di menu Produk
   Satu-satunya bedanya: di Produk,KLASING cabang wajib & jelas ditampilkan. */
function imporStokSistemUI(pfx) {
  pfx = pfx || 'bd';
  const teks = $('#' + pfx + 'Teks').value;
  const lokId = $('#' + pfx + 'Lokasi').value;
  if (!lokId) { toast('⚠️ Pilih cabang dulu — impor data sistem selalu milik satu cabang'); return; }
  if (!teks.trim()) { toast('Tempel data atau pilih file dulu'); return; }

  /* PAKAI imporTerpaduPratinjau (bukan stokSistemPratinjau): yang ini
     menghitung produkBaru/produkAda. Versi lama tidak punya field itu
     sehingga konfirmasi menulis "undefined produk baru". */
  const pra = GK.imporTerpaduPratinjau(teks, lokId);
  if (!pra.ok) { toast('⚠️ ' + pra.pesan); return; }

  const lok = GK.lokasiList().find(l => l.id === lokId);
  /* konfirmasi WAJIB menyebut cabang — ini yang paling sering salah
     kalau user tidak sengaja melihat dropdown mana yang aktif */

  const lanjut = function () {
    /* sebut nama cabang di JUDUL dialog juga, bukan cuma di isi — supaya
       saat konfirmasi muncul user langsung tahu ini untuk cabang mana */
    konfirmasi(`Impor data iNOX untuk ${lok ? lok.kode + ' · ' + lok.nama : '?'}?\n\n` +
      `${pra.jumlah} produk · ${pra.totalUnit.toLocaleString('id-ID')} unit\n` +
      `${pra.produkBaru} produk baru akan ditambahkan\n` +
      (pra.gabungBaris ? `${pra.gabungBaris} baris akan dijumlahkan per SKU\n` : '') +
      (pra.dicampur ? `\n⚠️ File berisi ${pra.semuaCabang.length} cabang — hanya "${pra.dipakaiCabang}" yang dipakai.\n` : '') +
      `\nData stok sistem lama untuk ${lok ? lok.kode : 'cabang ini'} akan DIGANTI.`,
      'Impor Stok iNOX → ' + (lok ? lok.kode : '?'), function () {
        const r = GK.imporTerpadu(teks, lokId, 'iNOX');
        if (!r.ok) { toast('⚠️ ' + r.pesan); return; }
        $('#' + pfx + 'HasilImpor').innerHTML = `
          <div class="item" style="background:#dcfce7;border-color:#86efac">
            <div class="item-top"><div class="item-judul">✅ Impor selesai — ${esc(lok ? lok.kode : '?')}</div></div>
            <div class="item-sub">
              <b>${r.masuk}</b> produk · <b>${r.jumlahUnit.toLocaleString('id-ID')}</b> unit<br>
              ${r.produkBaru ? `<b>${r.produkBaru}</b> produk baru ditambahkan ke master<br>` : ''}
              Batch: <code>${esc(r.batch)}</code>
            </div>
          </div>`;
        toast(`✅ ${r.masuk} produk untuk ${lok ? lok.kode : '?'} · ${r.produkBaru} baru`);
        /* REKONSILIASI: angka yang ditulis harus sama dengan yang dipratinjau.
           Kalau beda, tampilkan mencolok — jangan biarkan user percaya. */
        const beda = (r.jumlahUnit || 0) - pra.totalUnit;
        const kotakRek = $('#' + pfx + 'HasilImpor');
        if (kotakRek && beda !== 0) {
          kotakRek.insertAdjacentHTML('beforeend',
            `<div class="item" style="background:#fee2e2;border-color:#fca5a5;margin-top:8px">
              <div class="item-sub">⚠️ <b>Selisih ${beda > 0 ? '+' : ''}${beda} unit</b> —
              hasil impor tidak sama dengan pratinjau (${pra.totalUnit.toLocaleString('id-ID')}).
              Jangan pakai data ini sebelum dicek.</div></div>`);
        }
        $('#' + pfx + 'Teks').value = '';
        renderBanding();
        segarkanLokasiPill();
        if (typeof Scene3D !== 'undefined' && Scene3D.perbarui) Scene3D.perbarui();
      }, 'Impor');
  };

  if (pra.bermasalah) {
    konfirmasi(
      '⛔ DATA TERLIHAT BERMASALAH\n\n' +
      pra.peringatan.map(p => '• ' + p).join('\n') +
      '\n\nHasilnya kemungkinan salah besar.\nTetap lanjutkan impor?',
      'Data Bermasalah', lanjut, 'Lanjut saja');
    return;
  }
  lanjut();
}

function hapusStokSistemUI() {
  const lokId = $('#bdLokasi').value;
  if (!lokId) return;
  const lok = GK.lokasiList().find(l => l.id === lokId);
  konfirmasi(`Hapus stok sistem iNOX untuk ${lok ? lok.kode : '?'}?\n\nData rak & hasil opname tidak ikut terhapus.`,
    'Hapus Stok Sistem', function () {
      GK.stokSistemHapus(lokId);
      toast('Stok sistem dihapus');
      renderBanding();
    }, 'Hapus');
}

function jalankanBandingkan() {
  const lokId = $('#bdLokasi').value;
  const el = $('#bdHasilBanding');
  if (!lokId) { toast('Pilih lokasi dulu'); return; }
  const r = GK.bandingkan(lokId);
  if (!r.ok) { el.innerHTML = `<div class="empty">${esc(r.pesan)}</div>`; return; }

  let html = `<div class="item" style="background:${r.beda ? '#fef3c7' : '#dcfce7'};border-color:${r.beda ? '#fcd34d' : '#86efac'}">
    <div class="item-top">
      <div class="item-judul">${r.beda ? '⚠️ Ada selisih' : '✅ Semua cocok'}</div>
      <span class="badge ${r.beda ? 'badge-kuning' : 'badge-hijau'}">${r.totalDihitung} dihitung</span>
    </div>
    <div class="item-sub">
      Cocok: <b>${r.cocok}</b> · Selisih: <b>${r.beda}</b><br>
      Belum dihitung: ${r.belumDihitung} dari ${r.totalSistem} produk
    </div>
  </div>`;

  if (r.catatan.length) {
    html += `<div style="display:flex;justify-content:space-between;margin-top:10px">
      <button class="btn-mini" onclick="eksporSelisihBanding()">⬇ Ekspor CSV</button></div>`;
    html += r.catatan.slice(0, 60).map(c => {
      const warna = c.selisih === 0 ? 'hijau' : (c.selisih < 0 ? 'merah' : 'kuning');
      return `<div class="item">
        <div class="item-top">
          <div>
            <div class="item-judul">${esc(c.nama)}${c.varian ? ' — ' + esc(c.varian) : ''}</div>
            <div class="item-sub"><span class="item-sku">${esc(c.sku)}</span>
              iNOX: <b>${c.stokSistem}</b> · fisik: <b>${c.stokFisik}</b>
              ${c.tidakDiSistem ? '<span class="selisih-tag" style="color:#b45309">(tidak ada di iNOX)</span>' : ''}
            </div>
          </div>
          <span class="badge badge-${warna}">${c.selisih > 0 ? '+' : ''}${c.selisih}</span>
        </div>
      </div>`;
    }).join('');
    if (r.catatan.length > 60) html += `<div class="item"><div class="item-sub">… dan ${r.catatan.length - 60} lagi</div></div>`;
  } else {
    html += '<div class="empty">Belum ada barang yang dihitung.<br>Lakukan opname dulu di menu 📋 Opname.</div>';
  }
  el.innerHTML = html;
}

function eksporSelisihBanding() {
  const lokId = $('#bdLokasi').value;
  const r = GK.bandingkan(lokId);
  if (!r.ok) { toast('Belum ada data'); return; }
  const lok = GK.lokasiList().find(l => l.id === lokId);
  unduhCSV('selisih-opname-' + (lok ? lok.kode : 'lokasi') + '.csv', [
    ['SKU', 'Produk', 'Varian', 'Stok Sistem', 'Stok Fisik', 'Selisih', 'Catatan'],
    ...r.catatan.map(c => [c.sku, c.nama, c.varian, c.stokSistem, c.stokFisik, c.selisih, c.tidakDiSistem ? 'Tidak ada di iNOX' : ''])
  ]);
}

/* ringkasan data per cabang */
function renderRingkasCabang() {
  const el = $('#bdRingkasCabang');
  if (!el) return;
  const loks = GK.lokasiList();
  if (!loks.length) { el.innerHTML = '<div class="empty">Belum ada cabang.</div>'; return; }
  const aktif = $('#bdLokasi') ? $('#bdLokasi').value : '';
  el.innerHTML = loks.map(l => {
    const list = GK.stokSistemList(l.id);
    const unit = list.reduce((s, x) => s + Number(x.stok), 0);
    const meta = GK.stokSistemMeta().find(m => m.lokasi_id === l.id);
    return `<div class="cabang-row ${l.id === aktif ? 'aktif' : ''}">
      <div class="cabang-info">
        <div class="cabang-kode">${esc(l.kode)} <span style="font-weight:400;color:#64748b;font-size:12px">${esc(l.nama)}</span></div>
        <div class="item-sub">${list.length ? `${list.length} produk · <b>${unit.toLocaleString('id-ID')}</b> unit` : '<span style="color:#b45309">⚠️ belum ada data</span>'}</div>
        ${meta ? `<div class="item-sub" style="font-size:11px">Diimpor ${new Date(meta.waktu).toLocaleDateString('id-ID', {day:'2-digit',month:'short',year:'numeric'})}</div>` : ''}
      </div>
      ${list.length ? `<span class="badge badge-hijau">✓</span>` : `<span class="badge badge-abu">—</span>`}
    </div>`;
  }).join('');
}

function renderRiwayatImpor() {
  const meta = GK.stokSistemMeta();
  $('#bdRiwayat').innerHTML = meta.length ? meta.slice(0, 10).map(m => {
    const lok = GK.lokasiList().find(l => l.id === m.lokasi_id);
    return `<div class="item">
      <div class="item-top">
        <div class="item-judul">${esc(lok ? lok.kode : '?')} · ${m.jumlah} produk</div>
        <span class="badge badge-biru">${(m.totalUnit || 0).toLocaleString('id-ID')} unit</span>
      </div>
      <div class="item-sub">${new Date(m.waktu).toLocaleString('id-ID', {day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})} oleh ${esc(m.oleh)} · batch ${esc(m.batch)}</div>
    </div>`;
  }).join('') : '<div class="empty">Belum ada impor.</div>';
}

/* ============================================================
   PETA RAK — lihat sebaran barang, buat rak massal
   ============================================================ */

let petaHanyaKosong = false;

function renderPeta() {
  isiPilihanLokasi($('#petaLokasi'), GK.getLokasiAktif());
  pkRakTerpilih = '';
  pkBarang = {};
  renderPetaIsi();
  renderPetakanRak();
  denahPasang();
  denahMuat($('#petaLokasi') ? $('#petaLokasi').value : GK.getLokasiAktif());
}

function renderPetaIsi() {
  const lokId = $('#petaLokasi').value;
  if (!lokId) {
    $('#petaDaftar').innerHTML = '<div class="empty">Pilih lokasi dulu.</div>';
    $('#petaStat').innerHTML = '';
    return;
  }

  const peta = GK.petaRak(lokId);
  const terisi = peta.filter(x => !x.kosong);
  const kosong = peta.filter(x => x.kosong);
  const totalUnit = peta.reduce((s, x) => s + x.total, 0);
  const totalJenis = peta.reduce((s, x) => s + x.jenis, 0);

  $('#petaJumlah').textContent = `${terisi.length} terisi · ${kosong.length} kosong`;
  $('#petaStat').innerHTML = `
    <div class="stat"><div class="stat-num">${peta.length}</div><div class="stat-label">Total Rak</div></div>
    <div class="stat"><div class="stat-num">${terisi.length}</div><div class="stat-label">Rak Terisi</div></div>
    <div class="stat"><div class="stat-num">${totalUnit.toLocaleString('id-ID')}</div><div class="stat-label">Unit Ditempatkan</div></div>
    <div class="stat"><div class="stat-num">${totalJenis}</div><div class="stat-label">Penempatan</div></div>
  `;

  const kata = ($('#petaCari').value || '').toLowerCase().trim();
  let list = peta;
  if (petaHanyaKosong) list = list.filter(x => x.kosong);
  if (kata) {
    list = list.filter(x =>
      x.label.toLowerCase().includes(kata) ||
      x.isi.some(i => (i.produk.sku || '').toLowerCase().includes(kata) ||
                      (i.produk.nama || '').toLowerCase().includes(kata))
    );
  }
  if (!peta.length) {
    $('#petaDaftar').innerHTML = '<div class="empty">Belum ada rak.<br>Klik <b>⚡ Buat Struktur Standar</b> di atas.</div>';
    return;
  }
  if (!list.length) {
    $('#petaDaftar').innerHTML = '<div class="empty">Tidak ada rak yang cocok.</div>';
    return;
  }

  $('#petaDaftar').innerHTML = list.map(x => {
    const kls = x.kosong ? 'kosong' : 'penuh';
    const isi = x.isi.length
      ? x.isi.slice(0, 8).map(i => `<div class="baris">
          <span>${esc(i.produk.nama)}${i.produk.varian ? ' — ' + esc(i.produk.varian) : ''}
            <span style="color:#94a3b8;font-size:11px">L${i.level}${i.slot ? '/K' + esc(i.slot) : ''}</span></span>
          <span style="font-weight:700;color:var(--biru);white-space:nowrap">${i.qty} pcs</span>
        </div>`).join('')
      : '<div style="color:#94a3b8;font-style:italic;padding:4px 0">— rak kosong —</div>';
    const sisa = x.isi.length > 8 ? `<div class="baris" style="color:#64748b">… dan ${x.isi.length - 8} lagi</div>` : '';
    return `<div class="rak-blok">
      <div class="rak-head ${kls}">
        <span class="rak-kode">${esc(x.label)}</span>
        <span class="badge ${x.kosong ? 'badge-abu' : 'badge-hijau'}">${x.kosong ? 'kosong' : x.total + ' pcs'}</span>
      </div>
      <div class="rak-isi">${isi}${sisa}</div>
      <div class="rak-aksi">
        <button class="btn-mini" onclick="lihatDi3D('${x.rak.id}')">🏙️ Lihat di 3D</button>
        <button class="btn-mini" style="background:#fee2e2;color:#b91c1c" onclick="hapusRak('${x.rak.id}')">🗑 Hapus rak</button>
      </div>
    </div>`;
  }).join('');
}

/* Lompat dari menu Peta ke tampilan 3D, kamera fokus ke rak itu.
   Satu-satunya arah "menu → 3D"; 3D sendiri yang menyinkronkan balik. */
function lihatDi3D(rakId) {
  if (typeof Scene3D === 'undefined' || !Scene3D.fokus) { toast('Tampilan 3D belum tersedia'); return; }
  const lok = $('#petaLokasi') && $('#petaLokasi').value;
  if (lok && GK.getLokasiAktif() !== lok) GK.setLokasiAktif(lok);
  Scene3D.fokus(rakId);
}

function buatRakStandarUI() {
  const lokId = $('#petaLokasi').value;
  if (!lokId) { toast('Pilih lokasi dulu'); return; }
  const lok = GK.lokasiList().find(l => l.id === lokId);
  const peta = GK.petaRak(lokId);
  const buat = function () {
    const r = GK.rakStandarBuat(lokId);
    if (!r.ok) { toast('⚠️ ' + r.pesan); return; }
    $('#petaHasilBuat').innerHTML = `<div class="item" style="background:#dcfce7;border-color:#86efac">
    <div class="item-sub">✅ <b>${r.zonaBaru}</b> zona baru · <b>${r.rakBaru}</b> rak dibuat<br>
    <span style="font-size:11px;color:#64748b">Struktur: LCD(A) · Battery(B) · Sparepart(C) · Aksesoris(D)</span></div>
  </div>`;
    toast(`✅ ${r.rakBaru} rak dibuat`);
    renderPetaIsi();
  };
  if (peta.length) {
    konfirmasi(`Lokasi ${lok ? lok.kode : '?'} sudah punya ${peta.length} rak.\n\nTetap buat struktur standar? (rak yang sudah ada akan dilewati)`,
      'Buat Struktur Standar', buat, 'Buat juga');
    return;
  }
  buat();
}


/* ============================================================
   PETAKAN SAMBIL OPNAME
   Kalau barang belum punya rak, tawarkan taruh ke rak.
   ============================================================ */
function tawarkanPetakan(prod) {
  // hapus catatan opname lama untuk barang ini (akan diganti setelah dipetakan)
  if (opnameTerpilih) {
    const lama = GK.opnameItem(opnameTerpilih).filter(x => x.produk_id === prod.id).map(x => x.id);
    if (lama.length) GK.opnameItemHapus(lama);
    barisOpnameSemua(prod.id).forEach(function (b) { b.remove(); });
  }
  const lokId = GK.getLokasiAktif();
  const raks = GK.rakListLokasi ? GK.rakListLokasi(lokId) : semuaRak();
  if (!raks.length) {
    toast('⚠️ Belum ada rak. Buat dulu di menu 🗺️ Peta Rak');
    return;
  }
  const opsi = raks.map(r => `<option value="${r.id}">${esc(GK.rakLengkap(r.id).label)}</option>`).join('');
  const rakSekarang = $('#opnameRak').value;

  modal(`📍 Taruh ${prod.nama}`,
    `<p style="margin-top:0">Barang ini <b>belum punya rak</b>.</p>
     <div class="item" style="margin-bottom:12px">
       <div class="item-judul">${esc(prod.nama)}${prod.varian ? ' — ' + esc(prod.varian) : ''}</div>
       <div class="item-sub"><span class="item-sku">${esc(prod.sku)}</span></div>
     </div>
     <label>Scan QR Rak</label>
     <div class="scan-box" style="margin-bottom:8px">
       <input type="text" id="pkScanRak" class="scan-input" placeholder="Scan QR di rak…" autocomplete="off">
     </div>
     <label>Rak</label>
     <select id="pkRak">${opsi}</select>
     <label>Jumlah Fisik</label>
     <input type="number" id="pkQty" value="1" min="1" inputmode="numeric">
     <button class="btn-primary" onclick="simpanPetakan('${prod.id}')">✓ Petakan & Hitung</button>
     <button class="btn-outline" onclick="tutupModal()">Lewati</button>`);

  if (rakSekarang) $('#pkRak').value = rakSekarang;
  setTimeout(() => {
    const el = $('#pkScanRak');
    if (el) {
      el.focus();
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const kata = el.value.trim();
          const r = rakDariScan(kata);
          if (r) { $('#pkRak').value = r.id; el.value = ''; toast('📍 ' + r.label); $('#pkQty').focus(); }
          else toast('QR tidak dikenali');
        }
      });
    }
  }, 300);
}

function simpanPetakan(prodId) {
  const rak_id = $('#pkRak').value;
  const qty = Number($('#pkQty').value) || 0;
  if (!rak_id) { toast('Pilih rak dulu'); return; }
  if (qty <= 0) { toast('Jumlah tidak valid'); return; }

  const prod = GK.produkList().find(x => x.id === prodId);
  GK.petakanCepat(prodId, rak_id, qty, 'set');

  // kalau sedang opname, sekalian catat hitungannya
  if (opnameTerpilih) {
    GK.opnameItemSet(opnameTerpilih, prodId, rak_id, qty, qty, '');
  }
  tutupModal();
  toast(`✅ ${prod ? prod.nama : 'Barang'} → ${GK.rakLengkap(rak_id).label} (${qty} pcs)`);

  // kalau rak yang dipetakan = rak yang sedang dihitung, segarkan
  if ($('#opnameRak').value === rak_id) renderHitung();
  tampilkanRingkasOpname();
  const inp = $('#opnameScanBarang');
  if (inp) inp.focus();
}

/* ============================================================
   PETAKAN ISI RAK — pilih barang dari daftar produk
   ============================================================ */

let pkRakTerpilih = '';
let pkBarang = {};   // {produk_id: qty}

function renderPetakanRak() {
  const sel = $('#pkRakPilih');
  if (!sel) return;
  const lokId = $('#petaLokasi') ? $('#petaLokasi').value : GK.getLokasiAktif();
  const raks = GK.rakListLokasi(lokId);
  // pastikan rak terpilih memang milik lokasi ini (anti bocor antar cabang)
  if (pkRakTerpilih && !raks.some(r => r.id === pkRakTerpilih)) pkRakTerpilih = '';
  sel.innerHTML = raks.length
    ? raks.map(r => `<option value="${r.id}">${esc(GK.rakLengkap(r.id).label)}</option>`).join('')
    : '<option value="">— belum ada rak —</option>';
  if (!pkRakTerpilih && raks.length) pkRakTerpilih = raks[0].id;
  sel.value = pkRakTerpilih;
  renderPkRakInfo();
  renderPkDaftarProduk();
  renderPkKeranjang();
}

function renderPkRakInfo() {
  const el = $('#pkRakInfo');
  if (!el) return;
  const rakId = $('#pkRakPilih').value;
  if (!rakId) { el.innerHTML = ''; return; }
  const isi = GK.posisiDiRak(rakId).filter(p => Number(p.qty) > 0);
  const total = isi.reduce((s, x) => s + Number(x.qty), 0);
  el.innerHTML = isi.length
    ? `<b>${esc(GK.rakLengkap(rakId).label)}</b> — sudah berisi ${isi.length} jenis · ${total} pcs`
    : `<b>${esc(GK.rakLengkap(rakId).label)}</b> — rak masih kosong`;
}

function renderPkDaftarProduk() {
  const el = $('#pkDaftarProduk');
  if (!el) return;
  const kata = ($('#pkCariProduk').value || '').trim();
  const lokId = $('#petaLokasi') ? $('#petaLokasi').value : GK.getLokasiAktif();
  const rakId = $('#pkRakPilih').value;

  let list = kata ? GK.produkCari(kata) : GK.produkList();
  list = list.slice(0, 40);

  if (!list.length) {
    el.innerHTML = '<div class="empty">Tidak ada produk cocok.<br><br>Produk baru?<br>Impor dulu di menu 📦 Produk atau 🔍 Bandingkan iNOX.</div>';
    return;
  }

  el.innerHTML = list.map(p => {
    const ss = GK.stokSistemBySku(p.sku, lokId);
    const stokRak = GK.stokProduk(p.id);
    const dipilih = pkBarang[p.id] !== undefined;
    const diRakIni = rakId && GK.posisiProduk(p.id).some(x => x.rak_id === rakId);
    return `<div class="pilih-prod ${dipilih ? 'terpilih' : ''}" onclick="pkToggle('${p.id}')">
      <div class="info">
        <div class="nm">${esc(p.nama)}${p.varian ? ' — ' + esc(p.varian) : ''}</div>
        <div class="sk">${esc(p.sku)}${diRakIni ? ' · <span style="color:#15803d">sudah di rak ini</span>' : ''}</div>
      </div>
      <div class="angka">
        ${ss ? `<div style="color:#1b4b8f">sistem ${ss.stok}</div>` : '<div style="color:#cbd5e1">—</div>'}
        <div style="color:#64748b">rak ${stokRak}</div>
      </div>
      <div style="font-size:18px;color:${dipilih ? '#1b4b8f' : '#cbd5e1'}">${dipilih ? '✓' : '+'}</div>
    </div>`;
  }).join('');
}

function pkToggle(prodId) {
  if (pkBarang[prodId] !== undefined) {
    delete pkBarang[prodId];
  } else {
    // isi otomatis dengan angka sistem kalau ada
    const lokId = $('#petaLokasi') ? $('#petaLokasi').value : GK.getLokasiAktif();
    const p = GK.produkList().find(x => x.id === prodId);
    const ss = p ? GK.stokSistemBySku(p.sku, lokId) : null;
    pkBarang[prodId] = ss ? Number(ss.stok) : 1;
  }
  renderPkDaftarProduk();
  renderPkKeranjang();
}

function renderPkKeranjang() {
  const el = $('#pkKeranjang');
  if (!el) return;
  const ids = Object.keys(pkBarang);
  if (!ids.length) {
    el.innerHTML = '<div class="empty">Belum ada barang dipilih.<br>Ketuk barang di atas untuk memilih.</div>';
    return;
  }
  const total = ids.reduce((s, k) => s + Number(pkBarang[k]), 0);
  el.innerHTML = `<div style="font-weight:700;font-size:13px;margin-bottom:6px">
      Akan dipetakan ke rak (${ids.length} jenis · ${total} pcs)
    </div>` +
    ids.map(pid => {
      const p = GK.produkList().find(x => x.id === pid);
      if (!p) return '';
      return `<div class="pilih-prod">
        <div class="info">
          <div class="nm">${esc(p.nama)}${p.varian ? ' — ' + esc(p.varian) : ''}</div>
          <div class="sk">${esc(p.sku)}</div>
        </div>
        <input type="number" value="${pkBarang[pid]}" min="0" inputmode="numeric"
               style="width:70px;text-align:center;font-weight:700"
               onchange="pkUbahQty('${pid}', this.value)">
        <div style="font-size:18px;color:#b91c1c;cursor:pointer" onclick="pkHapus('${pid}')">✕</div>
      </div>`;
    }).join('');
}

function pkUbahQty(prodId, nilai) {
  const v = Number(nilai);
  if (!v || v <= 0) delete pkBarang[prodId];
  else pkBarang[prodId] = v;
  renderPkKeranjang();
}
function pkHapus(prodId) {
  delete pkBarang[prodId];
  renderPkDaftarProduk();
  renderPkKeranjang();
}

function pkSimpan() {
  const rakId = $('#pkRakPilih').value;
  if (!rakId) { toast('Pilih rak dulu'); return; }
  const ids = Object.keys(pkBarang);
  if (!ids.length) { toast('Pilih barang dulu'); return; }

  const lab = GK.rakLengkap(rakId).label;
  const total = ids.reduce((s, k) => s + Number(pkBarang[k]), 0);
  konfirmasi(`Petakan ${ids.length} jenis barang (${total} pcs) ke ${lab}?\n\nBarang yang sudah ada di rak itu akan diperbarui jumlahnya.`,
    'Petakan ke Rak', function () {
      let berhasil = 0;
      ids.forEach(pid => {
        const r = GK.petakanCepat(pid, rakId, pkBarang[pid], 'set');
        if (r.ok) berhasil++;
      });

      toast(`✅ ${berhasil} barang dipetakan ke ${lab}`);
      pkBarang = {};
      renderPkRakInfo();
      renderPkDaftarProduk();
      renderPkKeranjang();
      renderPetaIsi();
    }, 'Petakan');
}

/* ---------- PENGATURAN SUARA & GETAR ---------- */
function renderSuara() {
  if (typeof Suara === 'undefined') return;
  const s = $('#setSuara'), g = $('#setGetar'), v = $('#setVolume');
  if (s) s.checked = Suara.aktif;
  if (g) g.checked = Suara.getarAktif;
  if (v) v.value = Math.round(Suara.volume * 100);
  const info = $('#infoSuara');
  if (info) {
    info.innerHTML = Suara.bisaGetar
      ? '✅ Getar didukung di perangkat ini.'
      : '⚠️ Perangkat/browser ini mungkin tidak mendukung getar. Bunyi tetap jalan.';
  }
}

function pasangSuara() {
  if (typeof Suara === 'undefined') return;
  if ($('#setSuara')) $('#setSuara').addEventListener('change', e => {
    Suara.setAktif(e.target.checked);
    toast(e.target.checked ? '🔊 Bunyi dinyalakan' : '🔇 Bunyi dimatikan');
  });
  if ($('#setGetar')) $('#setGetar').addEventListener('change', e => {
    Suara.setGetar(e.target.checked);
    toast(e.target.checked ? '📳 Getar dinyalakan' : 'Getar dimatikan');
    if (e.target.checked) Suara.mainkan('info');
  });
  if ($('#setVolume')) $('#setVolume').addEventListener('input', e => {
    Suara.setVolume(Number(e.target.value) / 100);
  });
  if ($('#btnUjiSuara')) $('#btnUjiSuara').onclick = () => Suara.uji();
}

/* ============================================================
   PENGALIH CABANG — cek cabang lain dengan cepat
   ============================================================ */

function bukaPilihCabang() {
  const el = $('#cabangPanel');
  const ov = $('#cabangOverlay');
  if (!el) return;
  renderDaftarCabang();
  el.classList.add('buka');
  ov.classList.add('buka');
}

function tutupPilihCabang() {
  const el = $('#cabangPanel');
  const ov = $('#cabangOverlay');
  if (el) el.classList.remove('buka');
  if (ov) ov.classList.remove('buka');
}

function renderDaftarCabang() {
  const el = $('#cabangDaftar');
  if (!el) return;
  const aktif = GK.getLokasiAktif();
  const loks = (GK.lokasiBoleh ? GK.lokasiBoleh() : GK.lokasiList()) || [];

  if (!loks.length) {
    el.innerHTML = '<div class="empty">Belum ada cabang.<br><br>Buat di menu 🗄️ Master Rak → tab Lokasi.</div>';
    return;
  }

  el.innerHTML = loks.map(l => {
    const ss = GK.stokSistemList(l.id);
    const unitSistem = ss.reduce((s, x) => s + Number(x.stok), 0);
    const raks = GK.rakListLokasi ? GK.rakListLokasi(l.id).length : 0;
    const isAktif = l.id === aktif;

    // hitung unit di rak
    let unitRak = 0;
    if (GK.rakListLokasi) {
      GK.rakListLokasi(l.id).forEach(r => {
        GK.posisiDiRak(r.id).forEach(p => { unitRak += Number(p.qty); });
      });
    }

    const barisStok = ss.length
      ? `📦 sistem <b>${unitSistem.toLocaleString('id-ID')}</b> · rak <b>${unitRak.toLocaleString('id-ID')}</b>`
      : '<span style="color:#b45309">⚠️ belum ada data sistem</span>';

    return `<div class="cabang-pilih ${isAktif ? 'aktif' : ''}" onclick="pilihCabang('${l.id}')">
      <div class="kode">${esc(l.kode)}</div>
      <div class="ket">
        <div class="nm">${esc(l.nama)}${isAktif ? ' <span class="badge badge-hijau" style="font-size:9px">aktif</span>' : ''}</div>
        <div class="st">${raks} rak · ${barisStok}</div>
      </div>
      ${isAktif ? '<span style="color:#1b4b8f;font-size:18px">✓</span>' : '<span style="color:#cbd5e1;font-size:18px">›</span>'}
    </div>`;
  }).join('');
}

function pilihCabang(lokasiId) {
  GK.setLokasiAktif(lokasiId);
  const l = GK.lokasiList().find(x => x.id === lokasiId);
  tutupPilihCabang();
  segarkanLokasiPill();

  // segarkan halaman yang sedang dibuka
  const halamanAktif = document.querySelector('.page.active');
  const nama = halamanAktif ? halamanAktif.id.replace('page-', '') : 'home';
  if (nama === 'banding') { const s = $('#bdLokasi'); if (s) s.value = lokasiId; }
  pindahPage(nama);

  toast('📍 Beralih ke ' + (l ? l.kode : '?'));
}

/* pill di header kini hanya menampilkan kode + ikon */


/* ============================================================
   DENAH 2D + TATA RAK
   ------------------------------------------------------------
   Bekerja di METER, sama seperti 3D. Fungsi hitungTata() milik
   scene3d dipakai lewat Scene3D.tataGrid() — kalau app.js punya
   rumus sendiri, denah dan 3D akan diam-diam berbeda begitu
   RX/GAPX diubah, dan user merapikan denah tapi 3D tetap meleset.
   ============================================================ */
const DN = {
  lok: null, rak: [], zona: [], pilih: null, drag: null,
  auto: false, zoom: 1, k: 1, cx: 0, cz: 0, warnaZona: [], sentuh: false
};
const DN_SNAP = 0.05;

function dnPalet(i) {
  const w = ['#2f6fd0', '#0f9d58', '#f0821e', '#9334e6', '#e11d48', '#0891b2', '#65a30d', '#c026d3'];
  return w[i % w.length];
}
function dnBulat(v) { return Math.round(v / DN_SNAP) * DN_SNAP; }

/* ---- memuat state dari store ---- */
function denahMuat(lokId) {
  const cv = $('#denahCv');
  if (!cv || !lokId) return;
  DN.lok = lokId;
  DN.zona = GK.zonaList(lokId) || [];
  DN.warnaZona = DN.zona.map((z, i) => ({ id: z.id, kode: z.kode, nama: z.nama, w: dnPalet(i) }));
  const zc = {}; DN.warnaZona.forEach(z => { zc[z.id] = z.w; });
  DN.rak = (GK.rakTataSemua(lokId) || []).map(r => ({
    id: r.id, kode: r.kode, label: r.label, zona_id: r.zona_id,
    level_count: r.level_count, w: zc[r.zona_id] || '#64748b',
    tata: r.tata ? { x: r.tata.x, z: r.tata.z, rot: r.tata.rot } : null,
    bentrok: false
  }));
  DN.pilih = null; DN.drag = null; DN.k = 0;
  denahHitungTata();
  denahHitungTransform();
  denahGambar();
  denahKabar();
}

/* ---- (1) turunkan posisi dari `tata` yang TERSIMPAN ----
   HANYA dipanggil saat memuat, saat pindah ke mode pratinjau GRID, dan
   setelah ragukan dibatalkan. JANGAN dipanggil saat sedang menggeser atau
   memutar — fungsi ini menimpa r.x/r.z/r.rot dari r.tata, sehingga
   perubahan yang sedang dibuat hilang seketika (terbukti: ↻ Putar diam).
   Ficha: POSISI HIDUP di r.x/r.z/r.rot; ini hanya "muat ulang dari disk". */
function denahHitungTata() {
  if (!DN.rak.length) return;
  /* Langsung ke store, sama seperti 3D. Sebelumnya lewat Scene3D.tataGrid
     (yaitu fungsi scene3d) - sehingga denah dan 3D tetap punya dua salinan
     yang harus dijaga manual. */
  const src = DN.rak.map(r => ({ id: r.id, tata: DN.auto ? null : r.tata }));
  const out = GK.rakTataHitung(src);
  DN.rak.forEach((r, i) => {
    r.x = out[i].x; r.z = out[i].z; r.rot = out[i].rot;
    r.sx = out[i].sx; r.sz = out[i].sz; r.man = out[i].manual;
  });
  denahCekBentrok();
}

/* ---- (2) cek tumpang tindih, TANPA menyentuh posisi ----
   Dipisah dari denahHitungTata() tepat karenareason itu: geser & putar
   butuh memeriksa bentrok pada posisi yang baru, tanpa memuat ulang
   posisi lama. */
function denahCekBentrok() {
  DN.rak.forEach(r => { r.bentrok = false; });
  for (let i = 0; i < DN.rak.length; i++) {
    for (let j = i + 1; j < DN.rak.length; j++) {
      if (GK.rakTumpang(DN.rak[i], DN.rak[j])) { DN.rak[i].bentrok = true; DN.rak[j].bentrok = true; }
    }
  }
}

/* ---- transform dunia <-> layar ----
   Dipisah dari gambar supaya beku saat menggeser. Kunci: DENAH dan 3D
   memakai arah yang sama - +X ke kanan, +Z ke BAWAH, dan depan gudang
   (+Z, tempat pintu) ada di BAWAH denah. */
function denahHitungTransform() {
  if (!DN.rak.length) { DN.k = 0; return; }
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  DN.rak.forEach(r => {
    x0 = Math.min(x0, r.x - r.sx / 2); x1 = Math.max(x1, r.x + r.sx / 2);
    z0 = Math.min(z0, r.z - r.sz / 2); z1 = Math.max(z1, r.z + r.sz / 2);
  });
  const cv = $('#denahCv');
  const W = cv ? (cv.clientWidth || 340) : 340, H = cv ? (cv.clientHeight || 340) : 340;
  const pad = 22;
  DN.k = Math.min((W - pad * 2) / Math.max(0.2, x1 - x0), (H - pad * 2) / Math.max(0.2, z1 - z0)) * DN.zoom;
  DN.cx = (x0 + x1) / 2; DN.cz = (z0 + z1) / 2;
  /* Batas juga disimpan: gambar grid 1 meter membacanya. Dulu dihitung
     sebagai variabel lokal `b` di dalam gambar; waktu batas dipindah ke sini,
     pemanggilnya lupa dan.grid diam-diam memakai objek yang tidak ada -
     ReferenceError yang HANYA muncul saat denah benar-benar dibuka. */
  DN.bx0 = x0; DN.bx1 = x1; DN.bz0 = z0; DN.bz1 = z1;
}

/* ---- gambar ---- */
function denahGambar() {
  const cv = $('#denahCv');
  if (!cv) return;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const W = cv.clientWidth || 340, H = cv.clientHeight || 340;
  cv.width = W * dpr; cv.height = H * dpr;
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);

  if (!DN.rak.length) {
    g.fillStyle = '#64748b'; g.font = '14px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText('Belum ada rak di lokasi ini.', W / 2, H / 2);
    return;
  }
  /* JANGAN hitung transform di sini. Kalau k/cx/cz dihitung ulang tiap
     gambar, memindahkan rak ikut menggeser & mengecilkan tampilan, jadi rak
     yang sedang dipegang BERgeser dari jarinya ("melorot").
     Transform hanya dihitung denahHitungTransform() - saat muat, ganti
     lokasi, atau zoom. */

  if (!DN.k) denahHitungTransform();
  const k = DN.k, cx = DN.cx, cz = DN.cz;
  const SX = wx => W / 2 + (wx - cx) * k;
  const SZ = wz => H / 2 + (wz - cz) * k;

  /* grid 1 meter */
  g.strokeStyle = 'rgba(100,116,139,.18)'; g.lineWidth = 1;
  g.beginPath();
  for (let m = Math.ceil(DN.bx0); m <= DN.bx1; m++) { g.moveTo(SX(m), 0); g.lineTo(SX(m), H); }
  for (let m = Math.ceil(DN.bz0); m <= DN.bz1; m++) { g.moveTo(0, SZ(m)); g.lineTo(W, SZ(m)); }
  g.stroke();

  /* Arah denah HARUS sama dengan 3D: di 3D kamera berdiri di sisi +Z, jadi
     depan gudang (pintu) ada di +Z dan denah menaruhnya di BAWAH.
     Label ini pernah terbalik ("↑ depan gudang") padahal 3D sebaliknya. */
  g.fillStyle = 'rgba(100,116,139,.6)'; g.font = '10px system-ui, sans-serif';
  g.textAlign = 'left'; g.textBaseline = 'bottom';
  g.fillText('↓ depan gudang (pintu)', 6, H - 6);
  g.textBaseline = 'alphabetic';

  /* rak */
  DN.rak.forEach(r => {
    const px = SX(r.x - r.sx / 2), pz = SZ(r.z - r.sz / 2);
    const pw = r.sx * k, ph = r.sz * k;
    const dip = (DN.pilih === r.id);
    g.fillStyle = r.bentrok ? '#e5484d' : (dip ? r.w : r.w + 'cc');
    g.fillRect(px, pz, pw, ph);
    g.strokeStyle = dip ? '#0f172a' : 'rgba(15,23,42,.45)';
    g.lineWidth = dip ? 2.5 : 1;
    g.strokeRect(px + .5, pz + .5, pw - 1, ph - 1);
    /* tanda rak manual / diputar */
    if (r.rot) {
      g.strokeStyle = '#fff'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(px + 4, pz + ph - 4); g.lineTo(px + 4, pz + 4); g.lineTo(px + pw - 4, pz + 4); g.stroke();
    }
    if (r.man && !dip) {
      g.fillStyle = '#fbbf24';
      g.beginPath(); g.arc(px + pw - 6, pz + 6, 3, 0, 6.3); g.fill();
    }
    /* kode rak */
    g.fillStyle = dip ? '#fff' : 'rgba(15,23,42,.82)';
    g.font = (pw > 34 ? '11px' : '9px') + ' system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save();
    if (ph > 15 && pw < 46) { g.translate(px + pw / 2, pz + ph / 2); g.rotate(-Math.PI / 2); g.fillText(r.kode, 0, 0); }
    else g.fillText(r.kode, px + pw / 2, pz + ph / 2);
    g.restore();
  });

  const info = $('#denahInfo');
  if (info) {
    const manual = DN.rak.filter(r => r.man && !DN.auto).length;
    const bentrok = DN.rak.filter(r => r.bentrok).length;
    info.textContent = DN.auto ? 'GRID OTOMATIS (pratinjau)'
      : (bentrok ? '\u26a0 ' + bentrok + ' TUMPANG TINDIH'
        : (manual ? manual + '/' + DN.rak.length + ' manual' : 'semua grid'));
    info.style.background = bentrok ? '#fee2e2' : '#dbeafe';
    info.style.color = bentrok ? '#b91c1c' : '#1e40af';
  }
}

/* ---- kabar / info ---- */
function denahKabar() {
  const el = $('#denahKabar');
  if (!el) return;
  const bentrok = DN.rak.filter(r => r.bentrok);
  if (DN.auto) {
    el.innerHTML = '\u2137\ufe0f <b>Pratinjau grid otomatis.</b> Ini tampilan tanpa tata manual — belum ada yang disimpan. Ketuk GRID lagi untuk kembali ke tata rakmu.';
    el.style.background = '#fef3c7'; el.style.border = '1px solid #fcd34d';
    return;
  }
  if (bentrok.length) {
    const nama = bentrok.map(r => r.kode).join(', ');
    el.innerHTML = '\u26a0\ufe0f <b>Rak tumpang tindih:</b> ' + nama + '. Geser supaya tidak menimpa rak lain.';
    el.style.background = '#fee2e2'; el.style.border = '1px solid #fca5a5';
    return;
  }
  const r = DN.rak.find(x => x.id === DN.pilih);
  if (r) {
    el.innerHTML = '<b>' + esc(r.label) + '</b> \u00b7 ' + r.level_count + ' level \u00b7 ' +
      (r.man ? 'posisi manual ' + r.x.toFixed(2) + 'm / ' + r.z.toFixed(2) + 'm' + (r.rot ? ' \u00b7 diputar 90\u00b0' : '')
        : 'masih di grid otomatis');
    el.style.background = '#eff6ff'; el.style.border = '1px solid #bfdbfe';
    return;
  }
  el.innerHTML = '👉 Ketuk satu rak untuk lihat detailnya, lalu <b>seret</b> untuk memindah.';
  el.style.background = '#f1f5f9'; el.style.border = '1px solid #cbd5e1';
}

/* ---- simpan ---- */
function denahSimpanRak(r) {
  const bentrokLain = DN.rak.some(o => o !== r && o.bentrok);
  if (bentrokLain || r.bentrok) {
    toast('\u26a0\ufe0f ' + r.kode + ' menimpa rak lain \u2014 geser dulu');
    return false;
  }
  const res = GK.rakTataSimpan(r.id, { x: r.x, z: r.z, rot: r.rot });
  if (!res.ok) { toast('\u274c ' + res.pesan); return false; }
  r.tata = { x: r.x, z: r.z, rot: r.rot };
  if (window.Scene3D) Scene3D.perbarui();
  return true;
}
function dnPilih() { return DN.rak.find(r => r.id === DN.pilih); }

function denahPasang() {
  const cv = $('#denahCv');
  if (!cv || cv.__dn) return;
  cv.__dn = true;

  const keTata = e => {
    const rect = cv.getBoundingClientRect();
    return { px: e.clientX - rect.left, pz: e.clientY - rect.top };
  };
  const keRak = (px, pz) => {
    const wx = DN.cx + (px - cv.clientWidth / 2) / DN.k;
    const wz = DN.cz + (pz - cv.clientHeight / 2) / DN.k;
    for (let i = DN.rak.length - 1; i >= 0; i--) {
      const r = DN.rak[i];
      if (Math.abs(wx - r.x) <= r.sx / 2 && Math.abs(wz - r.z) <= r.sz / 2) return r;
    }
    return null;
  };

  cv.addEventListener('pointerdown', e => {
    if (DN.auto) { toast('\u2137\ufe0f Mode pratinjau \u2014 ketuk GRID dulu untuk bisa menggeser'); return; }
    const { px, pz } = keTata(e);
    const r = keRak(px, pz);
    DN.pilih = r ? r.id : null;
    if (r) {
      const wx = DN.cx + (px - cv.clientWidth / 2) / DN.k;
      const wz = DN.cz + (pz - cv.clientHeight / 2) / DN.k;
      DN.drag = { r, dx: r.x - wx, dz: r.z - wz, geser: false };
      cv.setPointerCapture(e.pointerId);
    }
    denahGambar(); denahKabar();
  });

  cv.addEventListener('pointermove', e => {
    if (!DN.drag) return;
    e.preventDefault();
    const { px, pz } = keTata(e);
    const r = DN.drag.r;
    r.x = dnBulat(DN.cx + (px - cv.clientWidth / 2) / DN.k + DN.drag.dx);
    r.z = dnBulat(DN.cz + (pz - cv.clientHeight / 2) / DN.k + DN.drag.dz);
    DN.drag.geser = true;
    denahCekBentrok();          /* merah langsung saat sedang diseret */
    denahGambar();
  });

  cv.addEventListener('pointerup', e => {
    const d = DN.drag;
    DN.drag = null;
    if (!d) return;
    try { cv.releasePointerCapture(e.pointerId); } catch (_) { }
    if (d.geser) {
      denahCekBentrok();
      if (d.r.bentrok) {
        toast('\u26a0\ufe0f ' + d.r.kode + ' menimpa rak lain \u2014 tidak disimpan');
        denahMuat(DN.lok);
      } else denahSimpanRak(d.r);
    }
    denahGambar(); denahKabar();
  });
  cv.addEventListener('pointercancel', () => { DN.drag = null; });
  /* Ukuran kanvas berubah (HP diputar / panel dibuka) -> skala px per meter
     jadi salah, rak terlihat di tempat yang tidak sama dengan 3D. */
  if (window.ResizeObserver) {
    new ResizeObserver(() => { denahHitungTransform(); denahGambar(); }).observe(cv);
  }

  const bind = (sel, fn) => { const b = $(sel); if (b) b.onclick = fn; };
  bind('#dnAuto', () => { DN.auto = !DN.auto; denahHitungTata(); denahHitungTransform(); denahGambar(); denahKabar(); });
  bind('#dnIn', () => { DN.zoom = Math.min(3, DN.zoom * 1.25); denahHitungTransform(); denahGambar(); });
  bind('#dnOut', () => { DN.zoom = Math.max(0.35, DN.zoom / 1.25); denahHitungTransform(); denahGambar(); });
  bind('#dnRot', () => {
    if (DN.auto) return toast('\u2137\ufe0f Ketuk GRID dulu');
    const r = dnPilih();
    if (!r) return toast('👇 Pilih rak dulu');
    const lama = { x: r.x, z: r.z, rot: r.rot };
    r.rot = r.rot ? 0 : 1;
    /* rot menukar footprint -> _sx/_sz ikut ditukar SEBELUM cek bentrok,
       kalau tidak ceknya memakai ukuran lama dan bentrok lolos. */
    const D = Scene3D.dimRak();
    r.sx = r.rot ? D.RZ : D.RX; r.sz = r.rot ? D.RX : D.RZ;
    denahCekBentrok();
    if (r.bentrok) {
      r.x = lama.x; r.z = lama.z; r.rot = lama.rot;
      r.sx = lama.rot ? D.RZ : D.RX; r.sz = lama.rot ? D.RX : D.RZ;
      denahCekBentrok(); denahGambar(); denahKabar();
      return toast('\u26a0\ufe0f Diputar \u2192 menimpa rak lain');
    }
    denahSimpanRak(r); denahGambar(); denahKabar();
  });
  bind('#dnReset1', () => {
    if (DN.auto) return toast('\u2137\ufe0f Ketuk GRID dulu');
    const r = dnPilih();
    if (!r) return toast('👇 Pilih rak dulu');
    const res = GK.rakTataReset(r.id);
    if (!res.ok) return toast('\u274c ' + res.pesan);
    toast('\u21ba ' + r.kode + ' kembali ke grid');
    denahMuat(DN.lok);
    if (window.Scene3D) Scene3D.perbarui();
  });
  /* konfirmasi() di app.js berbasis CALLBACK (bukan Promise) — kalau
     dipanggil dengan await,ze evaluation selalu lanjut dan reset terjadi
     tanpa user mengonfirmasi. */
  bind('#dnResetAll', () => {
    if (DN.auto) return toast('\u2137\ufe0f Ketuk GRID dulu');
    konfirmasi('Semua posisi manual di lokasi ini dihapus dan kembali ke grid otomatis. Bisa dikembalikan lewat backup.', 'Ratakan Semua Rak?', () => {
      const res = GK.rakTataReset(null, DN.lok);
      if (!res.ok) return toast('\u274c ' + res.pesan);
      toast('\u21ba ' + res.jumlah + ' rak kembali ke grid');
      denahMuat(DN.lok);
      if (window.Scene3D) Scene3D.perbarui();
    }, '\u232b Ratakan');
  });
  bind('#dnSimpan', () => {
    if (DN.auto) return toast('\u2137\ufe0f Ketuk GRID dulu');
    const bentrok = DN.rak.filter(r => r.bentrok);
    if (bentrok.length) return toast('\u26a0\ufe0f Ada rak tumpang tindih: ' + bentrok.map(r => r.kode).join(', '));
    let n = 0;
    DN.rak.forEach(r => { if (r.man && denahSimpanRak(r)) n++; });
    denahGambar(); denahKabar();
    toast(n ? '\u2705 ' + n + ' rak disimpan' : '\u2713 Semua rak sudah tersimpan');
  });
}

/* ============================================================
   app.js — RETUR (rak karantina + 3 hasil cek)
   ============================================================ */
function returLokasiId() { return GK.getLokasiAktif(); }

function renderRetur() {
  const lokId = returLokasiId();
  const lok = GK.lokasiList().find(l => l.id === lokId);
  const karantina = GK.rakReturList(lokId);
  const normal = GK.rakListLokasi(lokId).filter(r => GK.rakPeran(r.id) !== 'retur');
  const R = GK.returRingkas(lokId);

  const badge = $('#badgeRetur');
  if (badge) badge.textContent = R.menunggu ? String(R.menunggu) : '';

  $('#returInfoLokasi').innerHTML =
    'Lokasi: <b>' + esc(lok ? lok.kode + ' \u00b7 ' + lok.nama : '?') + '</b> \u00b7 ' +
    '<b>' + normal.length + '</b> rak normal, <b>' + karantina.length + '</b> rak karantina';

  $('#returKosong').style.display = karantina.length ? 'none' : '';
  $('#returForm').style.display = karantina.length ? '' : 'none';

  /* produk yang benar-benar ada stoknya di lokasi ini */
  const rakNormalIds = normal.map(r => r.id);
  const produkAda = GK.produkList().filter(p =>
    rakNormalIds.some(rid => GK.posisiDiRak(rid).some(x => x.produk_id === p.id && Number(x.qty) > 0)));
  isiSelectProduk($('#returProduk'), produkAda);
  isiSelectRak($('#returDari'), rakNormalIds);
  isiSelectRak($('#returKarantina'), karantina.map(r => r.id));
  isiPilihanLevelRetur();

  const per = R.perKondisi || {};
  $('#returRingkas').innerHTML =
    '<b>' + R.total + '</b> sesi retur \u00b7 <b>' + R.menunggu + '</b> menunggu cek \u00b7 total <b>' + R.jumlah + '</b> pcs<br>' +
    Object.keys(per).length
      ? Object.keys(per).map(k => '\u2022 ' + k + ': <b>' + per[k] + '</b> pcs').join(' \u00b7 ')
      : '<i>Belum ada retur.</i>';

  const list = GK.returList(lokId);
  $('#returList').innerHTML = list.length ? list.map(r => {
    const p = (GK.produkList().find(x => x.id === r.produk_id) || {});
    const warna = r.kondisi === 'Menunggu Cek' ? 'badge-kuning'
      : (r.kondisi === 'Layak' ? 'badge-hijau' : 'badge-merah');
    return '<div class="item">' +
      '<div class="item-top"><div class="item-judul">' + esc(r.kode) + ' \u2014 ' + esc(p.nama || '') + '</div>' +
      '<span class="badge ' + warna + '">' + esc(r.kondisi) + '</span></div>' +
      '<div class="item-sub">' + r.qty + ' pcs \u00b7 dari ' + esc(GK.rakLengkap(r.rak_asal).label) +
      ' \u2192 ' + esc(GK.rakLengkap(r.rak_karantina).label) +
      ' \u00b7 L' + r.level + '\n2026' + new Date(r.waktu).toLocaleDateString('id-ID') +
      (r.catatan ? '<br>' + esc(r.catatan) : '') + '</div>' +
      (r.kondisi === 'Menunggu Cek'
        ? '<div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">' +
            '<button class="btn-mini" onclick="returPutuskan(\'' + r.id + '\',\'Layak\')">\u2705 Layak</button>' +
            '<button class="btn-mini" style="background:#fef3c7;color:#92400e" onclick="returPutuskan(\'' + r.id + '\',\'Cacat\')">\u26A0\ufe0f Cacat</button>' +
            '<button class="btn-mini" style="background:#fee2e2;color:#b91c1c" onclick="returPutuskan(\'' + r.id + '\',\'Tolak\')">\u274C Tolak</button>' +
          '</div>'
        : '<div class="item-sub" style="margin-top:6px">' + (r.ditutup ? 'Selesai dicek' : 'Masih dikarantina') + '</div>') +
      '</div>';
  }).join('') : '<div class="empty">Belum ada retur di lokasi ini.</div>';
}

function isiSelectProduk(sel, daftar) {
  if (!sel) return;
  const v = sel.value;
  sel.innerHTML = daftar.map(p => '<option value="' + esc(p.id) + '">' +
    esc(p.sku + ' \u2014 ' + (p.nama || '') + ' ' + (p.varian || '')) + '</option>').join('');
  if (daftar.some(p => p.id === v)) sel.value = v;
}
function isiSelectRak(sel, ids) {
  if (!sel) return;
  const v = sel.value;
  sel.innerHTML = ids.map(id => '<option value="' + esc(id) + '">' +
    esc(GK.rakLengkap(id).label) + '</option>').join('');
  if (ids.includes(v)) sel.value = v;
}

function isiPilihanLevelRetur() {
  const sel = $('#returLevel');
  if (!sel) return;
  const rakId = $('#returDari').value;
  const pid = $('#returProduk').value;
  const rak = GK.rakList().find(r => r.id === rakId);
  const maks = rak ? Number(rak.level_count) || 1 : 1;
  const lvAda = [...new Set(GK.posisiDiRak(rakId)
    .filter(p => p.produk_id === pid && Number(p.qty) > 0).map(p => Number(p.level) || 0))].sort((a, b) => a - b);
  const opsi = (lvAda.length ? lvAda : Array.from({ length: maks }, (_, i) => i + 1));
  sel.innerHTML = opsi.map(l => '<option value="' + l + '">Level ' + l + '</option>').join('');
}

function returMasukUI() {
  const pid = $('#returProduk').value;
  const dari = $('#returDari').value;
  const kar = $('#returKarantina').value;
  const lv = $('#returLevel').value;
  const qty = Number($('#returQty').value);
  const catatan = $('#returCatatan').value;
  if (!pid || !dari || !kar) { toast('Lengkapi produk, rak asal, dan rak karantina'); return; }
  const r = GK.returMasuk(pid, dari, kar, qty, catatan, lv);
  if (!r.ok) { toast(r.pesan); return; }
  $('#returQty').value = 1;
  $('#returCatatan').value = '';
  toast(r.retur.kode + ' dicatat \u2014 menunggu cek');
  renderRetur();
  segarkanBadgeNotif();
  if (typeof Scene3D !== 'undefined' && Scene3D.perbarui) Scene3D.perbarui();
}

function returPutuskan(id, kondisi) {
  const r = GK.returCari(id);
  if (!r) { toast('Data retur tidak ditemukan'); return; }
  let hasilRak = '';
  if (kondisi === 'Layak') {
    const normal = GK.rakListLokasi(returLokasiId()).filter(x => GK.rakPeran(x.id) !== 'retur');
    if (!normal.length) { toast('Tidak ada rak normal di lokasi ini'); return; }
    hasilRak = normal[0].id;
    const pilih = prompt('Barang Layak dikembalikan ke rak mana?\nKetik kode rak, atau klik OK untuk memakai ' +
      GK.rakLengkap(normal[0].id).label + ':', GK.rakLengkap(normal[0].id).label);
    if (pilih === null) return;
    const cari = normal.find(x => GK.rakLengkap(x.id).label === pilih.trim() ||
      x.kode === pilih.trim() || x.id === pilih.trim());
    if (!cari) { toast('Rak "' + pilih + '" tidak ditemukan di lokasi ini'); return; }
    hasilRak = cari.id;
  }
  const catatan = prompt('Catatan hasil "' + kondisi + '" (boleh dikosongkan):', '') || '';
  const res = GK.returTentukan(id, kondisi, catatan, hasilRak);
  if (!res.ok) { toast(res.pesan); return; }
  toast(r.kode + ' \u2192 ' + kondisi);
  renderRetur();
  segarkanBadgeNotif();
  if (typeof Scene3D !== 'undefined' && Scene3D.perbarui) Scene3D.perbarui();
}
