#!/bin/sh
# deploy.sh — upload GudangKu ke Netlify
# Pemakaian: sh deploy.sh
# Token dari $NETLIFY_TOKEN (tidak disimpan di file)

if [ -z "$NETLIFY_TOKEN" ]; then
  echo "❌ NETLIFY_TOKEN tidak ada."
  echo "   Set di: Settings → Environment Variables"
  exit 1
fi

SITE_ID="62013ec4-c5c5-4b2d-941a-018324d9de7c"
URL="https://gudangku-inox.netlify.app"
cd "$(dirname "$0")" || exit 1

echo "📦 Menyiapkan file..."
rm -rf /tmp/gk-deploy
mkdir -p /tmp/gk-deploy
# Semua aset yang dibutuhkan aplikasi. WAJIB menyertakan scene3d*.js + lib/
# + gambar/ — kalau tidak, halaman 3D akan rusak di situs live.
# File data bisnis (CSV) SENGAJA tidak ikut.
for f in index.html style.css scene3d.css scene3d.js scene3d-ops.js alur.js \
         store.js app.js qr.js suara.js xlsx.js xlsx-baca.js barcode.js \
         README.md PANDUAN-PEMAKAIAN.html PANDUAN-PEMAKAIAN.md KARTU-CEPAT.html KARTU-CEPAT.md \
         cek-kompatibel.html CATATAN.md manifest.json sw.js pwa.js; do
  [ -f "$f" ] && cp "$f" /tmp/gk-deploy/
done
# folder ikut (three.js, logo) — wajib, tanpa ini 3D tidak akan hidup
for d in lib gambar ikon; do
  [ -d "$d" ] && mkdir -p "/tmp/gk-deploy/$d" && cp "$d"/* "/tmp/gk-deploy/$d/" 2>/dev/null
done

echo "🗜  Membuat paket..."
python3 - << 'PY'
import zipfile, os
z = zipfile.ZipFile('/tmp/gk-deploy.zip', 'w', zipfile.ZIP_DEFLATED)
# WAJIB os.walk: script lama hanya mengambil file tingkat atas sehingga
# lib/ (three.js) dan gambar/ (logo) TIDAK ikut ter-deploy -> 3D mati di live.
jumlah = 0
for root, dirs, files in os.walk('/tmp/gk-deploy'):
    dirs.sort(); files.sort()
    for fn in files:
        full = os.path.join(root, fn)
        arc = os.path.relpath(full, '/tmp/gk-deploy')
        z.write(full, arc)
        jumlah += 1
z.close()
daftar = z.namelist()
wajib = ['lib/three.min.js', 'lib/OrbitControls.js', 'gambar/logo-inox-data.js',
         'gambar/logo-inox.png', 'scene3d.js', 'scene3d-ops.js', 'alur.js', 'scene3d.css']
hilang = [w for w in wajib if w not in daftar]
print('   ', jumlah, 'file,', os.path.getsize('/tmp/gk-deploy.zip'), 'bytes')
if hilang:
    print('   ❌ HILANG:', hilang)
else:
    print('   ✓ semua aset wajib ikut')
PY

echo "🚀 Mengunggah ke Netlify..."
STATUS=$(curl -s -o /tmp/gk-result.json -w "%{http_code}" \
  -X POST \
  -H "Authorization: Bearer $NETLIFY_TOKEN" \
  -H "Content-Type: application/zip" \
  --data-binary @/tmp/gk-deploy.zip \
  "https://api.netlify.com/api/v1/sites/$SITE_ID/deploys" --max-time 240)

if [ "$STATUS" = "200" ] || [ "$STATUS" = "201" ]; then
  echo "✅ Deploy berhasil!"
  echo ""
  echo "   🌐 $URL"
  echo "   ⏱  Tunggu ~15 detik lalu muat ulang browser"
else
  echo "❌ Gagal (HTTP $STATUS)"
  head -c 300 /tmp/gk-result.json
fi
