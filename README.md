# GudangKu by iNOX

Aplikasi gudang mandiri untuk mengelola **posisi rak barang** dan **opname fisik**.
Bukan pengganti POS — hanya alat bantu tata kelola gudang.

## Cara Menjalankan

1. Buka iOS Files → `Minis/iNOX/gudangku/`
2. Ketuk `index.html` → **Buka di Safari**
3. Login: `admin` / PIN `1234`

> ⚠️ Jangan buka dari dalam aplikasi chat — tampilan tidak akan muncul sempurna.

## Fitur

| Menu | Fungsi |
|---|---|
| 🏠 Beranda | Ringkasan stok rak & iNOX |
| 🔍 Cari / Scan | Cari barang, lihat posisi rak |
| 📥 Barang Masuk | Input barang masuk (level + kotak) |
| 📤 Barang Keluar | Input barang keluar (alasan wajib) |
| ↔️ Pindah Rak | Pindah barang antar rak / level |
| 🔁 Transfer | Transfer antar cabang (2 langkah) |
| 📋 Opname | Hitung fisik — mode scan bertambah |
| 🗺️ Peta Rak | Lihat sebaran barang, buat rak massal |
| 🏷️ Cetak Label | QR label rak untuk ditempel |
| 📦 Produk | Master produk + impor massal |
| 🔍 Bandingkan iNOX | Impor stok iNOX + bandingkan |
| 📊 Laporan | Selisih, cek konsistensi |
| 🔐 Hak Akses | Pengguna & izin per lokasi |
| ⚙️ Pengaturan | Backup, ganti PIN |

## Struktur File

```
index.html    Tampilan (14 halaman, satu file)
style.css     Gaya (mobile-first)
store.js      Lapisan data — semua akses data lewat sini
app.js        Logika tampilan & interaksi
qr.js         Pembuat QR asli (tanpa pustaka luar)
```

**Arsitektur 3 lapis:** `app.js` tidak pernah menyentuh data langsung. Semua lewat `GK.*` di `store.js`. Ini yang membuat aplikasi bisa dipindah ke online tanpa bongkar ulang.

## Teknologi

**Vanilla JavaScript** — tanpa framework, tanpa `npm install`, tanpa build step.

Alasan: harus jalan offline, di HP, tanpa server, tapi bisa naik online tanpa bongkar ulang.

## Data

Disimpan **lokal di perangkat** (localStorage, key `gudangku_v1`).

⚠️ **Backup rutin wajib** — ⚙️ Pengaturan → Ekspor Semua Data.

## Dokumentasi

- `PANDUAN-PEMAKAIAN.md` — panduan lengkap pengguna
- `KARTU-CEPAT.md` — ringkasan 1 halaman untuk ditempel
- `CATATAN.md` — catatan teknis & riwayat rilis (di folder induk)

## Status

Versi 1.0 · Rilis 3.15 · 4 Oktober 2026

Fitur utama sudah berjalan & teruji: rak bertingkat, kotak/bin, scan barcode saat opname,
transfer 2 langkah, hak akses per lokasi, label QR, impor massal, bandingkan iNOX.
