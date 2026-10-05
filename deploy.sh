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
for f in index.html style.css store.js app.js qr.js suara.js xlsx.js xlsx-baca.js barcode.js \
         README.md PANDUAN-PEMAKAIAN.html KARTU-CEPAT.html cek-kompatibel.html; do
  [ -f "$f" ] && cp "$f" /tmp/gk-deploy/
done

echo "🗜  Membuat paket..."
python3 - << 'PY'
import zipfile, os
z = zipfile.ZipFile('/tmp/gk-deploy.zip', 'w', zipfile.ZIP_DEFLATED)
for n in sorted(os.listdir('/tmp/gk-deploy')):
    p = os.path.join('/tmp/gk-deploy', n)
    if os.path.isfile(p): z.write(p, n)
z.close()
print('   ', len(z.namelist()), 'file,', os.path.getsize('/tmp/gk-deploy.zip'), 'bytes')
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
