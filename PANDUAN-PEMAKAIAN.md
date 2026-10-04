# 📘 Panduan Pemakaian — GudangKu by iNOX

Panduan lengkap untuk pengguna gudang. Ikuti urutannya.

---

## Daftar Isi

1. [Memulai](#1-memulai)
2. [Menyiapkan Gudang (sekali saja)](#2-menyiapkan-gudang)
3. [Pekerjaan Harian](#3-pekerjaan-harian)
4. [Opname (Hitung Fisik)](#4-opname)
5. [Cetak & Pakai Label QR](#5-label-qr)
6. [Hak Akses & Pengguna](#6-hak-akses)
7. [Laporan & Pengecekan](#7-laporan)
7b. [Bandingkan dengan iNOX](#7b-bandingkan-dengan-inox)
7c. [Peta Rak & Pemetaan Barang](#7c-peta-rak--pemetaan-barang)
8. [Perawatan & Backup](#8-perawatan)
9. [Kalau Ada Masalah](#9-kalau-ada-masalah)

---

## 1. Memulai

### Cara Buka Aplikasi

1. Buka **Files** di iPhone
2. Masuk ke folder **Minis → iNOX → gudangku**
3. Ketuk file **`index.html`**
4. Pilih **Buka di Safari**

> ⚠️ **Jangan buka dari dalam aplikasi chat** — tampilannya tidak muncul sempurna. Harus lewat Safari.

### Login Pertama Kali

| Kolom | Isi |
|---|---|
| Nama Pengguna | `admin` |
| PIN | `1234` |

**Segera ganti PIN** setelah masuk:
`Menu ☰ → Pengaturan → Ganti PIN`

### Mengenal Layar

```
┌──────────────────────────────────────┐
│ ☰   GudangKu          KWSN · Mega Mas│  ← lokasi aktif
├──────────────────────────────────────┤
│                                      │
│   Isi halaman yang sedang dibuka     │
│                                      │
└──────────────────────────────────────┘
```

Tekan **☰** (kiri atas) untuk membuka menu.

---

## 2. Menyiapkan Gudang

Kerjakan **sekali saja** di awal. Tidak perlu diulang.

### Urutan yang Benar

```
1. Buat Lokasi  →  2. Buat Zona  →  3. Buat Rak  →  4. Impor Produk
```

> ⚠️ **Jangan dibalik.** Produk harus sudah punya rak sebelum bisa ditempatkan.

---

### Langkah 2.1 — Buat Lokasi

**Menu ☰ → 🗄️ Master Rak → tab "Lokasi"**

| Kolom | Isi | Contoh |
|---|---|---|
| Nama Lokasi | Nama cabang | `Mega Mas` |
| Kode | Singkatan | `KWSN` |

Klik **Tambah Lokasi**.

**Lakukan untuk setiap cabang** yang akan dipakai, misalnya:
- Mega Mas → `KWSN`
- MC Donald Warehouse → `MDC`
- Sinindian Kotamobagu → `SDNKG`
- Waibulan Lelilef → `LLF`

---

### Langkah 2.2 — Buat Zona

**Menu ☰ → 🗄️ Master Rak → tab "Zona"**

Zona = pengelompokan besar di dalam gudang.

| Kolom | Isi | Contoh |
|---|---|---|
| Lokasi | Pilih lokasi | `Mega Mas` |
| Nama Zona | Kelompok barang | `Battery` |
| Kode | Singkatan | `B` |

Klik **Tambah Zona**.

**Contoh zona yang biasa dipakai:**

| Zona | Isi | Kode |
|---|---|---|
| LCD / Touchscreen | Semua layar | `A` |
| Battery | Semua baterai | `B` |
| Sparepart & Flex | Komponen kecil | `C` |
| Aksesoris | Kabel, charger, casing | `D` |
| Barang Servis | Barang tunggu ambil | `E` |
| Barang Rusak | Retur & rusak | `F` |

> 💡 **Bebas dikustom.** Ini cuma saran. Sesuaikan dengan gudang Anda.

---

### Langkah 2.3 — Buat Rak

**Menu ☰ → 🗄️ Master Rak → tab "Rak"**

| Kolom | Isi | Contoh |
|---|---|---|
| Zona | Pilih zona | `Battery` |
| Kode Rak | Nama fisik rak | `B1` |
| Nama Rak | Keterangan | `Rak Battery 1` |
| Jumlah Level | Berapa tingkat | `4` |

Klik **Tambah Rak**.

**Kode rak yang dihasilkan otomatis:**
```
KWSN-B-B1
 ↑    ↑ ↑
 |    | └─ Kode rak
 |    └─── Kode zona
 └──────── Kode lokasi
```

> 💡 Kalau rak punya **kotak/bin** di dalam level, tidak perlu diatur di sini — nanti diisi saat barang masuk.

---

### Langkah 2.4 — Impor Produk Massal

**Ini yang menghemat waktu.** Jangan ketik satu-satu.

**Menu ☰ → 📦 Produk → 📥 Impor Massal**

#### Siapkan datanya:

1. Buka file **`impor-produk-kwsn.csv`** di Excel / Numbers
2. Pilih semua baris **termasuk baris judul**
3. **Copy**

#### Tempel di aplikasi:

1. Ketuk kotak besar **"Tempel Data"**
2. **Paste**
3. Klik **👁 Pratinjau**
4. Periksa: kolom terdeteksi benar? berapa baru?
5. Kalau sudah benar → klik **📥 Impor Sekarang**

#### Hasilnya:

```
✅ Impor selesai
779 produk baru · 0 diperbarui
Total produk sekarang: 779
```

> 💡 **Impor ulang tidak menggandakan.** SKU yang sudah ada otomatis diperbarui.

#### Format yang didukung:

Semua ini dikenali otomatis:

```
SKU;Produk;Varian;Kategori         ← titik-koma (Excel Indonesia)
SKU,Produk,Varian,Kategori         ← koma
SKU	Produk	Varian	Kategori      ← tab (copy dari Excel)
code,name,category,type            ← istilah Inggris
Kode Barang, Nama Item, Tipe       ← istilah Indonesia lain
```

---

## 3. Pekerjaan Harian

### 3.1 Mengisi Barang Masuk

**Menu ☰ → 📥 Barang Masuk**

| Langkah | Yang Dilakukan |
|---|---|
| 1 | **Scan QR rak** (atau pilih manual) |
| 2 | Scan / ketik SKU produk di kolom "Produk" |
| 3 | Pilih **Level** |
| 4 | Isi **Kotak** (kalau ada, kalau tidak biarkan kosong) |
| 5 | Isi **Jumlah** |
| 6 | Isi **No. Referensi** (opsional) |
| 7 | Klik **Simpan Barang Masuk** |

**Hasil:** stok bertambah, tercatat di riwayat.

---

### 3.2 Mengeluarkan Barang

**Menu ☰ → 📤 Barang Keluar**

| Langkah | Yang Dilakukan |
|---|---|
| 1 | **Scan QR rak** asal |
| 2 | Scan / ketik SKU |
| 3 | Pilih **Jenis Keluar** |
| 4 | Isi **Jumlah** |
| 5 | Isi **Alasan** ⚠️ **WAJIB** |
| 6 | Klik **Simpan Barang Keluar** |

**Jenis keluar:**

| Jenis | Kapan dipakai |
|---|---|
| Penjualan | Barang terjual |
| Servis / Teknisi | Diambil teknisi |
| Rusak | Barang rusak |
| Pindah Rak | (pakai menu Pindah Rak, bukan ini) |

> ⚠️ **Alasan wajib diisi.** Ini yang mencegah barang hilang tanpa jejak.
> Contoh: `diambil teknisi Raffa - job sheet INX-2026/0142`

---

### 3.3 Pindah Rak (antar rak)

**Menu ☰ → ↔️ Pindah Rak**

Dipakai kalau barang pindah dari **satu rak ke rak lain** di lokasi yang sama.

| Langkah | Yang Dilakukan |
|---|---|
| 1 | Scan QR **rak asal** |
| 2 | **Centang** barang yang mau dipindah |
| 3 | Isi jumlah (kalau sebagian) |
| 4 | Scan QR **rak tujuan** |
| 5 | Klik **Pindahkan Sekarang** |

**Yang terjadi:** stok berkurang di rak asal, bertambah di rak tujuan — **sekaligus**. Tidak ada selisih.

> 💡 Level & kotak **dipertahankan**. Kalau barang dari Level 2, tetap di Level 2.

---

### 3.4 Pindah Level (dalam rak yang sama)

**Menu ☰ → ↔️ Pindah Rak → panel "🎯 Pindah Antar Level"**

Dipakai kalau rak bertingkat dan barang mau digeser naik/turun level.

| Langkah | Yang Dilakukan |
|---|---|
| 1 | Scan QR rak |
| 2 | Lihat isi per level |
| 3 | Klik **Pilih** pada barang |
| 4 | Tentukan **Level Tujuan** |
| 5 | Isi **Kotak Tujuan** (kalau ada) |
| 6 | Klik **Pindahkan ke Level Tujuan** |

**Tampilan isi rak:**
```
Level 1                    45 pcs
  Battery 13 LF PP         45 pcs  [Pilih]
Level 2             35 pcs · 2 kotak
  📦 Kotak A               15 pcs
    Battery 13 LF PP       15 pcs  [Pilih]
  📦 Kotak B               20 pcs
    Battery 13 Pro BR P    20 pcs  [Pilih]
Level 3             30 pcs · 1 kotak
  📦 Kotak C               30 pcs
    Battery 13 LF PP       30 pcs  [Pilih]
Level 4            — kosong —
```

---

### 3.5 Transfer Antar Cabang

**Menu ☰ → 🔁 Transfer Antar Lokasi**

Beda dengan pindah rak — ini **antar cabang**, jadi butuh **2 langkah**.

#### Langkah A — Kirim

| Yang Dilakukan |
|---|
| 1 | Pilih **Dari Lokasi** (terkunci ke lokasi Anda) |
| 2 | Pilih **Ke Lokasi** |
| 3 | Klik **+ Buat Transfer Baru** |
| 4 | Tambahkan barang satu per satu |
| 5 | Selesai — status jadi **"Dalam Transit"** |

#### Langkah B — Terima (dilakukan cabang penerima)

| Yang Dilakukan |
|---|
| 1 | Buka menu Transfer |
| 2 | Cari transfer yang statusnya **"Dalam Transit"** |
| 3 | Klik **📥 Terima Barang** |
| 4 | **Hitung fisik** — ubah angka kalau tidak sesuai |
| 5 | Klik **✓ Konfirmasi Penerimaan** |

**Hasil:**
- Cocok → status **"Selesai"** ✅
- Beda → status **"Ada Selisih"** ⚠️ + masuk notifikasi

> ⚠️ **Selalu hitung fisik.** Jangan asal klik terima. Ini titik utama penangkap selisih.

---

## 4. Opname

Opname = menghitung fisik barang dan membandingkan dengan catatan sistem.

### Mulai Sesi Opname

**Menu ☰ → 📋 Opname → "+ Mulai Sesi Opname Baru"**

### Cara Menghitung — Mode Scan Bertambah ⭐⭐ (paling cepat)

**Menu ☰ → 📋 Opname → Lanjut Hitung → pilih mode "📷 Scan bertambah"**

**Cara pakai:**
| Langkah | Yang Dilakukan |
|---|---|
| 1 | **Scan QR rak** |
| 2 | **Tembak barcode barang** berulang kali — tiap scan +1 |
| 3 | Selesai — tutup sesi |

**Tidak perlu ketik sama sekali.** Sistem yang menghitung.

```
Tembak barang 1  →  fisik jadi 1
Tembak lagi      →  fisik jadi 2
Tembak lagi      →  fisik jadi 3
...dan seterusnya
```

> 💡 Sangat cepat: **100 kali scan = 14 milidetik**. Cocok untuk barang banyak.

**Salah tembak?** Tekan tombol **↺ (reset)** di baris barang → hitung ulang dari nol.

### Mode Manual (cadangan)

Kalau barcode tidak tersedia:

| Langkah | Yang Dilakukan |
|---|---|
| 1 | Pilih mode **⌨️ Isi manual** |
| 2 | Scan barcode / ketik SKU → baris tersorot |
| 3 | Ketik jumlah fisik |
| 4 | Tekan Enter |

**Kursor otomatis balik ke kolom scan** — siap barang berikutnya.

### Tanda Hasil

| Tanda | Arti |
|---|---|
| 🟠 **Oranye** | Barang sedang dihitung |
| 🟢 **Hijau + ✓ cocok** | Fisik sama dengan sistem |
| 🔴 **Merah + (−5)** | Ada selisih |
| ⚠️ **"tidak terdaftar di rak ini"** | Barang ada di rak lain — mungkin salah taruh |

**Ringkasan berjalan** tampil di bawah daftar:
```
📋 Sudah dihitung: 12 dari 22 barang · ✅ 10 cocok · ⚠️ 2 selisih
```

### Jadwal Opname yang Disarankan

| Frekuensi | Cakupan | Siapa |
|---|---|---|
| **Harian** | 10 SKU terlaris | Staf gudang |
| **Mingguan** | 1 zona | Kepala gudang |
| **Bulanan** | Per kategori (mis. semua battery) | Kepala gudang |
| **Kuartalan** | Seluruh lokasi | Admin |

> 💡 **Kecil tapi sering** jauh lebih akurat daripada setahun sekali besar-besaran.

### Tutup Sesi

Setelah selesai, klik **✓ Tutup Sesi**. Sistem tunjukkan ringkasan selisih.

### Atur Pengingat Otomatis

**Menu ☰ → 🔔 Notifikasi → bagian "Jadwal Opname"**

Isi nama jadwal, frekuensi, cakupan → sistem akan mengingatkan saat jatuh tempo.

---

## 5. Label QR

Tujuan: staf **scan** QR yang nempel di rak, bukan pilih manual. Mengurangi salah input.

### Cetak Label

**Menu ☰ → 🏷️ Cetak Label Rak**

| Langkah | Yang Dilakukan |
|---|---|
| 1 | Pilih **Rak** |
| 2 | Pilih **Ukuran** |
| 3 | Klik **🖨 Cetak Label Ini** |
| 4 | Layar cetak muncul → Print |

**Ukuran tersedia:**

| Ukuran | Cocok untuk |
|---|---|
| Kecil (5 cm) | Rak kecil / sempit |
| Sedang (7 cm) | Umum — paling sering dipakai |
| Besar (10 cm) | Rak besar, mudah dilihat |

### Cetak Semua Sekaligus

Klik **🖨 Cetak Semua** — satu lembar berisi label semua rak.

### Cara Tempel

1. Cetak
2. **Laminating** atau lapisi lakban bening
3. Tempel di rak fisik, posisi mudah dijangkau
4. Pastikan QR tidak tertekuk/tergores

### Scan dengan Scanner Bluetooth

**Persiapan sekali:**
1. Nyalakan scanner
2. Pair lewat **Pengaturan Bluetooth** di iPhone
3. Pastikan mode **keyboard-wedge** (default hampir semua scanner)

**Cara pakai:**
1. Buka menu yang butuh rak (Barang Masuk / Keluar / Pindah)
2. Kolom scan **otomatis siap** — tidak perlu ketuk
3. Arahkan scanner ke QR di rak
4. Tekan pelatuk — **rak terisi sendiri**

> 💡 QR yang bisa dibaca: `KWSN-B-B1`, `B1`, atau `kwsn-b-b1` — semuanya dikenali.

---

## 6. Hak Akses

### Peran Pengguna

| Peran | Bisa apa | Lingkup |
|---|---|---|
| **Admin** | Semua, termasuk hapus | Semua lokasi |
| **Kepala Gudang** | Lihat, tambah, ubah | Lokasinya saja |
| **Staf Gudang** | Lihat, tambah, ubah | Lokasinya saja |

> 💡 Yang **tidak bisa** dilakukan staf: **menghapus** data.
> Staf **bisa** pindah barang — itu pekerjaan harian.

### Tambah Pengguna

**Menu ☰ → 🔐 Hak Akses**

| Kolom | Isi |
|---|---|
| Nama | `Uzan` |
| Nama Pengguna | `uzan` |
| PIN | min. 4 angka |
| Peran | Pilih |
| Lokasi | Centang yang boleh diakses |
| Akses | Otomatis mengikuti peran |

Klik **Tambah Pengguna**.

### Lupa PIN

Admin bisa reset: **🔐 Hak Akses → cari pengguna → 🔑 Reset PIN**

---

## 7. Laporan

**Menu ☰ → 📊 Laporan**

### Yang Bisa Dilihat

| Laporan | Isi |
|---|---|
| **Ringkasan** | Total unit, jumlah SKU, rak terisi |
| **Selisih Opname** | Daftar barang yang tidak cocok |
| **Isi Per Rak** | Barang apa saja di tiap rak |
| **🩺 Cek Konsistensi** | Deteksi data cacat |

### 🩺 Cek Konsistensi — Pakai Rutin!

**Klik "Periksa"** untuk mendeteksi:

- Qty negatif atau rusak
- Posisi menunjuk produk/rak yang sudah dihapus
- Level melebihi kapasitas rak
- Ketidakcocokan angka

**Kalau ada masalah:** klik **"Bersihkan"** untuk menghapus data cacat.

> 💡 **Jalankan cek ini setiap minggu.** Ini deteksi dini sebelum selisih membesar.

### Ekspor

Setiap laporan bisa diekspor ke **Excel/CSV** untuk diolah lebih lanjut.

---

## 7b. Bandingkan dengan iNOX

**Menu ☰ → 🔍 Bandingkan iNOX**

Tujuan: membandingkan **stok resmi di iNOX** dengan **hasil hitung fisik** Anda.

> ⚠️ GudangKu **tidak mengubah** data iNOX. Ini hanya alat pembanding.

### Langkah 1 — Ekspor dari iNOX

1. Buka iNOX → menu **Produk**
2. **Filter lokasi** ke cabang yang mau diopname (mis. KWSN)
3. Klik **Ekspor ke Excel**
4. Buka file-nya, **pilih semua baris termasuk judul**, lalu **Copy**

### Langkah 2 — Impor ke GudangKu

**Satu kali tempel, semua terisi:**

1. GudangKu → menu **🔍 Bandingkan iNOX**
2. Pilih **Lokasi / Cabang** (mis. KWSN)
3. **Tempel** data di kotak besar
4. Klik **👁 Pratinjau** — cek: berapa produk baru, berapa unit
5. Klik **📥 Impor Sekarang**

**Yang otomatis terisi:**
| Yang Diisi | Keterangan |
|---|---|
| **Master produk** | Produk baru langsung ditambahkan |
| **Stok sistem cabang** | Angka resmi iNOX untuk lokasi itu |
| **Siap opname** | Langsung bisa dipakai di menu Opname |

**Yang dikenali otomatis:** kolom `SKU`, `Produk`, `Varian`, `Stok (Pc)`, `Kategori`

> 💡 Impor ulang akan **mengganti** data lama untuk lokasi itu, bukan menumpuk.
> Produk yang sudah ada **tidak digandakan**.

### Cek Status Semua Cabang

Di halaman yang sama ada kartu **📊 Data Tersimpan per Cabang**:

```
KWSN   Mega Mas             779 produk · 2.193 unit   ✓
MDC    MC Donald Warehouse  ⚠️ belum ada data          —
SDNKG  Sinindian Kotagoban  ⚠️ belum ada data          —
LLF    Waibulan Lelilef     ⚠️ belum ada data          —
```

Langsung terlihat cabang mana yang sudah diisi dan mana yang belum.

### Langkah 3 — Hitung Fisik

Lakukan opname seperti biasa (menu 📋 Opname), pakai **scan barcode**.

### Langkah 4 — Bandingkan

1. Kembali ke menu **🔍 Bandingkan iNOX**
2. Klik **Bandingkan**

**Hasilnya:**

```
⚠️ Ada selisih
Cocok: 1 · Selisih: 1
Belum dihitung: 1 dari 3 produk

Battery iPhone 13 — LF PP        -5
INX1033-6  iNOX: 75 · fisik: 70

Battery iPhone 13 Pro — BR P      0
INX1035-3  iNOX: 22 · fisik: 22
```

### Langkah 5 — Ekspor & Tindak Lanjut

Klik **⬇ Ekspor CSV** → dapat file berisi daftar selisih.
Pakai file itu untuk membenahi data di iNOX.

### Perbandingan dengan Lokasi Lain

Bisa impor **beberapa lokasi sekaligus** — datanya terpisah per lokasi.
Impor KWSN, lalu MDC, lalu SDNKG — masing-masing tersimpan sendiri.

---

## 7c. Peta Rak & Pemetaan Barang

**Menu ☰ → 🗺️ Peta Rak**

### Buat Rak Banyak Sekaligus

Struktur standar otomatis untuk satu cabang:

| Zona | Kode | Rak | Level |
|---|---|---|---|
| LCD / Touchscreen | A | A1–A10 | 5 |
| Battery | B | B1–B10 | 4 |
| Sparepart & Flex | C | C1–C20 | 6 |
| Aksesoris | D | D1–D8 | 3 |

Klik **⚡ Buat Struktur Standar** → **48 rak** langsung dibuat.

> 💡 Jalankan sekali per cabang. Rak yang sudah ada akan dilewati.

### Lihat Peta Rak

```
KWSN-A-A1                    17 pcs
  Lcd iPhone 12 — JK          17 pcs
KWSN-A-A2                    kosong
KWSN-B-B1                    75 pcs
  Battery iPhone 13 — LF PP   75 pcs
KWSN-B-B2                    22 pcs
  Battery iPhone 13 Pro       22 pcs
```

**Tombol:**
- **Tampilkan hanya yang kosong** — untuk tahu rak mana yang belum dipakai
- **Cari rak / SKU** — cari cepat

---

### 🎯 Memetakan Barang ke Rak

Ada **2 cara**. Pilih yang paling pas.

#### Cara 1 — Petakan Sambil Opname ⭐ (disarankan)

Paling praktis: sekalian saat menghitung fisik.

```
1. Menu 📋 Opname → Lanjut Hitung
2. Scan barcode barang
3. Kalau barang BELUM punya rak → muncul tanya:
   ┌─────────────────────────────┐
   │ 📍 Taruh Battery iPhone 13  │
   │                             │
   │ Scan QR Rak: [_____]        │
   │ Rak: [KWSN-B-B1 ▼]          │
   │ Jumlah Fisik: [75]          │
   │ [✓ Petakan & Hitung]        │
   └─────────────────────────────┘
4. Scan QR rak → isi jumlah → Petakan
5. Sekali isi, tersimpan permanen
```

> 💡 Sekali dipetakan, barang berikutnya di rak sama lebih cepat.

#### Cara 2 — Impor dengan Kolom RAK

Kalau Anda sudah tahu rak mana untuk tiap barang:

```
SKU;Produk;Varian;Kategori;Stok (Pc);RAK
INX1033-6;Battery iPhone 13;LF PP;SPAREPART;75;B1
INX1035-3;Battery iPhone 13 Pro;BR P;SPAREPART;22;B2
INX0992-2;Lcd iPhone 12;JK;SPAREPART;17;A1
```

Tambahkan kolom **`RAK`** → impor → **otomatis dipetakan**.

**Format kode rak yang dikenali:**
| Yang Ditulis | Dikenali |
|---|---|
| `B1` | ✅ kode rak saja |
| `KWSN-B-B1` | ✅ label lengkap |
| `kwsn-b-b1` | ✅ huruf kecil |
| `ZZZ-99` | ❌ dilaporkan "rak tidak ditemukan" |

Setelah impor, hasilnya dilaporkan:
```
✅ 4 produk · 3 dipetakan · 1 rak tidak ditemukan
```

---

## 8. Perawatan

### Backup — WAJIB RUTIN ⚠️

**Menu ☰ → ⚙️ Pengaturan → ⬇ Ekspor Semua Data (JSON)**

File akan diunduh. Simpan di:
- iCloud Drive
- Google Drive
- Kirim ke diri sendiri lewat WhatsApp/Email

**Jadwal backup yang disarankan:**

| Frekuensi | Kapan |
|---|---|
| **Harian** | Setelah jam kerja tutup |
| **Mingguan** | Simpan salinan di tempat lain |
| **Sebelum opname** | Wajib! |

> ⚠️ **Data disimpan di HP saja.** Kalau cache browser dibersihkan atau HP hilang — data ikut hilang. Backup bukan opsional.

### Restore dari Backup

**Pengaturan → kotak "Impor Data" → tempel isi JSON → ⬆ Impor**

### Reset (Hati-hati!)

**Pengaturan → 🗑 Reset Semua Data** — menghapus SEMUA data. Tidak bisa dibatalkan.

---

## 9. Kalau Ada Masalah

### Aplikasi tidak tampil (layar kosong)

**Penyebab:** dibuka dari dalam chat, bukan Safari.
**Solusi:** buka lewat **Files → Minis/iNOX/gudangku → index.html → Safari**.

### Data tidak berubah setelah update

**Penyebab:** browser masih pakai versi lama (cache).
**Solusi:** tutup tab, buka ulang. Atau tambahkan `?v=15` di akhir alamat.

### Stok tidak berkurang setelah barang keluar

**Cek:** apakah barangnya ada di **Level ≥2**?
**Solusi:** jalankan **Laporan → 🩺 Cek Konsistensi → Bersihkan**.

### QR tidak terbaca scanner

1. Pastikan QR **tidak tertekuk/tergores**
2. Cetak ulang dengan ukuran lebih besar
3. Jauhkan/dekatkan scanner
4. Pastikan lampu cukup terang

### Tidak bisa pindah barang di lokasi lain

**Ini memang aturan.** Staf hanya bisa akses lokasi yang jadi haknya.
**Solusi:** minta Admin menambahkan lokasi di **🔐 Hak Akses**.

### Scanner Bluetooth tidak berfungsi

1. Cek baterai scanner
2. Cek koneksi Bluetooth di Pengaturan iPhone
3. Pastikan mode **keyboard-wedge**
4. Coba ketik manual — kalau berhasil, masalahnya di scanner

---

## 📋 Ringkasan Alur Harian

```
PAGI
  ├─ Buka aplikasi → Login
  ├─ Barang Masuk (kalau ada kiriman)
  └─ Scan QR rak → isi barang

SIANG
  ├─ Barang Keluar (penjualan/servis) → scan rak + alasan
  └─ Pindah rak/level (kalau perlu menata)

SORE
  ├─ Transfer ke cabang lain (kalau ada)
  └─ Hitung fisik barang terjual

AKHIR HARI
  ├─ Laporan → Cek Konsistensi → Periksa
  └─ Pengaturan → Ekspor Semua Data (BACKUP!)
```

---

## 🎯 Tiga Aturan Emas

### 1. Barang keluar WAJIB dicatat
Tidak ada "ambil dulu, catat nanti". Sekali lupa, selisih langsung terjadi.

### 2. Hitung fisik saat terima transfer
Jangan asal klik "Terima". Ini titik utama penangkap selisih.

### 3. Backup setiap hari
Data di HP saja. Kalau hilang, tidak ada yang bisa dikembalikan.

---

*GudangKu by iNOX — v1.0*
*Panduan ini untuk pengguna gudang. Untuk dokumentasi teknis, lihat CATATAN.md*
