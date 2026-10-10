#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Sajikan GudangKu lewat jaringan Wi-Fi lokal.

MASALAH YANG DISELESAIKAN
iPhone/iPad TIDAK PERNAH menugaskan berkas .html ke Safari. Mengetuk
GudangKu.html di app Files akan membuka pratinjau teks, bukan Safari —
dan Safari lokal (file://) juga tidak bisa:add-to-home-screen dengan
benar. Jadi "kirim file ke iPad" tidak bisa diandalkan.

SOLUSI
Jalankan skrip ini di iPhone. Script ini menyajikan satu berkas lewat
HTTP, jadi iPad/PC cukup membuka ALAMAT (URL) — dan itu masuk ke Safari
sungguhan, dengan tombol Share -> Add to Home Screen yang berfungsi.

CARA PAKAI
    python3 server.py
Lalu di iPad/PC (Wi-Fi yang sama) buka alamat yang ditampilkan.

CATATAN PENTING
Data tetap TERSIMPAN DI PERANGKAIKNYA SENDIRI. iPad yang membuka
alamat ini akan tampil KOSONG. Untuk mengisi datanya: buka di perangkat
asal -> Pengaturan -> Unduh Backup (JSON) -> kirim .json ke iPad ->
Pengaturan -> Pulihkan dari File.
"""
import http.server
import os
import socket
import socketserver
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
NAMA = 'GudangKu-satu-file.html'
DIREKTORI = os.path.dirname(os.path.abspath(__file__))


def cari_berkas():
    """Berkas hasil bundel bisa berada di beberapa tempat.

    Script ini ikut disimpan di dalam repo Git, sementara hasil bundel
    (`bundle.py`) menulis satu level ke atas. Cari keduanya supaya skrip
    tetap jalan dari mana pun dipanggil.
    """
    here = os.path.dirname(os.path.abspath(__file__))
    for d in (here, os.path.dirname(here)):
        p = os.path.join(d, NAMA)
        if os.path.exists(p):
            return d, p
    return here, os.path.join(here, NAMA)


def cari_ip_lokal():
    """Alamat IP perangkat di Wi-Fi.

    Cara ini membuka socket ke alamat publik lalu membaca nama lokal yang
    dipakainya kernel. Tidak perlu ifconfig (tidak selalu ada di iSH) dan
    tidak melakukan trafik apa pun.
    """
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        # Tidak ada data yang dikirim; ini hanya menanyakan routing table.
        s.connect(('8.8.8.8', 80))
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


class _Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=DIREKTORI, **kw)

    def log_message(self, fmt, *args):
        # Sengaja cetak satu baris per permintaan agar terlihat saat diuji.
        sys.stdout.write('  %s\n' % (fmt % args))
        sys.stdout.flush()

    def do_GET(self):
        # Akar langsung diarahkan ke aplikasinya, supaya yang diketik
        # user cukup "alamat:port" tanpa nama berkas.
        if self.path in ('/', '/index.html', ''):
            self.send_response(302)
            self.send_header('Location', '/' + NAMA)
            self.end_headers()
            return
        super().do_GET()

    def end_headers(self):
        # Jangan biarkan Safari menyimpan berkas basi antar percobaan.
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def main():
    global DIREKTORI
    DIREKTORI, berkas = cari_berkas()
    if not os.path.exists(berkas):
        print('X %s tidak ada di folder ini.' % NAMA)
        print('  Cari dengan: find / -name "%s" 2>/dev/null' % NAMA)
        print('  Lalu salin ke sini, atau jalankan server.py dari foldernya.')
        return 1

    ukuran = os.path.getsize(berkas)
    print('')
    print('  GudangKu siap disajikan')
    print('  berkas : %s (%.1f MB)' % (NAMA, ukuran / 1048576.0))
    print('')

    ip = cari_ip_lokal()
    if ip:
        print('  BUKA DI iPAD / PC (Wi-Fi yang sama):')
        print('')
        print('      http://%s:%d/' % (ip, PORT))
        print('')
    else:
        print('  IP Wi-Fi tidak terdeteksi.')
        print('  Coba tetap buka:  http://localhost:%d/' % PORT)
        print('')

    print('  Di iPad: buka alamat itu di Safari, lalu')
    print('  Share -> Add to Home Screen.')
    print('')
    print('  CATATAN: iPad akan tampil KOSONG. Data milik tiap perangkat.')
    print('  Kirim backup .json dari perangkat asal, lalu Pulihkan dari File.')
    print('')
    print('  Tekan Ctrl-C untuk berhenti.')
    print('')

    try:
        with Server(('0.0.0.0', PORT), _Handler) as httpd:
            httpd.serve_forever()
    except OSError as e:
        # Port dipakai proses lain (sering terjadi di iSH).
        if e.errno in (48, 98):
            print('X Port %d sudah dipakai. Coba port lain:' % PORT)
            print('    python3 server.py %d' % (PORT + 1))
        else:
            print('X Gagal: %s' % e)
        return 1
    except KeyboardInterrupt:
        print('\n  Berhenti.')
    return 0


if __name__ == '__main__':
    sys.exit(main())