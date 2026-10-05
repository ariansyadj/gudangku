# 📦 GudangKu by iNOX

Aplikasi gudang mandiri untuk mengelola **posisi rak barang** dan **opname fisik**.
Berjalan **100% offline** — tanpa server, tanpa install, tanpa build step.

Bukan pengganti POS — alat bantu **tata kelola gudang**: barang ini ada di rak mana, dan apakah jumlah fisiknya cocok dengan sistem.

---

## ✨ Fitur

| Menu | Fungsi |
|---|---|
| 🏠 Beranda | Ringkasan stok rak & stok sistem |
| 🔍 Cari / Scan | Cari barang, lihat posisi rak |
| 📥 Barang Masuk | Input barang masuk (level + kotak) |
| 📤 Barang Keluar | Input barang keluar (alasan wajib) |
| ↔️ Pindah Rak | Pindah barang antar rak / level |
| 🔁 Transfer | Transfer antar cabang (2 langkah: kirim → terima) |
| 📋 Opname | Hitung fisik — mode scan (+1 otomatis per scan) |
| 🗺️ Peta Rak | Sebaran barang, buat rak massal |
| 🏷️ Cetak Label | QR label rak untuk ditempel |
| 📦 Produk | Master produk + impor massal |
| 🔍 Bandingkan Sistem | Impor stok resmi + bandingkan dengan fisik |
| 📊 Laporan | Selisih, cek konsistensi, ekspor Excel bersarang |
| 🔐 Hak Akses | Pengguna, peran, izin per lokasi |
| ⚙️ Pengaturan | Backup, ganti PIN, bunyi & getar |

---

## 🚀 Cara Menjalankan

### Cara 1 — Buka langsung (paling gampang)

Unduh repo ini, lalu buka `index.html` di browser pilihan Anda.

### Cara 2 — Server lokal (kalau ingin terasa seperti aplikasi)

```bash
cd gudangku
python3 -m http.server 8080
# lalu buka http://localhost:8080
```

### Login awal

```
username: admin
PIN     : 1234
```

> ⚠️ **Ganti PIN setelah login pertama** (⚙️ Pengaturan).

---

## 💻 Kompatibilitas Perangkat

Aplikasi dirancang **mobile-first**, tapi berjalan di hampir semua perangkat modern.

| Perangkat | Browser | Status |
|---|---|---|
| **iPhone / iPad** | Safari, Chrome | ✅ Penuh |
| **Android** (HP/tablet) | Chrome, Firefox, Samsung Internet | ✅ Penuh |
| **Windows / Linux** | Chrome, Edge, Firefox | ✅ Penuh |
| **macOS** | Safari, Chrome | ✅ Penuh |
| Chrome OS | Chrome | ✅ Penuh |

**Syarat minimum:** browser yang mendukung HTML5 + localStorage (semua browser sejak ~2017).

### Catatan per fitur

| Fitur | Catatan |
|---|---|
| 📷 Scan barcode kamera | Butuh HTTPS atau `localhost` (aturan browser) |
| 🔫 Scanner Bluetooth | Jalan di semua platform — dikenali sebagai keyboard |
| 📳 Getar | ❌ **Tidak jalan di iOS Safari**. Android ✅ |
| 🔊 Bunyi | ✅ Semua platform (setelah sentuhan pertama) |
| 💾 Penyimpanan | localStorage — data terpisah per browser & per perangkat |
| 📊 Ekspor Excel `.xlsx` | ✅ Semua platform |

> 🔫 **Scanner Bluetooth adalah cara utama** — bekerja di semua platform.
> Kamera hanya cadangan.

---

## 🏗️ Arsitektur

**Vanilla JavaScript** — tanpa framework, tanpa `npm install`, tanpa build step, **nol dependensi**.

```
index.html    Tampilan (16 halaman, satu file)
style.css     Gaya (mobile-first)
store.js      Lapisan data — semua akses data lewat sini
app.js        Logika tampilan & interaksi
qr.js         Pembuat QR asli (Reed-Solomon, tanpa pustaka)
suara.js      Efek bunyi (Web Audio API, tanpa file audio)
xlsx.js       Pembuat file Excel .xlsx asli (ZIP + OOXML, tanpa pustaka)
```

**Arsitektur 3 lapis:**

```
app.js  →  GK.*  →  store.js  →  localStorage
```

`app.js` **tidak pernah** menyentuh data langsung. Semua lewat `GK.*` di `store.js`.
Efeknya: untuk naik ke online, **cukup ganti isi `store.js`** — `app.js` tidak disentuh.

---

## 💾 Data

Disimpan **lokal di perangkat** (localStorage, key `gudangku_v1`).

- ✅ **Offline penuh** — internet tidak dibutuhkan
- ⚠️ **Data terpisah per browser & perangkat** — tidak otomatis tersinkron
- ⚠️ **Backup rutin wajib** → ⚙️ Pengaturan → Ekspor Semua Data

---

## 📁 Struktur Repo

```
.
├── index.html                    # Tampilan utama
├── style.css                     # Gaya
├── store.js                      # Lapisan data
├── app.js                        # Logika tampilan
├── qr.js                         # Pembuat QR
├── suara.js                      # Efek bunyi
├── xlsx.js                       # Pembuat Excel .xlsx
├── README.md                     # File ini
├── PANDUAN-PEMAKAIAN.md          # Panduan lengkap pengguna
├── KARTU-CEPAT.md                # Ringkasan 1 halaman
├── PANDUAN-GIT.md                # Panduan Git
└── .gitignore
```

---

## 🔧 Catatan Pengembangan

**Setiap kali mengubah kode, samakan nomor versi di SEMUA file aset:**

```html
<link rel="stylesheet" href="style.css?v=39">
<script src="xlsx.js?v=39"></script>
<script src="suara.js?v=39"></script>
<script src="qr.js?v=39"></script>
<script src="store.js?v=39"></script>
<script src="app.js?v=39"></script>
```

> 🐞 **Pelajaran penting:** kalau hanya `index.html` yang dinaikkan versinya, browser akan
> memakai **kode lama dari cache** untuk file lain — perbaikan tidak terlihat meski file
> sudah benar. Ini pernah menyebabkan "bug" yang sebenarnya sudah diperbaiki.

---

## 📜 Lisensi

Belum ditentukan. Hubungi pemilik repo.

---

## 👤 Pembuat

Dibuat untuk **iNOX** — sistem gudang internal.
