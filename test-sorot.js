/* UJI SOROT SPESIFIK + LEVEL TERBUKA (scene3d.js).
   Jalankan: node test-sorot.js

   Yang dijaga:
   · level yang berisi barang hasil cari dibuka penuh, sehingga barang
     yang tadinya tersembunyi di kotak "Lainnya" akhirnya punya kubus sendiri
   · build() terjadi SEBELUM kamera terbang (kalau tidak, tidak ada yang bisa
     disorot karena kubusnya belum ada)
   · sorot spesifik menambah pancar + label, bukan cuma kawat kuning
   · kubus lain diredupkan, dan REDUPANNYA bisa dikembalikan
   · sorot dari ketukan rak TIDAK memakai sorot spesifik (terlalu ramai) */
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'scene3d.js'), 'utf8');
const LOG = [], errs = [];
function ok(c, m) { LOG.push((c ? '  OK  ' : ' FAIL ') + m); if (!c) errs.push(m); return c; }

/* Potong blok dari AWAL ke AKHIR. Kalau akhir lebih dulu di file (fungsi
   dideklarasikan sebelum yang kita baca), indexOf akan mengembalikan
   potongan KOSONG atau terbalik — dan assertion gagal tanpa alasan yang
   benar. Karena itu batas akhir dicari SETELAH batas awal. */
function potong(mulai, akhir) {
  const a = src.indexOf(mulai);
  if (a < 0) throw new Error('blok tidak ditemukan: ' + mulai);
  const b = src.indexOf(akhir, a + mulai.length);
  return src.slice(a, b > 0 ? b : a + 3000);
}

console.log('=== level yang dibuka ===');
ok(/function levelDibuka\(rakId, lv\)/.test(src), 'ada levelDibuka()');
ok(/S\.bukaLv && S\.bukaLv\.rak === rakId && S\.bukaLv\.lv === lv/.test(src),
  'levelDibuka() mencocokkan rak DAN level');
ok(/var MAKS = \(detailRak\(r\.id\) \|\| levelDibuka\(r\.id, lv\)\) \? \d+ : MAKS_RINGKAS;/.test(src),
  'batas gabungan ikut level yang dibuka — ini yang freeing barang dari kotak "Lainnya"');
ok(/if \(S\.bukaLv && S\.bukaLv\.rak === rakId\) return true;/.test(src),
  'rak yang levelnya dibuka ikut mode detail penuh');
ok(/bukaLv: null/.test(src), 'state awal punya bukaLv');
/* Level yang dibuka harus ikut Build ulang, kalau tidak tidak ada efek */
const blokPerbarui = potong('function perbaruiDetail()', 'function ');
ok(/S\.bukaLv\.rak \+ '@' \+ S\.bukaLv\.lv/.test(blokPerbarui),
  'bukaLv ikut dibandingkan di sigDetail — tanpa ini build() tidak pernah jalan');

console.log('=== urutan: build dulu, baru terbang ===');
const blokCari = potong("q.addEventListener('input'", "highlight(l, true)");
const iBuka = blokCari.indexOf('S.bukaLv = {');
const iPerbarui = blokCari.indexOf('perbaruiDetail();', iBuka);
const iTerbang = blokCari.indexOf('fokusProduk(pidBaru, DUR_ZOOM)');
/* Level yang dibuka & kamera sekarang ditentukan DI DALAM fokusLokasi()
   (lihat blok "produk di banyak lokasi"). Yang dijaga di sini cuma
   urutan luar: resolver -> fokus, dan tidak ada fokusProduk lagi. */
ok(/S\.lok = lokasiProduk\(pidBaru\);/.test(blokCari),
  'pencarian mengurai daftar lokasi dulu');
ok(/fokusLokasi\(0, DUR_ZOOM\)/.test(blokCari),
  'pencarian menerbangkan kamera ke lokasi PERTAMA yang sudah ditentukan');
ok(iBuka === -1 && iPerbarui === -1 && iTerbang === -1,
  'pencarian tidak lagi menentukan sendiri rak/level — itu tugas fokusLokasi()');
ok(/if \(pidBaru !== S\.cariPid\)/.test(blokCari), 'perjalanan tidak diulang untuk barang yang sama');

console.log('=== sorot spesifik ===');
const blok = potong('function sorotSpesifik(', 'function redupkanLain(');
ok(/function sorotSpesifik\(mesh\)/.test(src), 'ada sorotSpesifik()');
ok(/sorot\(mesh, '#ffcf33'\)/.test(blok), 'kawat kuning tetap ada');
ok(/1\.05/.test(blok), 'ada PANCAR setinggi 1,05 m — kelihatan dari jauh dan dari atas');
ok(/basic\('#ffd24a'/.test(blok), 'pancar berkilau kuning, tembus pandang');
ok(/depthWrite: false/.test(blok), 'pancar tidak menutupi barang di dalamnya');
ok(/label\(ud\.sku \+ '  x' \+ ud\.qty/.test(blok),
  'label memuat SKU DAN jumlah — tahu barang apa dan berapa');
ok(/lb\.position\.set\(gx, gy \+ 1\.18, gz\)/.test(blok), 'label melayang tepat di atas barang');
ok(/redupkanLain\(mesh\);/.test(blok), 'sorotSpesifik() meredupkan sibling-nya');

console.log('=== redupkan sibling ===');
const blokRedup = potong('function redupkanLain(', '/* sorot semua kubus satu produk');
ok(/function redupkanLain\(terpilih\)/.test(src), 'ada redupkanLain()');
ok(/m === terpilih/.test(blokRedup), 'barang yang dicari sendiri tidak diredupkan');
ok(/m\.userData\.rak !== rakId \|\| m\.userData\.level !== lv/.test(blokRedup),
  'hanya meredupkan rak+level yang SAMA — kubus rak lain tidak ikut gelap');
ok(/mat\.opacity = 0\.30/.test(blokRedup), 'opasitas dikurangi');
ok(/mat\.transparent = true/.test(blokRedup), 'material dibuat tembus pandang dulu');
/* s reformer Reset WAJIB */
const blokClear = potong('function clearSorot()', 'function posisiDunia(');
ok(/\(S\.pancaran \|\| \[\]\)\.forEach\(lepas\)/.test(blokClear),
  'pancaran & label ikut dilepas — kalau tidak, mereka menumpuk tiap ketikan');
ok(/mt\.opacity = 1;/.test(blokClear),
  'opasitas kubus dikembalikan — tanpa ini rak gelap permanen setelah mengetik');
ok(/mt\.emissive\.set\('#000000'\)/.test(blokClear), 'emissive dikembalikan');

console.log('=== highlight ===');
ok(/function highlight\(list, cariAktif\)/.test(src), 'highlight() menerima penanda asal');
ok(/if \(cariAktif && m === lokUtama\) g = sorotSpesifik\(m\);/.test(src),
  'sorot spesifik hanya untuk lokasi utama saat PENCAARIAN');
ok(/else g = sorot\(m, cariAktif \? '#7fb4e8' : '#ffcf33'\);/.test(src),
  'ketukan rak (cariAktif=false) tetap kawat kuning seperti sebelumnya');
ok(/highlight\(l, true\);/.test(src), 'pencarian memanggil highlight dengan penanda');
ok(/S\.bukaLv = null; S\.lok = \[\]; S\.cariIdx = 0;/.test(src),
  'tombol reset menutup level DAN mengosongkan daftar lokasi');


console.log('=== sorot bertahan setelah build ulang ===');
/* Setiap GK.save() memicu sinkronSegera -> perbarui -> build(), dan build()
   membuat ulang semua mesh rak. Kalau sorot tidak dipasang ulang, hasil
   pencarian lenyap sendiri begitu data berubah dari menu / scanner / tab lain. */
/* batas: ambil fungsi berikutnya SESUDAH bangunUlang — hud() ada jauh di atas,
   memakainya sebagai batas menghasilkan potongan kosong. */
const aB = src.indexOf('function bangunUlang()');
const bB = src.indexOf('\n  function ', aB + 10);
const blokBangun = src.slice(aB, bB > 0 ? bB : aB + 2500);
ok(/if \(S\.cariPid\)/.test(blokBangun),
  'bangunUlang() memasang ulang sorotan setelah build');
ok(/highlight\(\[pDicari\], true\)/.test(blokBangun),
  'sorotan dipasang ulang dengan mode SPESIFIK (pancar + label + redup)');
ok(/S\.D\.produk/.test(blokBangun),
  'produk yang dicari dicari dari data BARU — bukan dari cache lama');
ok(/try \{[\s\S]*highlight\(\[pDicari\], true\)[\s\S]*\} catch/.test(blokBangun),
  'dibungkus try/catch — data berubah_total tidak boleh menjatuhkan seluruh scene');


console.log('=== produk di banyak lokasi (bug zoom meleset) ===');
ok(/function lokasiProduk\(pid\)/.test(src), 'ada resolver lokasiProduk()');
/* KUNCI BUG: level yang dibuka dan kubus yang dituju harus dari daftar
   yang SAMA. Dulu pos[0] dari rakDariProduk vs S.kub.filter()[0] —
   dua urutan berbeda, hasilnya bisa beda rak. */
const blokLok = potong('function lokasiProduk(', 'function fokusLokasi(');
ok(/return \{ rak: m\.userData\.rak, lv: m\.userData\.level/.test(blokLok),
  'lokasi diambil dari mesh DI LAYAR — bukan dari iterasi peta data');
ok(/\(b\.qty - a\.qty\) \|\| a\.lv - b\.lv/.test(blokLok),
  'urutan TETAP (stok terbanyak dulu) supaya tidak melompat antar build');
/* Level dibuka & kamera harus satu sumber kebenaran */
const blokFokusLok = potong('function fokusLokasi(', 'function lokasiBerikutnya(');
ok(/S\.bukaLv = \{ rak: t\.rak, lv: t\.lv \};/.test(blokFokusLok),
  'level yang dibuka berasal dari lokasi yang DIPILIH');
ok(/perbaruiDetail\(\);/.test(blokFokusLok), 'build dulu sebelum posisi dihitung ulang');
ok(/lok = lokasiProduk\(S\.cariPid\);/.test(blokFokusLok),
  'mesh di-resolve ULANG setelah build — pointer lama sudah lepas dari scene');
ok(/posisiDunia\(mesh\)/.test(blokFokusLok), 'kamera terbang ke mesh lokasi terpilih, bukan "yang pertama"');
/* Hanya lokasi UTAMA yang dapat sorot penuh */
const blokHL = potong('function highlight(list, cariAktif)', 'function clearSorot');
ok(/cariAktif && m === lokUtama/.test(blokHL), 'sorot spesifik hanya untuk lokasi UTAMA');
ok(/cariAktif \? '#7fb4e8' : '#ffcf33'/.test(blokHL),
  'lokasi lain dapat kawat tipis BERBEDA warna — bukan pancar sama');
ok(/var t = S\.lok\[S\.cariIdx\];\s*\n\s*lokUtama = t \? t\.mesh : null;/.test(blokHL),
  'lokasi utama diambil dari S.lok[cariIdx]');
/* 🔴 TES INI PERNAH SALAH DAN MELEWATI BUG NYATA.
   Kode lama `!x.indexOf(m) > -1` karena presedensi operator menjadi
   `(!indexOf) > -1` — index 2 jadi `!2`=false, `false>-1`=TRUE, jadi mesh
   yang SEDANG ADA justru dibuang dan sorot spesifik tidak pernah muncul.
   Assertion di bawah menjalankan ekspresinya sungguhan. */
ok(!/!\(S\.kub \|\| \[\]\)\.indexOf\(lokUtama\) > -1/.test(blokHL),
  'tidak memakai pola `!indexOf() > -1` yang salah presedensi');
ok(/\(S\.kub \|\| \[\]\)\.indexOf\(lokUtama\) < 0/.test(blokHL),
  'mesh yang sudah lepas dideteksi dengan perbandingan langsung');
ok(/m\.userData\.rak === t\.rak &&\s*\n\s*m\.userData\.level === t\.lv/.test(blokHL),
  'pencarian ulang mesh memfilter rak DAN level — bukan mengambil kubus pertama');
ok(/if \(ketemu\.length\) lokUtama = ketemu\[0\];/.test(blokHL),
  'hasil pencarian ulang dipakai apa adanya, tidak diacak ulang');
(function () {
  const kubus = [{ n: 1 }, { n: 2 }, { n: 3 }];
  const diDalam = kubus[1];
  /*bawaan bug lama: mesh ada di index 1 -> dianggap "tidak ada" */
  const caraLama = !(kubus).indexOf(diDalam) > -1;
  const caraBaru = (kubus).indexOf(diDalam) < 0;
  ok(caraLama === true, 'ekspresi lama salah: mesh yang ADA dianggap tidak ada');
  ok(caraBaru === false, 'ekspresi baru benar: mesh yang ADA dikenali');
  ok((kubus).indexOf({}) < 0, 'mesh yang benar-benar tidak ada tetap terdeteksi');
})();
/* Kunci pindah lokasi */
ok(/function lokasiBerikutnya\(\)/.test(src), 'ada pindah ke lokasi berikutnya');
ok(/function lokasiSebelumnya\(\)/.test(src), 'ada lokasi sebelumnya');
ok(/function tampilkanKunciLokasi\(\)/.test(src), 'ada kunci UI');
ok(/Lokasi <b>' \+ \(S\.cariIdx \+ 1\) \+ '\/' \+ lok\.length/.test(src),
  'kunci menampilkan "Lokasi N dari M"');
ok(/kode\.kode \|\| '\?'/.test(src) || /kode \? kode\.kode/.test(src),
  'kunci menyebut kode rak dan level');
ok(/<b>' \+ t\.qty \+ ' pcs<\/b>/.test(src), 'kunci menyebut jumlah pcs di lokasi itu');
ok(/data-lok="-1"/.test(src), 'tombol mundur (data-lok="-1") ada');
ok(/data-lok="1"/.test(src), 'tombol maju (data-lok="1") ada');
ok(/id="s3dLok"/.test(fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8')),
  'elemen #s3dLok ada di index.html');
ok(/lok\.length < 2/.test(src), 'kunci disembunyikan kalau cuma satu lokasi');
/* Pola harus PADA fungsi tampilkanKunciLokasi, bukan di file mana pun —
   `S.lok.length < 2` juga muncul di fungsi lain, jadi assertion yang
   hanya mencari "lok.length < 2" di mana pun lolos walaupun penyembunyian
   di kunci sudah dihapus. */
const blokKunci = potong('function tampilkanKunciLokasi(', 'function focusRak(');
ok(/if \(lok\.length < 2\) \{ el\.innerHTML = ''; el\.style\.display = 'none'; return; \}/.test(blokKunci),
  'kunci disembunyikan HANYA kalau satu lokasi, tepat di tampilkanKunciLokasi()');
/* Bandingkan POSISI di dalam blok pencarian. Ada komentar di antara, jadi
   pola "berdampingan" tidak berlaku; yang penting urutan: kunci dipanggil
   SETELAH zoom. Kalau hanya dicek "ada di file", menghapus panggilannya
   lolos tanpa terdeteksi (sudah terjadi). */
const iKunci = blokCari.indexOf('tampilkanKunciLokasi();');
const iZoom2 = blokCari.indexOf('fokusLokasi(0, DUR_ZOOM)');
ok(iKunci > -1 && iKunci > iZoom2,
  'kunci lokasi dipanggil DI DALAM alur pencarian, setelah zoom — bukan hanya saat build');
/* Pencarian memakai resolver, bukan pos[0] */
const blokCari2 = potong("q.addEventListener('input'", 'function loop()');
ok(/S\.lok = lokasiProduk\(pidBaru\);/.test(blokCari2), 'pencarian memakai resolver lokasi');
ok(!/fokusProduk\(pidBaru/.test(blokCari2), 'pencarian tidak lagi memakai fokusProduk "yang pertama"');
/* Rebuild harus menyegarkan daftar lokasi */
const blokBangun2 = potong('function bangunUlang()', 'function hud(');
ok(/S\.lok = lokasiProduk\(S\.cariPid\);/.test(blokBangun2), 'build ulang menyegarkan daftar lokasi');
ok(/tampilkanKunciLokasi\(\)/.test(blokBangun2), 'kunci lokasi diperbarui setelah build');

console.log(LOG.join('\n'));
if (errs.length) { console.log('\n\u274c GAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\n\u2705 SEMUA UJI LULUS');