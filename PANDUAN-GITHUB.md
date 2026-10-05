# 🐙 Panduan Push ke GitHub

Panduan langkah demi langkah untuk mengunggah **GudangKu by iNOX** ke GitHub.

---

## ⚠️ BACA DULU — Keputusan Penting

Repo ini berisi **2 file data bisnis asli iNOX**:

| File | Isi | Ukuran |
|---|---|---|
| `stok-kwsn-inox.csv` | 779 SKU + jumlah stok KWSN | 44 KB |
| `impor-produk-kwsn.csv` | Daftar produk KWSN | 39 KB |

**Ini data bisnis nyata.** Sebelum push, pilih salah satu:

### 🔴 Opsi A — Repo PRIVAT (aman, direkomendasikan)
Data tetap ikut. Hanya Anda yang bisa lihat.
Cocok kalau mau simpan semuanya termasuk data.

### 🟡 Opsi B — Repo PUBLIK, keluarkan data bisnis
Kode terbuka untuk umum, tapi data bisnis tidak ikut.
Cocok kalau mau jadi portofolio / open source.

### ✅ Cara keluarkan data bisnis (kalau pilih Opsi B)

```bash
cd /var/minis/workspace/gudangku

# 1. Cabut dari pelacakan git (file tetap ada di komputer)
git rm --cached stok-kwsn-inox.csv impor-produk-kwsn.csv

# 2. Tambahkan ke .gitignore supaya tidak ikut lagi
cat >> .gitignore << 'EOF'

# Data bisnis — jangan di-push ke publik
stok-*.csv
impor-*.csv
EOF

# 3. Commit
git add -A
git commit -m "Keluarkan data bisnis dari repo publik"
```

> ⚠️ **Kalau sudah pernah push sebelumnya**, file lama masih ada di riwayat.
> Untuk benar-benar bersih perlu `git filter-repo`. Tanya dulu kalau butuh.

---

## 📋 Persiapan

### 1. Cek status repo

```bash
cd /var/minis/workspace/gudangku
git status
git log --oneline
```

### 2. Pastikan tidak ada rahasia

```bash
# cari password / token / API key
grep -rn "password\|token\|api_key\|secret\|ariansyadj" \
  --include="*.js" --include="*.html" --include="*.md" . \
  | grep -v "PANDUAN\|CATATAN"
```

Kalau hasilnya kosong (atau hanya soal PIN default `1234`), aman.

---

## 🚀 Langkah Push

### 1. Buat repo kosong di GitHub

1. Buka [github.com/new](https://github.com/new)
2. **Repository name:** `gudangku` (atau nama lain)
3. **Public / Private:** pilih sesuai keputusan di atas
4. ❌ **JANGAN** centang "Add a README file" (sudah ada di lokal)
5. ❌ **JANGAN** pilih .gitignore atau license (sudah ada)
6. Klik **Create repository**

### 2. Sambungkan repo lokal ke GitHub

```bash
cd /var/minis/workspace/gudangku

# ganti USERNAME dan NAMA-REPO sesuai punya Anda
git remote add origin https://github.com/USERNAME/NAMA-REPO.git

# cek
git remote -v
```

### 3. Push

```bash
git branch -M main          # nama branch jadi "main" (standar GitHub)
git push -u origin main
```

### 4. Masukkan kredensial

GitHub **tidak menerima password biasa** untuk push. Pakai **Personal Access Token**:

1. Buka [github.com/settings/tokens](https://github.com/settings/tokens)
2. **Generate new token** → **classic**
3. Beri nama: `gudangku-push`
4. Centang scope: ✅ **repo** (wajib)
5. **Generate token** → **COPY** token-nya (hanya tampil sekali)
6. Saat `git push` minta:
   - **Username:** username GitHub Anda
   - **Password:** tempel **token** (bukan password akun)

> 💡 Terminal iSH bisa minta konfirmasi. Kalau perlu input, buka terminal interaktif:
> [Buka Terminal](minis://open_terminal)

---

## 🔄 Update Berikutnya

Setelah push pertama, cukup:

```bash
git add -A
git commit -m "Deskripsi perubahan"
git push
```

---

## 🏷️ Tag Rilis (opsional)

```bash
git tag -a v1.0 -m "Rilis pertama"
git push origin v1.0
```

GitHub akan menampilkan halaman rilis.

---

## 📄 Siapkan Repo yang Rapi

### Tambah LICENSE (kalau publik)

Kalau mau orang lain boleh pakai:

```bash
# MIT License — bebas dipakai, ubah, distribusi
cat > LICENSE << 'EOF'
MIT License

Copyright (c) 2026 iNOX

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
EOF

git add LICENSE
git commit -m "Tambah lisensi MIT"
git push
```

---

## 🌐 GitHub Pages — Aplikasi Online Gratis!

Repo publik bisa langsung jadi **aplikasi web yang bisa diakses dari mana saja**.

### Langkah:

1. Buka repo di GitHub
2. **Settings** → **Pages** (menu kiri)
3. **Source:** `Deploy from a branch`
4. **Branch:** `main` · Folder: `/ (root)`
5. **Save**
6. Tunggu 1–2 menit
7. Aplikasi live di: `https://USERNAME.github.io/NAMA-REPO/`

### Kelebihan

| | |
|---|---|
| 🌍 | Bisa dibuka dari HP, laptop, tablet mana saja |
| 🔒 | Otomatis HTTPS — **scan kamera jadi bekerja!** |
| 💰 | Gratis |
| ⚡ | Otomatis update setiap kali push |

### ⚠️ Penting soal GitHub Pages

- Hanya jalan untuk repo **PUBLIK** (atau GitHub Pro untuk privat)
- Data tetap **lokal per perangkat** (localStorage) — tidak tersinkron antar perangkat
- Jangan taruh data bisnis sensitif di repo publik

---

## 🔍 Kalau Ada Masalah

| Masalah | Solusi |
|---|---|
| `remote origin already exists` | `git remote set-url origin URL-BARU` |
| `Authentication failed` | Pakai **token**, bukan password |
| `rejected - non-fast-forward` | `git pull --rebase origin main` lalu `git push` |
| `Permission denied` | Cek token punya scope **repo** |
| File besar tertolak | GitHub batas 100 MB/file. Repo ini cuma ~300 KB |
| Data bisnis ikut ter-push | Lihat "Opsi B" di atas |

---

## 📊 Ringkasan Perintah

```bash
# --- Persiapan ---
cd /var/minis/workspace/gudangku
git status
git log --oneline

# --- (Opsional) keluarkan data bisnis ---
git rm --cached stok-kwsn-inox.csv impor-produk-kwsn.csv
echo "stok-*.csv" >> .gitignore
echo "impor-*.csv" >> .gitignore
git add -A && git commit -m "Keluarkan data bisnis"

# --- Push pertama ---
git remote add origin https://github.com/USERNAME/gudangku.git
git branch -M main
git push -u origin main

# --- Update berikutnya ---
git add -A && git commit -m "perubahan" && git push

# --- Tag rilis ---
git tag -a v1.0 -m "Rilis pertama" && git push origin v1.0
```

---

## 🆘 Butuh Bantuan?

Kalau ada langkah yang gagal, salin **pesan error-nya** dan tanyakan.
Yang penting: **jangan panik** — semua bisa diperbaiki selama belum di-push paksa
(`git push --force`).
