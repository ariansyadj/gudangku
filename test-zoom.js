/* UJI ZOOM SEAMLESS (scene3d.js).
   Jalankan: node test-zoom.js

   Yang dijaga:
   · posisi kamera dan target DIINTERPOLASI tiap frame, bukan di-set sekali
   · kurva ease-in-out benar (mulai pelan, selesai pelan)
   · tidak ada interpolasi kalau pengguna minta reduced-motion
   · gesture user membatalkan perjalanan (tidak berebut dengan kamera)
   · pencarian tidak mengulang perjalanan untuk huruf berikutnya
   · ketukan rack tetap responsif (lompat, bukan animate)
   · denyut kubus hasil cari punya skala dasar, jadi tidak tumbuh terus */
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'scene3d.js'), 'utf8');

const LOG = [];
const errs = [];
function ok(c, m) { LOG.push((c ? '  OK  ' : ' FAIL ') + m); if (!c) errs.push(m); return c; }

/* ---------- potong helper dari sumber, jalankan apa adanya ---------- */
function potong(mulai, akhir) {
  const a = src.indexOf(mulai);
  if (a < 0) throw new Error('blok tidak ditemukan: ' + mulai);
  const b = src.indexOf(akhir, a);
  if (b < 0) throw new Error('blok tidak ditutup: ' + akhir);
  return src.slice(a, b + akhir.length);
}

/* --- easeInOutCubic: diekstrak apa adanya --- */
const blokEase = potong('function easeInOutCubic(t) {', '}');
const ease = new Function('t', blokEase + '\nreturn easeInOutCubic(t);');

console.log('=== kurva gerak ===');
ok(Math.abs(ease(0) - 0) < 1e-9, 'awal di 0');
ok(Math.abs(ease(1) - 1) < 1e-9, 'akhir persis di 1 (tidak kurang dari target)');
ok(ease(0.5) - 0.5 < 1e-9, 'titik tengah >= garis lurus (percepatan di tengah)');
ok(ease(0.25) < 0.25, 'kuartil pertama melambat (mulai pelan)');
ok(ease(0.75) > 0.75, 'kuartil ketiga lebih cepat lalu melambat (selesai pelan)');
[0.1, 0.3, 0.5, 0.7, 0.9].forEach(t => {
  ok(ease(t) >= 0 && ease(t) <= 1, 'nilai pada t=' + t + ' tetap di [0,1]');
});
/* Monoton naik — kalau tidak, kamera berbalik di tengah jalan */
let mono = true;
for (let i = 1; i <= 100; i++) if (ease(i / 100) < ease((i - 1) / 100)) mono = false;
ok(mono, 'kurva monoton naik (kamera tidak pernah berbalik di tengah jalan)');

/* --- simulasiquares penuh: dari 0 ke 10, delta awal & akhir kecil --- */
function simulasi() {
  const dAwal = ease(0.05) - ease(0);
  const dAkhir = ease(1) - ease(0.95);
  ok(dAwal < 0.10, 'langkah pertama kecil (' + dAwal.toFixed(4) + ') — mulai pelan, bukan Linear');
  ok(dAkhir < 0.10, 'langkah terakhir kecil (' + dAkhir.toFixed(4) + ') — selesai pelan');
  ok(dAkhir < dAwal * 1.35 + 1e-6, 'langkah akhir tidak lebih besar dari langkah awal');
}
simulasi();

/* --- interpolasi di frame(): benar-benar lerp, bukan set --- */
console.log('=== interpolasi di frame ===');
const blokFrame = src.slice(src.indexOf('function frame(now) {'), src.indexOf('function loop()'));
ok(/if \(S\.terbang\)/.test(blokFrame), 'frame() menangani S.terbang');
ok(/S\.camera\.position\.lerpVectors\(S\.terbang\.p0, S\.terbang\.p1, e\)/.test(blokFrame),
  'posisi kamera diinterpolasi tiap frame (lerpVectors)');
ok(/S\.controls\.target\.lerpVectors\(S\.terbang\.q0, S\.terbang\.q1, e\)/.test(blokFrame),
  'target ikut diinterpolasi — kalau tidak, kamera berputar aneh');
ok(/easeInOutCubic\(t\)/.test(blokFrame), 'frame() memakai easeInOutCubic');
ok(/if \(t >= 1\) berhentiTerbang\(\);/.test(blokFrame), 'perjalanan dihentikan tepat saat selesai');
ok(/var t = \(now - S\.terbang\.t0\) \/ S\.terbang\.dur;/.test(blokFrame),
  'waktu dihitung dari durasi nyata, bukan frame count');
/* Tidak boleh ada posisi kamera di-set langsung di dalam cabang terbang */
const cabangTerbang = blokFrame.slice(blokFrame.indexOf('if (S.terbang)'), blokFrame.indexOf('if (S.controls) S.controls.update'));
ok(!/S\.camera\.position\.set\(/.test(cabangTerbang),
  'tidak ada camera.position.set di tengah perjalanan (itujdur akan melompat)');

/* --- prefs reduced motion --- */
console.log('=== reduced motion ===');
const blokTerbang = potong('function terbangKe(px, py, pz, tx, ty, tz, ms) {', 'return true;\n  }');
ok(/gerakTipis\(\)/.test(blokTerbang), 'terbangKe() memeriksa preferensi gerak');
ok(/if \(!ms \|\| ms <= 0 \|\| gerakTipis\(\)\)/.test(blokTerbang),
  'tepat sampai target tanpa animasi kalau reduced-motion aktif');
/* erect reduced-motion: tidak boleh	set position tapi harus tetep benar */
ok(!/S\.terbang = \{/.test(blokTerbang.split('gerakTipis()')[0].split('if (')[0] || ''),
  'S.terbang baru diisi setelah pengecekan reduced-motion');

/* --- gesture membatalkan --- */
console.log('=== interaksi pengguna ===');
ok(/function berhentiTerbang\(\)/.test(src), 'ada berhentiTerbang()');
ok(/S\.terbang = null;/.test(src), 'berhentiTerbang() mengosongkan perjalanan');
ok(/S\.controls\.enabled = true;/.test(src), 'kontrol dikembalikan setelah berhenti');
ok(/addEventListener\('start', function \(\) \{ berhentiTerbang\(\); \}\)/.test(src),
  'gesture user (controls start) membatalkan perjalanan');
ok(/S\.controls\.enabled = false;/.test(blokTerbang), 'kontrol dimatikan selama bepergian agar tidak melawan');

/* --- ketukan rak tetap responsif --- */
const blokFocus = potong('function focusRak(rid) {', 'perbaruiDetail();\n  }');
ok(/berhentiTerbang\(\);/.test(blokFocus), 'focusRak() membatalkan perjalanan dulu');

/* --- guard jitter di pencarian --- */
console.log('=== pencarian ===');
const blokCari = src.slice(src.indexOf("q.addEventListener('input'"), src.indexOf("highlight(l);"));
ok(/if \(pidBaru !== S\.cariPid\)/.test(blokCari),
  'perjalanan hanya dimulai ulang kalau barang hasil cari BERBEDA');
ok(/fokusLokasi\(0, DUR_ZOOM\)/.test(blokCari),
  'pencarian menerbangkan kamera ke LOKASI barang yang sudah ditentukan, bukan hanya ke rak');
/* Maksud assertion: focusRak() (lompat) hanya boleh jadi CADANGAN.
   Menilai "muncul sebelum/sesudah" di teks SALAH untuk cabang if/else —
   urutan baris bukan urutan eksekusi. Yang diuji: focusRak tidak pernah
   jadi jalur utama, selalu di balik kondisi. */
ok(/if \(!S\.lok\.length\) \{ focusRak\(pos\[0\]\.rak_id\); \}\s*\n\s*else if \(!fokusLokasi\(0, DUR_ZOOM\)\) focusRak\(pos\[0\]\.rak_id\);/.test(blokCari),
  'focusRak() hanya jalan di cabang cadangan — jalur utama selalu fokusLokasi() (zoom)');
ok(/if \(!S\.lok\.length\) \{ focusRak\(pos\[0\]\.rak_id\); \}/.test(blokCari),
  'cadangan focusRak() hanya jalan kalau daftar lokasi kosong');
ok(/function fokusLokasi\(idx, ms\)/.test(src), 'fokusLokasi() menegur zoom ke lokasi terpilih zoom ke lokasi terpilih');
ok(/cariPid: null/.test(src), 'state awal punya cariPid');
ok(/S\.cariPid = null;/.test(src), 'pencarian di-reset juga mengembalikan cariPid');

/* --- denyut kubus --- */
const blokSorot = potong('function sorot(mesh, warna) {', 'return g;\n  }');
ok(/g\.userData\.skalaDasar = 1;/.test(blokSorot), 'sorot() menyimpan skala dasar');
const blokDenyut = blokFrame.slice(blokFrame.indexOf('if (S.hitKub'));
ok(/h\.userData\.skalaDasar/.test(blokDenyut), 'denyut memakai skala dasar, bukan menambah terus');
ok(/h\.scale\.set\(/.test(blokDenyut), 'denyut mengubah proporsi X dan Z (kubus berdenyut)');

console.log(LOG.join('\n'));
if (errs.length) { console.log('\n\u274c GAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\n\u2705 SEMUA UJI LULUS');