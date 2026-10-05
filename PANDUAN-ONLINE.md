# 🌐 GitHub Pages — Apa Itu & Cara Pakai

Penjelasan singkat plus **3 cara** membuat GudangKu bisa diakses dari mana saja.

---

## Apa itu GitHub Pages?

GitHub Pages itu fitur **gratis** dari GitHub yang mengubah repo jadi **website**.

```
Sebelum:  github.com/ariansyadj/gudangku     ← kode, buat developer
Sesudah:  ariansyadj.github.io/gudangku/     ← website, buka di browser
```

**Bedanya:**

| | Repo GitHub | GitHub Pages |
|---|---|---|
| Isi | File mentah | Aplikasi jalan |
| Yang lihat | Perlu login (privat) | Siapa saja (link) |
| Buka di HP | ❌ Ribet | ✅ Tinggal klik link |
| Scan kamera | ❌ | ✅ (HTTPS otomatis) |

---

## ⚠️ Masalah untuk Repo Anda

Repo Anda **PRIVAT**. GitHub Pages pada repo privat butuh:

- **GitHub Pro** (bayar, ~$4/bulan), **atau**
- **GitHub Team/Enterprise**

Sudah saya coba aktifkan lewat API:

```json
HTTP 422
{
  "message": "Your current plan does not support GitHub Pages for this repository."
}
```

Jadi **tidak bisa langsung**. Tapi ada 3 jalan keluar.

---

## ✅ Cara 1 — Jadikan Repo PUBLIK (paling gampang)

### ⚠️ BACA DULU

Repo Anda berisi **data bisnis iNOX**:

```
stok-kwsn-inox.csv      44 KB   779 SKU + jumlah stok KWSN
impor-produk-kwsn.csv   39 KB   daftar produk KWSN
```

**Wajib keluarkan dulu** sebelum jadi publik.

### Langkah

```bash
cd /var/minis/workspace/gudangku

# 1. Keluarkan data bisnis dari repo
git rm --cached stok-kwsn-inox.csv impor-produk-kwsn.csv

# 2. Cegah ikut lagi
cat >> .gitignore << 'EOF'

# Data bisnis — jangan publik
stok-*.csv
impor-*.csv
EOF

# 3. Commit & push
git add -A
git commit -m "Keluarkan data bisnis untuk repo publik"
git push
```

> ⚠️ **PENTING:** file lama **masih ada di riwayat git**. Siapa pun bisa lihat lewat
> halaman commit lama. Untuk benar-benar bersih perlu `git filter-repo` — tanya kalau perlu.

### 4. Ubah repo jadi publik

**Settings** → scroll bawah → **Danger Zone** → **Change visibility** → **Make public**

### 5. Aktifkan Pages

**Settings** → **Pages** → **Source:** `Deploy from a branch`
→ **Branch:** `main` · `/ (root)` → **Save**

Tunggu 1–2 menit. Aplikasi live di:

```
https://ariansyadj.github.io/gudangku/
```

---

## ✅ Cara 2 — Netlify (repo TETAP privat) ⭐ DIREKOMENDASIKAN

**Ini yang terbaik untuk Anda.** Repo tetap privat, aplikasi tetap online, gratis.

### Kelebihan

| | |
|---|---|
| 🔒 | Repo tetap **privat** — data bisnis aman |
| 🌍 | Aplikasi online, bisa diakses dari mana saja |
| 🔐 | Otomatis **HTTPS** → scan kamera jalan |
| 💰 | **Gratis** (500 build/bulan, cukup banget) |
| ⚡ | Otomatis update setiap kali `git push` |

### Langkah

1. **Daftar:** buka [netlify.com](https://app.netlify.com/signup) → pilih **Sign up with GitHub**
2. **Hubungkan repo:** klik **Add new site** → **Import an existing project**
3. Pilih **GitHub** → pilih repo `gudangku`
   - Kalau repo privat tidak muncul → klik **Configure the Netlify app on GitHub** → beri akses
4. **Pengaturan build:**
   ```
   Build command      : (kosongkan)
   Publish directory  : ./
   ```
   *Tidak perlu build — ini HTML/CSS/JS murni.*
5. Klik **Deploy site**
6. Tunggu ~30 detik → situs live!

### Alamat situs

Default-nya seperti:
```
https://sparkly-cat-12345.netlify.app
```

Bisa **ganti nama** agar mudah diingat:
**Site settings** → **Change site name** → misal `gudangku-inox`
→ jadi `https://gudangku-inox.netlify.app`

### Update otomatis

Setiap kali Anda:
```bash
sh push.sh "perubahan"
```
Netlify **otomatis** build ulang. Tidak perlu apa-apa lagi.

---

## ✅ Cara 3 — Vercel (alternatif Netlify)

Sama seperti Netlify, repo tetap privat.

1. Daftar di [vercel.com](https://vercel.com/signup) → **Continue with GitHub**
2. **Add New** → **Project** → import repo `gudangku`
3. Framework: **Other** · Build: kosongkan
4. **Deploy**

Alamat: `https://gudangku.vercel.app`

---

## 📊 Perbandingan Tiga Cara

| | Publik + Pages | Netlify | Vercel |
|---|---|---|---|
| Repo tetap privat | ❌ | ✅ | ✅ |
| Data bisnis aman | ❌ harus keluarkan | ✅ | ✅ |
| HTTPS (scan kamera) | ✅ | ✅ | ✅ |
| Gratis | ✅ | ✅ | ✅ |
| Nama URL bisa diatur | ✅ | ✅ | ✅ |
| Payah setup | Gampang | Sedang | Sedang |

> ⭐ **Rekomendasi: Cara 2 (Netlify)** — karena repo Anda privat dan berisi data bisnis.

---

## 📱 Setelah Online — Cara Akses di HP

### Cara termudah: tambah ke Home Screen

**iPhone (Safari):**
1. Buka alamat situs di Safari
2. Ketuk tombol **Bagikan** (kotak dengan panah ke atas)
3. Pilih **Tambahkan ke Layar Utama**
4. Beri nama "GudangKu" → **Tambah**

**Android (Chrome):**
1. Buka alamat situs di Chrome
2. Ketuk **⋮** (tiga titik kanan atas)
3. Pilih **Tambahkan ke layar utama**
4. Beri nama → **Tambah**

Setelah itu muncul **ikon di layar utama** — seperti aplikasi biasa! 🎉

---

## ⚠️ Hal Penting Soal Data

**Data TIDAK tersinkron antar perangkat.**

```
HP Anda     → punya data sendiri (localStorage)
Laptop Anda → punya data sendiri (localStorage)
```

Kenapa? Karena aplikasi ini **100% offline** — data disimpan di browser masing-masing, bukan di server.

### Yang perlu Anda tahu

| | |
|---|---|
| ✅ | Tiap perangkat punya data lengkap sendiri |
| ⚠️ | Input di HP **tidak** muncul di laptop |
| ✅ | **Backup & pindah** lewat ⚙️ Pengaturan → **Ekspor Semua Data** |
| ✅ | Di perangkat baru: **Impor** file backup itu |

### Kalau mau sinkron antar perangkat

Butuh server (backend). Aplikasi ini **sudah siap** untuk itu:

> Semua akses data lewat `GK.*` di `store.js`.
> Cukup ganti isi `store.js` dengan panggilan ke server — `app.js` tidak disentuh.

Bilang saja kalau mau dibangun — tapi itu proyek terpisah.

---

## 🎯 Ringkasan Cepat

```
Mau repo tetap privat + aplikasi online?
   → Pakai NETLIFY (gratis, 5 menit)

Mau pakai GitHub Pages asli?
   → Repo harus PUBLIK
   → Wajib keluarkan data bisnis dulu

Mau akses di HP seperti aplikasi?
   → Tambahkan ke Layar Utama
```

---

## 🆘 Butuh Bantuan?

Kalau macet di langkah mana pun, bilang **langkah nomor berapa** dan **pesan error-nya**.
Saya bantu selesaikan.
