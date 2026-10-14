# ☁️ GudangKu Online (Supabase, Gratis)

Satu database di internet. Semua HP lihat data sama. Scan tetap jalan saat sinyal hilang.

## 1. Buat database (sekali saja, ~10 menit)

1. Daftar di **supabase.com** → **New project**. Password bebas. Tunggu ~2 menit.
2. Buka **SQL Editor** → **New query**.
3. Buka file `supabase/schema.sql` di repo ini. Copy semua. Paste. **Run**.
   Lalu file `supabase/migrasi-002-level-slot.sql`. Sama: paste, **Run**.
   (Sudah Run schema.sql duluan? Cukup Run migrasi-002 saja.)
4. Buka **Project Settings** → **API**. Copy dua ini:
   - `Project URL` → `https://xxx.supabase.co`
   - `anon public key` → `eyJ…` (jangan yang `service_role`!)

## 2. Taruh app online (sekali saja, ~5 menit)

1. Daftar di **netlify.com** → **Sign up with GitHub**.
2. **Add new site** → **Import an existing project** → pilih repo `gudangku`.
3. Build command: kosongkan. Publish directory: `./`. **Deploy**.
4. Dapat link `https://xxx.netlify.app`. Ganti nama di Site settings kalau mau.

## 3. Sambungkan tiap HP (~1 menit per HP)

1. Buka link Netlify di HP. Login `admin / 1234`.
2. ⚙️ Pengaturan → **Sync Online**. Isi URL + Key dari langkah 1.
3. **Simpan & Sync**. Pill di Beranda jadi **Tersambung**.

## 4. Aturan opname bareng (penting!)

- **Import master 1x di 1 HP saja** (produk + stok sistem). HP lain tinggal Sync.
- **Mulai opname di 1 HP saja**, lalu Sync. HP lain ikut opname yang sama.
- Tiap HP scan seperti biasa. Punya sendiri langsung +1. Punya orang lain muncul ~15 detik / tekan **Sync Sekarang**.
- Sinyal hilang? Terus scan. Pill jadi **Antre N**. Sinyal balik, terkirim sendiri.
- Edit master (nama, rak, posisi): yang terakhir simpan yang menang.

## 5. Agar tidak tidur (sekali saja)

Project gratis tidur kalau 7 hari tak dibuka. Data aman, tapi HP gagal load sekali.

1. Repo GitHub → **Settings** → **Secrets** → **Actions** → New secret:
   - `SUPABASE_URL` dan `SUPABASE_KEY` (anon, bukan service_role).
2. File `.github/workflows/keepalive.yml` sudah ada. Tiap jam 8 pagi kirim 1 ping kecil (<1KB).
3. Cek di tab **Actions** → ada centang hijau tiap hari.

## 6. Kembali offline

Pengaturan → **Matikan Sync**. Data lokal aman. Isi config lagi untuk nyala.

## Keamanan (baca!)

Mode ini pakai anon key + kebijakan terbuka: siapa pegang URL + key bisa baca semua data, termasuk PIN.
- Jangan sebar key ke luar tim. Ganti PIN `admin/1234` segera.
- Mau ketat (login per user)? Tahap lanjut: Supabase Auth + RLS per user.

## Batas gratis (cukup untuk 10 HP)

Supabase: DB 500MB, transfer 5GB/bulan, 200 HP bareng. GudangKu 779 SKU ≈ <5MB. Ping harian ≈ 0,02% limit.
