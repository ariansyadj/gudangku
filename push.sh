#!/bin/sh
# push.sh — push perubahan ke GitHub dengan mudah
# Pemakaian: sh push.sh "pesan commit"

cd "$(dirname "$0")" || exit 1

if [ -z "$GITHUB_TOKEN" ]; then
  echo "❌ GITHUB_TOKEN tidak ada. Set dulu di Settings → Environment Variables."
  exit 1
fi

PESAN="$1"
if [ -z "$PESAN" ]; then
  echo "Pemakaian: sh push.sh \"pesan commit\""
  exit 1
fi

echo "📦 Menyiapkan..."
git add -A

if git diff --cached --quiet; then
  echo "ℹ️  Tidak ada perubahan untuk di-commit."
else
  git commit -m "$PESAN"
fi

echo "🚀 Mendorong ke GitHub..."
git push "https://ariansyadj:${GITHUB_TOKEN}@github.com/ariansyadj/gudangku.git" main 2>&1 | tail -5

echo ""
echo "✅ Selesai. Lihat: https://github.com/ariansyadj/gudangku"
