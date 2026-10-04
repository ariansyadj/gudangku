# 📚 Panduan Git — GudangKu

Repositori Git lokal untuk melacak perubahan proyek GudangKu.

**Lokasi repo:** `/var/minis/workspace/gudangku/`

---

## Apa Itu Git?

Git menyimpan **riwayat perubahan** setiap file. Jadi:

- Kalau ada yang rusak → bisa **kembali** ke versi sebelumnya
- Bisa lihat **apa yang berubah** kapan dan oleh siapa
- Bisa coba ide baru tanpa takut merusak yang jalan

Bayangkan: **mesin waktu untuk kode Anda**.

---

## 1. Lihat Status

Perintah paling sering dipakai.

```bash
cd /var/minis/workspace/gudangku
git status
```

**Artinya:**
- `modified` = file berubah, belum disimpan ke Git
- `untracked` = file baru, belum pernah dicatat
- `nothing to commit` = semua sudah tersimpan

---

## 2. Lihat Riwayat

```bash
git log --oneline
```

Contoh hasil:
```
c7382dc GudangKu v1.0 — aplikasi gudang by iNOX
```

**Versi ringkas dengan tanggal:**
```bash
git log --oneline --decorate --graph
```

**Lihat 5 commit terakhir:**
```bash
git log -5
```

---

## 3. Simpan Perubahan (Commit)

Alur standar — **3 langkah**:

```bash
# 1. Lihat apa yang berubah dulu
git status
git diff

# 2. Tambahkan file yang mau disimpan
git add -A              # semua file
git add app.js          # file tertentu saja

# 3. Simpan dengan pesan
git commit -m "Tambah fitur scan barcode"
```

**Pesan commit yang baik:**
```
✅ "Perbaiki bug rak tujuan tidak bisa diganti"
✅ "Tambah fitur cetak label QR"
✅ "Optimasi kecepatan opname 700x"

❌ "update"
❌ "fix"
❌ "asdf"
```

---

## 4. Lihat Perubahan

```bash
# apa yang berubah (belum di-add)
git diff

# apa yang sudah di-add
git diff --cached

# riwayat perubahan satu file
git log -p app.js

# siapa mengubah baris ini
git blame app.js
```

---

## 5. Kembali ke Versi Sebelumnya

### Batalkan perubahan yang belum di-commit
```bash
git checkout app.js          # satu file
git checkout .               # semua file
```

⚠️ **Perubahan hilang permanen.** Tidak bisa dikembalikan.

### Batalkan commit terakhir (file tetap seperti sekarang)
```bash
git reset --soft HEAD~1
```

### Buang commit terakhir (perubahan hilang)
```bash
git reset --hard HEAD~1
```

⚠️ **Berbahaya.** Pastikan dulu.

### Kembalikan file ke versi commit tertentu
```bash
git checkout c7382dc app.js
```

---

## 6. Tandai Versi (Tag)

Untuk menandai rilis penting.

```bash
git tag -a v1.0 -m "Rilis pertama — semua fitur dasar"
git tag -a v1.1 -m "Tambah mode scan bertambah"

git tag                  # lihat semua tag
git show v1.0            # detail tag
```

---

## 7. Melihat File di Versi Lama

```bash
# lihat isi file di commit tertentu
git show c7382dc:app.js

# lihat versi 2 commit lalu
git show HEAD~2:store.js
```

---

## 8. Cabang (Branch)

Untuk mencoba ide tanpa mengganggu yang jalan.

```bash
# buat cabang baru
git branch coba-fitur-baru

# pindah ke cabang itu
git checkout coba-fitur-baru
# atau langsung:
git checkout -b coba-fitur-baru

# kembali ke master
git checkout master

# lihat semua cabang
git branch -a

# gabungkan cabang ke master
git checkout master
git merge coba-fitur-baru

# hapus cabang
git branch -d coba-fitur-baru
```

---

## 9. Backup Repositori

**Cara 1 — Salin seluruh folder** (termasuk `.git`)
```
Copy folder gudangku/ ke tempat lain
```

**Cara 2 — Buat arsip**
```bash
cd /var/minis/workspace
tar -czf gudangku-backup-$(date +%Y%m%d).tar.gz gudangku/
```

**Cara 3 — Clone ke tempat lain**
```bash
git clone /var/minis/workspace/gudangku /tmp/gudangku-copy
```

---

## 10. Perintah yang Sering Dipakai

| Perintah | Fungsi |
|---|---|
| `git status` | Lihat apa yang berubah |
| `git log --oneline` | Lihat riwayat |
| `git add -A` | Tambah semua perubahan |
| `git commit -m "..."` | Simpan |
| `git diff` | Lihat detail perubahan |
| `git checkout .` | Batalkan perubahan |
| `git tag -a v1.1 -m "..."` | Tandai versi |

---

## Alur Kerja yang Disarankan

Setiap kali selesai mengerjakan sesuatu:

```bash
cd /var/minis/workspace/gudangku

# 1. Lihat apa yang berubah
git status

# 2. Simpan
git add -A
git commit -m "Jelaskan apa yang dikerjakan"

# 3. Sesekali tandai versi
git tag -a v1.2 -m "Versi 1.2"
```

**Saran:** commit setiap kali satu fitur selesai. Jangan menumpuk berhari-hari.

---

## Kalau Ada Masalah

### "Saya rusak sesuatu, mau kembali!"
```bash
git status                    # lihat dulu
git checkout .                # batalkan semua perubahan belum di-commit
```

Kalau sudah di-commit:
```bash
git log --oneline             # cari commit yang masih bagus
git reset --hard <kode-commit>
```

### "Saya tidak sengaja hapus file"
```bash
git checkout HEAD -- namafile.js
```

### "Mau lihat versi lama tanpa mengubah apa pun"
```bash
git show HEAD~1:app.js
```

---

## Catatan Teknis

- **Lokasi:** `/var/minis/workspace/gudangku/`
- **Cabang utama:** `master`
- **User:** GudangKu Dev
- **File 14:** 9 kode + 5 dokumentasi/data

### Yang Tidak Disimpan Git

File di `.gitignore`:
- Backup (`backup-*.json`)
- File sistem (`.DS_Store`)
- File sementara (`*.tmp`)

---

*Panduan Git — GudangKu by iNOX*
