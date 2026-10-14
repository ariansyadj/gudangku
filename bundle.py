#!/usr/bin/env python3
"""bundle.py — gabungkan GudangKu jadi SATU file .html
Jalankan: python3 bundle.py
Hasil:   ../GudangKu-satu-file.html  (bisa dikirim ke device lain, dibuka offline)
"""
import os, re, sys

DIR = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(DIR), 'GudangKu-satu-file.html')

def baca(p):
    with open(os.path.join(DIR, p), encoding='utf-8') as f:
        return f.read()

def sebar(nama, gaya):
    """ganti <script src=nama> atau <link href=nama> jadi isinya inline"""
    if nama.endswith('.css'):
        return '<style>\n' + baca(nama) + '\n</style>'
    return '<script>\n' + baca(nama) + '\n</script>'

html = baca('index.html')
TERPASANG, GAGAL = [], []

# <script src="x.js?v=1"></script>  -> inline
def ganti_script(m):
    nama = re.sub(r'.*src="([^"]+)".*', r'\1', m.group(0))
    nama = nama.split('?')[0]
    try:
        TERPASANG.append(nama)
        return sebar(nama, False)
    except Exception as e:
        GAGAL.append(nama)
        return '/* GAGAL inline %s: %s */' % (nama, e)

# <link rel="stylesheet" href="x.css?v=1">
def ganti_link(m):
    href = re.search(r'href="([^"]+)"', m.group(0)).group(1).split('?')[0]
    if not href.endswith('.css'):
        return m.group(0)
    try:
        TERPASANG.append(href)
        return sebar(href, True)
    except Exception as e:
        GAGAL.append(href)
        return m.group(0)

html = re.sub(r'<script\s+src="[^"]+"\s*></script>', ganti_script, html)
html = re.sub(r'<link[^>]*rel="stylesheet"[^>]*>', ganti_link, html)

# sw.js & manifest tidak berguna di file:// — lepas saja
html = re.sub(r'<script[^>]*src="sw\.js"[^>]*></script>', '', html)
html = re.sub(r'<link[^>]*manifest\.json[^>]*>', '', html)
html = re.sub(r'<script[^>]*src="pwa\.js"[^>]*></script>', '', html)

with open(OUT, 'w', encoding='utf-8') as f:
    f.write(html)

kb = os.path.getsize(OUT) / 1024
print('inline : %d file' % len(TERPASANG))
print('gagal  : %s' % (GAGAL or 'tidak ada'))
print('keluaran: %s (%.0f KB)' % (OUT, kb))
sisa = [l for l in re.findall(r'(?:src|href)="([^"#?]+)"', html)]
print('referensi file luar yang masih ada: %s' % (sisa or 'tidak ada — benar-benar mandiri'))