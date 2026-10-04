# GudangKu by iNOX — Catatan Progres

**Lokasi file:** `Minis/iNOX/gudangku/` (salinan kerja: `/var/minis/workspace/gudangku/`)

---

## Cara Menjalankan

1. Buka folder `Minis/iNOX/gudangku/` di iOS Files
2. Ketuk `index.html` → buka di **Safari**
3. Pertama kali: menu ⚙️ **Pengaturan → Isi Data Contoh (KWSN)**
4. Data tersimpan **lokal di perangkat** (localStorage)

> ⚠️ **Jangan buka dari dalam chat** — bug rendering WebView membuat isi halaman tidak tampil (hanya topbar). Di Safari normal.

---

## Status Rilis

### ✅ Rilis 1 (MVP) — Selesai
- Master lokasi / zona / rak (custom, hierarki 4 tingkat)
- Produk + assign ke rak (multi-rak per SKU)
- Pencarian barang → tampilkan posisi rak
- Barang masuk / keluar (dengan alasan wajib)
- Opname per rak + deteksi selisih
- Laporan + ekspor CSV
- Data lokal, lapisan data terpisah (siap online)

### ✅ Rilis 2 — Selesai (4 Okt 2026)
- **Transfer antar lokasi 2 langkah** — kirim (stok langsung keluar) → terima (hitung fisik) → otomatis tandai "Selesai" atau "Ada Selisih"
- **Notifikasi** — badge, daftar, tandai dibaca
- **Jadwal opname berjenjang** — harian / mingguan / bulanan / kuartalan, cek jatuh tempo otomatis
- **Pengingat otomatis** — transfer transit > 3 hari, opname lewat tempo
- **QR label rak** — digambar sendiri, bisa dicetak

### ✅ Rilis 3 — Selesai (4 Okt 2026)
- **Pindah Rak dalam lokasi yang sama** — operasi atomik 1 langkah (bukan keluar-masuk)
- **Pindah sebagian** — mis. 20 dari 75 pcs
- **Pindah massal** — centang banyak barang sekaligus dari satu rak
- **Riwayat pindah rak** — tercatat dengan rak asal & tujuan + catatan
- **🐞 FIX BUG PENTING** — dulu memilih jenis "Pindah Rak" di menu Barang Keluar membuat stok HANGUS (tidak berkurang di asal, tidak bertambah di tujuan). Kini tersedia menu khusus dengan operasi atomik.

### ✅ Rilis 3.1 — Level dalam Rak (4 Okt 2026)
- **Tampilan isi rak per level** — rak dipecah Level 1, 2, 3, 4…, tiap level tampil isinya + total
- **Pindah barang antar level** dalam rak yang sama (atomik, contoh: `KWSN-B-B1-L1` → `KWSN-B-B1-L3`)
- **Satu barang boleh di beberapa level** (keputusan user) — mis. Battery 13: 40 pcs di L1, 15 di L2, 30 di L3
- **Barang Masuk pilih level** — saat input masuk, ada dropdown Level
- **Riwayat gabungan** — pindah rak (↔️) dan pindah level (🎯) dalam satu daftar

### ✅ Rilis 3.2 — Kotak / Bin dalam Level (4 Okt 2026)
Konfirmasi user: rak **bertingkat**, dan **di dalam level bisa ada kotak/bin**.

**Struktur final (3 tingkat):**
```
Rak → Level → Kotak/Bin (opsional)
```

Kotak **opsional** — kalau level tidak dibagi kotak, biarkan kosong dan semua tetap jalan seperti biasa.

**Yang dibangun:**
- `posisi` kini punya field `slot` (kotak). Kosong = tanpa kotak.
- **Tampilan per level → per kotak**: header level menampilkan jumlah kotak, tiap kotak punya label `📦 Kotak A`
- **Barang Masuk pilih Kotak** — field teks bebas (mis. A, B, 1)
- **Pindah antar kotak** di level yang sama (mis. L2/KA → L2/KB)
- **Label riwayat**: `KWSN-B-B1-L1` (tanpa kotak) vs `KWSN-B-B1-L2/KA` (dengan kotak)

**Teruji:**
- Masuk 20 pcs ke L2-Kotak A, 15 pcs ke L2-Kotak B → tampil terpisah ✅
- Pindah 30 pcs dari L1 (tanpa kotak) ke L3-Kotak C ✅
- Pindah antar kotak L2/KA → L2/KB (5 pcs: 20→15, 15→20) ✅
- Validasi: kotak asal=tujuan ditolak, qty melebihi stok kotak ditolak, kotak kosong ditolak ✅

### ✅ Rilis 3.3 — Label QR Rak + Scan (4 Okt 2026)
**Tujuan:** minim salah input — staf scan QR yang nempel di rak, rak terisi otomatis.

**Pembuat QR asli (`qr.js`)** — ditulis sendiri, tanpa pustaka luar, tetap jalan offline.
- QR versi 2 (25×25), mode byte, EC level L
- Reed-Solomon sendiri, mask 0, format info benar
- **DIVERIFIKASI** dengan `pyzbar` (pembaca QR sungguhan): **4/4 QR dari aplikasi terbaca sempurna**

**Fitur cetak label:**
- Menu **🏷️ Cetak Label Rak**
- Pilih rak → preview QR langsung
- 3 ukuran: Kecil (5 cm) / Sedang (7 cm) / Besar (10 cm)
- **Cetak Semua Rak** — satu lembar isi semua label
- Isi QR = kode rak, mis. `KWSN-B-B1`

**Fitur scan rak (5 tempat):**
- 📤 Barang Keluar — scan rak asal
- 📥 Barang Masuk — scan rak tujuan
- ↔️ Pindah Rak — scan rak asal & tujuan
- 🎯 Pindah Level — scan rak

Cara pakai: kolom scan auto-focus → scanner Bluetooth ketik + Enter → rak langsung terpilih.

**Verifikasi:**
| Uji | Hasil |
|---|---|
| QR aplikasi dibaca pyzbar | **4/4 cocok** ✅ |
| Scan label lengkap `KWSN-B-B1` | ✅ |
| Scan kode singkat `B1` | ✅ |
| Scan huruf kecil `kwsn-b-b1` | ✅ |
| QR tidak dikenal | ditolak ✅ |
| Scan di 4 menu berbeda | rak terpilih otomatis ✅ |

### ✅ Rilis 3.4 — Struktur Hak Akses / CRUD per Lokasi (4 Okt 2026)
**Masalah:** menu Transfer menampilkan semua lokasi — staf KWSN bisa kirim dari MDC/LLF. Belum ada pembatasan apa pun.

**Struktur hak akses:**
```
Setiap pengguna punya:
  peran    : Admin | Kepala Gudang | Staf Gudang
  lokasi[] : id lokasi yang boleh diakses (kosong = semua)
  akses    : { cek, buat, ubah, hapus } → true/false  (CRUD)
```

**Preset izin per peran:**

| Peran | Lihat | Tambah | Ubah | Hapus | Lingkup |
|---|---|---|---|---|---|
| **Admin** | ✅ | ✅ | ✅ | ✅ | **Semua lokasi** |
| **Kepala Gudang** | ✅ | ✅ | ✅ | ❌ | Lokasinya saja |
| **Staf Gudang** | ✅ | ✅ | ✅ | ❌ | Lokasinya saja |

> Staf boleh **ubah** karena pindah barang adalah pekerjaan harian. Yang dilarang: **hapus**.

**Yang dibangun:**
- Halaman **🔐 Hak Akses** — tambah pengguna, pilih peran, centang lokasi, atur izin CRUD
- Ganti pengguna aktif dari dropdown
- **Filter otomatis**: dropdown lokasi & rak hanya menampilkan yang jadi haknya
- **Penolakan tegas** di mesin data: `transferBuat`, `transferTerima`, `pindahRak`, `pindahLevel` semua memeriksa izin
- Migrasi data lama (pengguna yang sudah ada otomatis dapat struktur hak)

**Teruji:**
| Uji | Hasil |
|---|---|
| Admin kirim dari lokasi mana pun | ✅ boleh |
| Staf KWSN kirim dari MDC | ❌ "Tidak berhak mengirim dari lokasi ini" |
| Staf KWSN kirim dari KWSN | ✅ boleh |
| Staf KWSN pindah rak di KWSN | ✅ boleh |
| Staf KWSN akses rak MDC | ❌ tidak tampil di dropdown |
| Daftar lokasi user KWSN | hanya `KWSN` ✅ |
| Daftar rak user KWSN | 4 rak KWSN saja ✅ |

### ✅ Rilis 3.5 — Login & Sesi (4 Okt 2026)
**Koreksi penting dari user:** CRUD akses tanpa login itu sia-sia — pengguna bisa ganti dirinya sendiri di dropdown. **Harus login dulu.**

**Yang dibangun:**
- **Layar login** menutup seluruh aplikasi sebelum masuk
- Login pakai **nama pengguna + PIN** (min. 4 angka)
- **Sesi tersimpan** — tidak perlu login ulang tiap buka
- Tombol **🚪 Keluar (Logout)** di Pengaturan
- **Ganti PIN** sendiri di Pengaturan
- Admin bisa **🔑 Reset PIN** pengguna lain di halaman Hak Akses
- Tombol "Pilih dari daftar pengguna" (mempermudah, PIN tetap wajib)

**Kredensial awal:** `admin` / PIN `1234`

**Alur:**
```
Buka app → LAYAR LOGIN → nama + PIN → masuk sebagai pengguna itu
         → semua menu otomatis dibatasi sesuai hak aksesnya
```

**Teruji:**
| Uji | Hasil |
|---|---|
| Buka app sebelum login | 🔒 terkunci penuh ✅ |
| PIN salah | ❌ "PIN salah", tetap terkunci ✅ |
| Nama pengguna tidak ada | ❌ "Nama pengguna tidak ditemukan" ✅ |
| Login benar | ✅ masuk, layar hilang ✅ |
| Login sebagai staf KWSN | dropdown lokasi & rak hanya KWSN ✅ |
| Staf kirim dari MDC | ❌ ditolak ✅ |
| Logout | semua terkunci kembali ✅ |

**Migrasi data:** pengguna lama otomatis dapat PIN default `1234`.

### ✅ Rilis 3.6 — Perbaikan Besar Stok Lintas Level (4 Okt 2026)
**Hasil audit menemukan 3 bug serius. Semua sudah diperbaiki & teruji.**

**🔴 BUG #1 (KRITIS) — Barang Keluar gagal mengurangi stok**
`mutasiTambah` mengunci pencarian ke `level === 1`. Kalau barang ada di Level ≥2, **stok tidak berkurang sama sekali**.

| Skenario | Sebelum | Sesudah |
|---|---|---|
| Barang di Level 2, keluar 20 | stok tetap 75 ❌ | 75 → 55 ✅ |
| Barang terbagi L1=5, L2=70, keluar 20 | berkurang 5 saja ❌ | berkurang 20 ✅ |

**🔴 BUG #2 — Pindah Rak membuang level**
`pindahRak` selalu menaruh barang di Level 1, padahal asalnya di Level 2. Sekarang **level & kotak dipertahankan**.

**🔴 BUG #3 — Barang Masuk mengabaikan level**
Jalur `mutasiTambah` untuk MASUK tidak menghormati parameter level.

**Perbaikan:**
- Fungsi inti baru: **`kurangStok()`** — menelusuri SEMUA level & kotak, urut level terkecil dulu
- Fungsi inti baru: **`tambahStok()`** — menambah ke level & kotak yang diminta
- Semua operasi stok sekarang **lewat satu jalur** → konsisten
- Tidak lagi menyimpan posisi dengan qty 0

**Fitur baru — 🩺 Cek Konsistensi Data** (di menu Laporan):
- Deteksi qty negatif/rusak, posisi yatim (produk/rak hilang), level melebihi kapasitas rak
- Bandingkan total stok rak vs hitungan mutasi
- Tombol **Bersihkan** untuk hapus data cacat

**Hasil verifikasi akhir:**
```
Skenario penuh: masuk +50 → pindah level → pindah rak → transfer −10 → terima +8 → keluar −12
Stok awal 75 → hasil 111
Hitungan manual: 75 + 50 − 12 − 10 + 8 = 111  ✅ COCOK
Data cacat: 0 · Semua 14 halaman berfungsi
```

### ✅ Rilis 3.7 — Impor Massal Produk (4 Okt 2026)
**Masalah:** produk ribuan, tidak mungkin input satu per satu.

**Yang dibangun — menu Produk → 📥 Impor Massal:**
- **Tempel langsung dari Excel** (copy kolom → paste). Tanpa upload file.
- **Deteksi kolom otomatis** — kenali `SKU/Kode/Code`, `Produk/Nama/Name`, `Varian/Tipe/Type`, `Kategori/Category`
- **Deteksi pemisah otomatis** — tab (Excel), titik-koma, koma
- **Pratinjau sebelum impor** — tampilkan kolom terdeteksi + 8 baris contoh + hitungan
- **Anti-duplikat** — SKU yang sudah ada **diperbarui**, bukan digandakan
- **Baris tidak lengkap dilewati** dengan hitungan jelas

**File siap pakai:** `impor-produk-kwsn.csv` — **779 produk KWSN** siap tempel.

**Hasil uji:**
| Uji | Hasil |
|---|---|
| Impor 779 produk nyata | ✅ 779 baru, 0 dilewati |
| Impor ulang data sama | ✅ 779 diperbarui, **0 digandakan** |
| Kecepatan 2.000 produk | ✅ **209 ms** |
| Format Indonesia (`SKU;Produk;Varian;Kategori`) | ✅ dikenali |
| Format Inggris (`code,name,category,type`) | ✅ dikenali |
| Pemisah tab (dari Excel) | ✅ dikenali |
| Baris duplikat dalam input | ✅ dilewati |

**Cara pakai:**
1. Buka file `impor-produk-kwsn.csv` di Excel / Numbers
2. Pilih semua baris (termasuk header) → Copy
3. GudangKu → menu Produk → Impor Massal → tempel
4. Klik **Pratinjau** → cek → klik **Impor Sekarang**

### ✅ Rilis 3.8 — Scan Barcode saat Opname (4 Okt 2026)
**Permintaan user:** opname jangan cuma isi kolom manual — harus bisa scan barcode.

**Yang dibangun — dua kolom scan di panel opname:**
1. **Scan QR rak** — biar tidak salah pilih rak
2. **Scan barcode barang** — baris otomatis tersorot

**Alur mengalir tanpa sentuh layar:**
```
Scan rak → Scan barang → ketik jumlah → Enter
                              ↓
                  kursor OTOMATIS balik ke kolom scan
                              ↓
                  siap scan barang berikutnya
```

**Fitur tambahan:**
- **Tanda warna baris**: 🟠 sedang dihitung · 🟢 cocok · 🔴 selisih
- **Ringkasan berjalan**: "Sudah dihitung 12 dari 22 · ✅ 10 cocok · ⚠️ 2 selisih"
- **Hitung ulang aman** — scan ulang barang yang sama akan **mengganti** angkanya, bukan menambah catatan baru
- **Barcode tidak dikenal** → pesan jelas, kolom dikosongkan
- **Barang tidak di rak ini** → diberi tahu ada di rak mana

**Teruji:**
| Uji | Hasil |
|---|---|
| Scan barcode → baris tersorot | ✅ |
| Kursor pindah ke kolom jumlah otomatis | ✅ |
| Enter → tersimpan + kursor balik ke scan | ✅ |
| Ringkasan berjalan | ✅ "1 dari 1 · ✅ 1 cocok" |
| Selisih terdeteksi (fisik 70 vs sistem 75) | ✅ tampil (−5) |
| Hitung ulang | ✅ diganti, tidak digandakan |
| Barcode tidak dikenal | ✅ ditolak dengan pesan |
| Scan rak saat opname | ✅ rak berganti |

### ✅ Rilis 3.9 — Opname Mode Scan Bertambah (4 Okt 2026)
**Koreksi user:** yang dimaksud bukan sekadar cari SKU — tapi tiap **scan = +1 otomatis** ke kolom fisik. Seperti kasir.

**Dua mode di panel opname:**
| Mode | Perilaku |
|---|---|
| **📷 Scan bertambah** ⭐ | Tiap scan barcode → fisik +1. Tidak perlu ketik |
| **⌨️ Isi manual** | Scan → baris tersorot → ketik jumlah |

**Fungsi baru di store.js:**
- `opnameItemSet()` — set hitungan dalam SATU operasi + satu simpan
- `opnameItemTambahSatu()` — +1 dalam satu operasi (khusus mode scan)
- `opnameItemHapus()` — kini bisa terima array id (hapus massal, 1 simpan)

**Fungsi baru di app.js:**
- `modeOpname()` — baca mode terpilih
- `tambahBarisKeDaftar()` — tambah baris tanpa render ulang seluruh daftar
- `perbaruiBarisHitung()` — perbarui 1 baris saja
- `resetBarisOpname()` — hitung ulang dari nol (tombol ↺)
- `gantiModeOpname()` — ganti mode + ubah petunjuk

**🔴 OPTIMASI PENTING:** dulu tiap scan menyimpan seluruh database 2× (hapus + tambah) → **13.199 ms untuk 20 scan**. Setelah disatukan jadi 1 operasi → **19 ms**. **700× lebih cepat.**

**Barang tak terduga:** barang yang di-scan tapi tidak terdaftar di rak itu → tetap tercatat, ditandai ⚠️ "tidak terdaftar di rak ini" (bisa jadi barang salah taruh).

**Teruji:**
| Uji | Hasil |
|---|---|
| 100 scan satu produk | ✅ tepat 100, dalam **14 ms** |
| 75 scan = stok sistem 75 | ✅ cocok, baris hijau |
| 20 scan | ✅ tepat 20, 1 catatan saja |
| Tombol reset ↺ | ✅ hitung ulang dari nol |
| Barang tak terduga | ✅ tercatat + ditandai ⚠️ |
| Mode manual tetap jalan | ✅ |
| Data setelah semua uji | ✅ 0 cacat |

### ✅ Rilis 3.10 — Perbaikan: Rak Asal Tidak Bisa Diganti (4 Okt 2026)
**Laporan user:** di menu Pindah Rak, kolom "Rak Asal" tidak bisa diganti.

**🔴 PENYEBAB (ditemukan & terbukti):**
```javascript
$('#pdRakAsal').addEventListener('change', renderPindah);
```
Handler `change` memanggil `renderPindah()` — fungsi ini **membangun ulang seluruh dropdown** (`isiPilihanRak`). Akibatnya pilihan pengguna **langsung hilang** dan kembali ke rak pertama.

**Reproduksi:** pilih `KWSN-B-B2` → hasilnya balik ke `KWSN-A-A1` ❌

**Perbaikan:**
- Pisahkan **inisialisasi** (`renderPindah`) dari **pembaruan** (`gantiRakAsal`)
- `gantiRakAsal()` hanya: kosongkan keranjang, pastikan rak berbeda, perbarui **isi rak** — tanpa menyentuh dropdown
- Tambah `pastikanRakBerbeda()` — cegah rak asal = rak tujuan
- Pesan lebih jelas saat rak kosong: "Rak KWSN-D-D1 kosong. Pilih rak lain."

**Teruji:**
| Uji | Hasil |
|---|---|
| Ganti ke B2 | ✅ tetap B2 |
| Ganti ke A1 | ✅ tetap A1 |
| Ganti ke rak kosong | ✅ tetap + pesan jelas |
| Ganti 5× berturut-turut | ✅ semua berhasil |
| Alur lengkap (centang → pindah) | ✅ B1 60 → B2 70, total tetap 75 |
| Scan QR rak asal | ✅ berfungsi |
| Scan QR rak tujuan | ✅ berfungsi |

> **Pelajaran:** saat ada dropdown, jangan panggil fungsi render penuh dari handler `change` — itu akan membangun ulang elemennya dan menghapus pilihan pengguna. Pisahkan inisialisasi dari pembaruan.

### ✅ Rilis 3.11 — Bandingkan dengan iNOX (4 Okt 2026)
**Kebutuhan user:** opname di GudangKu harus bisa dibandingkan dengan data resmi iNOX (mis. cabang KWSN). Di iNOX **bisa filter lokasi** saat ekspor.

**Cara kerja (semi-otomatis — GudangKu TIDAK mengubah iNOX):**
```
1. iNOX: Produk → filter lokasi KWSN → Ekspor Excel → Copy
2. GudangKu → 🔍 Bandingkan iNOX → pilih lokasi → tempel → Impor
3. Opname seperti biasa (scan barcode)
4. Klik "Bandingkan" → lihat selisih sistem vs fisik
5. Ekspor CSV → pakai untuk benahi data di iNOX
```

**Struktur data baru:**
- `stok_sistem[]` — {id, lokasi_id, batch, sku, nama, varian, kategori, stok, diimpor}
- `stok_sistem_meta[]` — riwayat impor {batch, lokasi_id, jumlah, totalUnit, waktu, oleh}
- **Terpisah total** dari `posisi` (posisi rak fisik) — tidak saling mengganggu

**Fungsi baru di store.js:**
- `tebakKolomStok()` — deteksi kolom ekspor iNOX (`Stok (Pc)`, `SKU`, `Produk`, `Varian`)
- `stokSistemPratinjau()` / `stokSistemImpor(teks, lokasi_id)` — impor per lokasi
- `bandingkan(lokasi_id)` — cocokkan SKU sistem vs hasil opname, hitung selisih
- Impor ulang **mengganti** data lokasi itu (tidak menumpuk)

**Teruji:**
| Uji | Hasil |
|---|---|
| Format asli iNOX (13 kolom, tab) | ✅ kolom `Stok (Pc)` terdeteksi otomatis |
| Impor 100 baris | ✅ 950 unit dalam **1 ms** |
| Impor 779 baris | ✅ 11.310 unit dalam **2 ms** |
| Impor ulang | ✅ mengganti, tidak menumpuk |
| 4 lokasi berbeda | ✅ tersimpan terpisah per lokasi |
| Perbandingan (iNOX 75 vs fisik 70) | ✅ selisih −5 terdeteksi |
| Cocok (22 vs 22) | ✅ selisih 0 |
| Belum dihitung | ✅ dihitung terpisah |

> **Catatan:** ini sinkronisasi **semi-otomatis**, bukan real-time. GudangKu tidak pernah menulis ke iNOX — aman dari risiko merusak data.

### ✅ Rilis 3.12 — Impor Terpadu (4 Okt 2026)
**Koreksi user:** data stok iNOX jangan hanya masuk ke menu Bandingkan — harus mengisi semua yang perlu sekaligus.

**Sekarang satu kali tempel mengisi:**
1. **Master produk** — produk baru otomatis ditambahkan
2. **Stok sistem cabang** — angka resmi iNOX untuk lokasi itu
3. **Siap dipakai** di Opname & Bandingkan

**Fungsi baru di store.js:**
- `imporTerpadu(teks, lokasi_id)` — produk + stok sistem sekaligus
- `imporTerpaduPratinjau(teks)` — pratinjau: berapa produk baru, berapa sudah ada

**Perilaku pintar:**
- Produk yang sudah ada → **tidak digandakan**, hanya stoknya diperbarui
- Varian `DUMMY` → otomatis dikosongkan (bukan varian nyata)
- Impor cabang ke-2 → **0 produk baru**, hanya stok cabang itu

**Tampilan baru:** kartu **📊 Data Tersimpan per Cabang** — lihat status semua cabang sekaligus:
```
KWSN  Mega Mas            2 produk · 97 unit   ✓
MDC   MC Donald           ⚠️ belum ada data     —
SDNKG Sinindian Kotagoban ⚠️ belum ada data     —
```

**Akses dari 2 tempat:**
- Menu **🔍 Bandingkan iNOX** (utama)
- Menu **📦 Produk → Impor Massal** (ada tautan ke sini)

**Teruji:**
| Uji | Hasil |
|---|---|
| Impor 779 baris (produk + stok) | ✅ **3 ms** |
| Produk dibuat | ✅ 779 |
| Impor cabang ke-2 | ✅ **1 ms**, **0 produk baru** (tidak digandakan) |
| Varian DUMMY | ✅ dikosongkan otomatis |
| Stok per cabang | ✅ terpisah (KWSN 779, MDC 779) |
| Ringkasan per cabang | ✅ tampil status |

### ✅ Rilis 3.13 — Stok iNOX Terlihat di Menu Produk (4 Okt 2026)
**Laporan user:** "kenapa di produk belum terupdate stok KWSN?"

**Penyebabnya (bukan bug, tapi rancangan kurang tepat):**
Menu Produk hanya menampilkan `stokProduk()` = jumlah **posisi rak**. Stok iNOX disimpan di tabel terpisah (`stok_sistem`), jadi tidak muncul. Akibatnya setelah impor 779 produk, menu Produk tampil **0 semua** — terlihat seperti gagal.

**Ada 2 masalah sekaligus:**

**1. Tampilan kurang informasi**
Menu Produk tidak menunjukkan angka iNOX sama sekali.

**2. 🐞 BUG: `getLokasiAktif()` mengembalikan kosong**
Setelah login sebagai Admin (yang punya `lokasi: []`), lokasi aktif jadi kosong. Akibatnya pencarian `stokSistemBySku()` gagal.

**Perbaikan:**
- Menu Produk kini menampilkan **dua angka berdampingan**:
  ```
  Battery iPhone 13 — LF PP
    iNOX 75   70 pcs
    INX1033-6  −5 vs iNOX
    iNOX: 75 pcs · di rak: 70 pcs
  ```
- **Selisih otomatis**: `−5 vs iNOX` (merah) atau `✓ sama dengan iNOX` (hijau)
- **Ringkasan** di atas daftar: "📊 779 produk punya data stok iNOX untuk lokasi ini"
- **Beranda** kini tampil 4 kartu: Unit di Rak · Total SKU · **Unit iNOX** · Rak Terisi
- `getLokasiAktif()` diperbaiki — selalu mengembalikan lokasi valid (fallback ke lokasi pertama)
- Login & ganti pengguna juga memperbaiki lokasi aktif otomatis

**Teruji:**
| Uji | Hasil |
|---|---|
| Impor → menu Produk tampil iNOX | ✅ "iNOX 75" |
| Fisik beda dari iNOX (70 vs 75) | ✅ tampil "−5 vs iNOX" |
| Fisik sama dengan iNOX | ✅ tampil "✓ sama dengan iNOX" |
| Produk tanpa data iNOX | ✅ tampil normal (tanpa badge iNOX) |
| Beranda | ✅ "114 Unit iNOX" |
| Lokasi aktif setelah login | ✅ valid (tidak kosong lagi) |

### ✅ Rilis 3.14 — Peta Rak & Pemetaan Barang (4 Okt 2026)
**Klarifikasi user:** di iNOX **tidak ada rak** — rak hanya ada di GudangKu. Jadi saat ambil stok per cabang, user juga mau **memetakan barang ke rak fisik**.

**Dua cara pemetaan dibangun:**

**Cara 1 — Petakan sambil opname** ⭐
Saat scan barang yang **belum punya rak**, muncul modal otomatis:
- Scan QR rak / pilih dari dropdown
- Isi jumlah fisik
- Klik "Petakan & Hitung" → tersimpan permanen
- Sekalian tercatat sebagai hasil opname

**Cara 2 — Impor dengan kolom RAK**
Tambahkan kolom `RAK` di data tempelan:
```
SKU;Produk;Varian;Kategori;Stok (Pc);RAK
INX1033-6;Battery iPhone 13;LF PP;SPAREPART;75;B1
```
Impor → otomatis dipetakan. Format dikenali: `B1`, `KWSN-B-B1`, `kwsn-b-b1`.

**Fungsi baru di store.js:**
- `rakTambahMassal(zona_id, awalan, dari, sampai, level)` — bikin banyak rak sekaligus
- `rakStandarBuat(lokasi_id)` — struktur standar: LCD(A) · Battery(B) · Sparepart(C) · Aksesoris(D)
- `rakListLokasi()`, `rakDariKode()` — pencarian rak
- `petaRak(lokasi_id)` — sebaran barang per rak
- `petakanCepat()`, `sudahDipetakan()`

**Halaman baru: 🗺️ Peta Rak**
- Statistik: total rak, terisi, unit ditempatkan
- Lihat isi tiap rak
- Filter "hanya kosong"
- Pencarian rak / SKU
- Tombol buat struktur standar

**Teruji:**
| Uji | Hasil |
|---|---|
| Buat struktur standar | ✅ 48 rak dalam **0 ms** |
| Dua cabang terpisah | ✅ KWSN 48 rak, MDC 48 rak |
| Impor dengan kolom RAK | ✅ 3 dari 4 dipetakan, 1 rak tidak ditemukan dilaporkan |
| Pencarian rak (`B1`, label lengkap, huruf kecil) | ✅ semua dikenali |
| Petakan sambil opname | ✅ modal muncul otomatis |
| Simpan petakan | ✅ barang masuk rak + tercatat di opname |
| Data setelah petakan | ✅ 0 cacat |

### ✅ Rilis 3.15 — Perbaikan: Rak Tujuan Tidak Bisa Diganti (4 Okt 2026)
**Laporan user:** di menu Pindah Rak, dropdown "Rak Tujuan" tidak bisa diganti.

**🔴 PENYEBAB:**
```javascript
$('#pdRakTujuan').addEventListener('change', pastikanRakBerbeda);
```
Fungsi `pastikanRakBerbeda()` **diam-diam membalikkan** pilihan user kalau rak tujuan sama dengan rak asal — **tanpa penjelasan apa pun**. Akibatnya terlihat seperti dropdown rusak.

**Reproduksi:**
| Pilih | Hasil |
|---|---|
| Rak tujuan = rak lain | ✅ berhasil |
| Rak tujuan = rak asal | ❌ **dibalikkan diam-diam** ke rak pertama |

**Perbaikan:**
- Rak asal kini **ditandai jelas** di dropdown tujuan: `KWSN-B-B1 — tidak bisa` (dinonaktifkan)
- Kalau user memaksa memilih rak yang sama → **pesan jelas**: "Rak tujuan tidak boleh sama dengan rak asal"
- Saat rak asal diganti, rak tujuan otomatis disesuaikan **dengan pemberitahuan** (bukan diam-diam)

**Teruji:**
| Uji | Hasil |
|---|---|
| Rak asal ditandai di dropdown tujuan | ✅ "— tidak bisa", dinonaktifkan |
| Ganti ke 5 rak berbeda | ✅ **semua berhasil** |
| Alur lengkap (centang → pindah) | ✅ B1 75 → B5 75, total tetap 75 |
| Ganti rak asal berkali-kali | ✅ rak tujuan ikut menyesuaikan |

### 🔜 Rilis 4 (rencana)
- Multi-user + hak akses
- Rekonsiliasi impor dari POS
- Mode offline / PWA
- Scanner kamera (cadangan)
- Analisis barang lambat

---

## Hasil Uji (terverifikasi)

### Alur Transfer
| Tahap | Hasil |
|---|---|
| Stok awal | 75 |
| Kirim 20 | 75 → 55, status **Dalam Transit** |
| Terima 18 | 55 + 18 = **73** |
| Status akhir | **Ada Selisih** (−2 tercatat) |
| Notifikasi | 2 otomatis (kirim + selisih) |

### Jadwal Opname
| Uji | Hasil |
|---|---|
| Frekuensi harian | 1 hari ✅ |
| Mingguan / bulanan / kuartalan | 7 / 30 / 90 hari ✅ |
| Deteksi jatuh tempo | ✅ muncul di pengingat |
| Penjadwalan ulang setelah selesai | ✅ |

### Fungsi Dasar
| Uji | Hasil |
|---|---|
| Label rak otomatis | `KWSN-B-B1`, `KWSN-A-A1` ✅ |
| Cari barang | "Battery 13 LF PP" → 75 pcs di KWSN-B-B1 ✅ |
| Barang keluar | 75 − 5 = 70 ✅ |
| Barang masuk | 70 + 3 = 73 ✅ |

### Pindah Rak (Rilis 3)
| Uji | Hasil |
|---|---|
| Pindah 20 pcs B1 → B2 | B1: 75→55, B2: 0→20, **total tetap 75** ✅ |
| Tolak rak asal = tujuan | "Rak asal dan tujuan sama" ✅ |
| Tolak qty melebihi stok | "Stok di rak asal hanya 55 pcs" ✅ |
| Tolak qty 0 / negatif | "Jumlah tidak valid" ✅ |
| Pindah massal 2 barang | 2 sukses, 0 gagal ✅ |
| Riwayat tercatat | rak asal → tujuan ✅ |

### Level dalam Rak (Rilis 3.1)
| Uji | Hasil |
|---|---|
| Isi rak per level | 4 level tampil, masing-masing + total ✅ |
| Pindah 30 pcs L1 → L3 | L1: 75→45, L3: 0→30, **total tetap 75** ✅ |
| Pindah 5 pcs L1 → L2 | L1: 45→40, L2: 10→15, **total tetap 85** ✅ |
| Tolak level sama | "Level asal dan tujuan sama" ✅ |
| Tolak qty melebihi stok level | "Stok di level asal hanya 45 pcs" ✅ |
| Tolak level kosong | "Stok di level asal hanya 0 pcs" ✅ |
| Barang masuk pilih level | masuk ke Level 2, tampil 10 pcs ✅ |
| Level asal nonaktif di dropdown tujuan | ✅ |

---

## Struktur File

| File | Fungsi |
|---|---|
| `index.html` | Tampilan & struktur halaman |
| `style.css` | Gaya visual (mobile-first) |
| `store.js` | **Lapisan data** — semua akses data lewat sini |
| `app.js` | Logika & interaksi |

> **Kunci fleksibilitas:** untuk pindah ke online nanti, cukup ganti isi `store.js` dengan pemanggilan API. Sisa aplikasi tidak perlu diubah.

---

## Model Data (localStorage key: `gudangku_v1`)

```
lokasi, zona, rak, produk, posisi,
mutasi, opname, opname_item,
transfer, transfer_item, jadwal_opname, notif, log
```

---

## Catatan Teknis

- **Scanner Bluetooth:** kolom scan auto-focus; scanner mengetik + tekan Enter sendiri
- **Versi aset:** `?v=2` pada script/style untuk mencegah cache lama
- **Backup:** ⚙️ Pengaturan → Ekspor Semua Data (JSON)
- **Reset:** ⚙️ Pengaturan → Reset Semua Data
