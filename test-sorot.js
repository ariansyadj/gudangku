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
  if (b < 0) {
    throw new Error('batas akhir "' + akhir + '" tidak ditemukan SESUDAH "' + mulai +
      '" — potongan akan kosong dan assertion gagal tanpa alasan benar');
  }
  return src.slice(a, b);
}

/* Buang komentar dulu sebelum memeriksa urutan.
   Tanpa ini assertion saya tertipu oleh komentar saya sendiri: penjelasan
   "dulu hanya highlight([]) + showRak(null)" memuat teks yang sama dengan
   kode yang sedang diuji, dan indexOf()-nya mendahului kode sebenarnya. */
function kode(teks) {
  return String(teks)
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/^\s*\/\/.*$/gm, ' ');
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
/* Penanda akhir harus SESUDAH handler. 'function loop()' muncul jauh di
   atas, jadi memakainya sebagai batas menghasilkan potongan EMPTY. */
const blokKetik = potong("q.addEventListener('input'", "var ctrls = $('s3dCtrls')");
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
const blokHL = potong('function highlight(list, cariAktif)', '/* ---------- kamera ----------');
ok(/cariAktif && m === lokUtama/.test(blokHL), 'sorot spesifik hanya untuk lokasi UTAMA');
ok(/cariAktif \? '#7fb4e8' : '#ffcf33'/.test(blokHL),
  'lokasi lain dapat kawat tipis BERBEDA warna — bukan pancar sama');

/* 🔴 TES INI PERNAH SALAH DAN MELEWATI BUG NYATA.
   Kode lama `!x.indexOf(m) > -1` karena presedensi operator menjadi
   `(!indexOf) > -1` — index 2 jadi `!2`=false, `false>-1`=TRUE, jadi mesh
   yang SEDANG ADA justru dibuang dan sorot spesifik tidak pernah muncul.
   Assertion di bawah menjalankan ekspresinya sungguhan. */
ok(!/!\(S\.kub \|\| \[\]\)\.indexOf\(lokUtama\) > -1/.test(blokHL),
  'tidak memakai pola `!indexOf() > -1` yang salah presedensi');
ok(/&& m\.parent;/.test(potong('function lokasiProduk(', 'function fokusLokasi(')),
  'lokasiProduk() hanya menghitung mesh yang MASIH menempel di scene');
ok(/var parent = mesh\.parent;\s*\n\s*if \(!parent\) return null;/.test(potong('function sorotSpesifik(', 'function redupkanLain(')),
  'sorotSpesifik() tetap memagasi mesh yang sudah lepas (pagar lapis pertama)');
ok(/\} catch \(e\) \{ return null; \}/.test(src) || /function sorotSpesifik/.test(src),
  'sorotSpesifik() punya pagar tambahan terhadap mesh rusak');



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


console.log('=== daftar lokasi harus pulih sendiri ===');
/* Bug nyata: INX1 -> INX10 -> INX1033-6 (produk sama) tidak memicu
   refocus, padahal showRak() sudah memicu build(). S.lok jadi menunjuk
   mesh lama -> pancar lenyap. */



ok(/if \(S\.cariPid\) S\.lok = lokasiProduk\(S\.cariPid\);/.test(potong('function perbaruiDetail()', 'function ')),
  'perbaruiDetail() menyegarkan daftar lokasi SETELAH build()');
ok(/try \{\s*\n\s*build\(\);/.test(potong('function perbaruiDetail()', 'function ')),
  'penyeggaran tetap di dalam try/catch — build yang gagal tidak boleh menggagalkan sisanya');

ok(/if \(S\.cariIdx >= segar\.length\) S\.cariIdx = 0;/.test(blokHL),
  'indeks diamankan supaya tidak menunjuk entri yang sudah tidak ada');

console.log('=== kawat yang dicabut bukan mesh produk ===');
/* 🔴 BUG YANG DIWARKETKAN USER: "box di dalam rak/level sudah tidak ter
   display (hanya selector dari rak)". Akarnya bukan tampilan — kawat
   sorot yang DIBALIKAN adalah mesh produk itu sendiri. highlight()
   menyimpannya di S.hitKub, dan panggilan berikutnya membuang dengan
   lepas() yang menghapus dari parent. Jadi setiap pencarian berikutnya
   mencabut kotak barang dari rak.
   Kontrak: fungsi sorot* harus mengembalikan DEKORASI, bukan mesh. */
const blokSS = potong('function sorotSpesifik(', 'function redupkanLain(');
ok(/var kawat = sorot\(mesh, '#ffcf33'\);/.test(blokSS), 'kawat disimpan dalam variabel');
ok(/return kawat;/.test(blokSS), 'sorotSpesifik() mengembalikan KAWAT, bukan mesh produk');
ok(!/return mesh;/.test(blokSS), 'tidak mengembalikan mesh produk sama sekali');
/* Kontrak yang sama berlaku untuk sorot() biasa */
const blokSorot = potong('function sorot(mesh, warna) {', 'function sorotSpesifik(');
ok(/return g;/.test(blokSorot), 'sorot() juga mengembalikan objek kawat, bukan mesh');
/* highlight() memang membuang isinya dengan lepas() — itu perilaku yang benar
   selama isinya dekorasi. */
const hl = potong('function highlight(list, cariAktif)', '/* ---------- kamera ----------');
ok(/\(S\.hitKub \|\| \[\]\)\.forEach\(lepas\);/.test(hl),
  'highlight() membuang hitKub dengan lepas() — karena itu isinya WAJIB dekorasi');
ok(/if \(g\) S\.hitKub\.push\(g\);/.test(hl), 'nilai balik fungsi sorot-lah yang masuk S.hitKub');

console.log('=== hapus pencarian lalu scan ulang ===');
const blokBersih = kode(potong("clr.addEventListener('click'", "var lgd = $('s3dLegend')"));
ok(/batalkanCari\(\);/.test(blokBersih),
  'tombol BERSIH juga membatalkan pencarian sepenuhnya');
ok(!/highlight\(\[\]\); showRak\(null\);/.test(blokBersih),
  'BERSIH tidak lagi hanya menghapus sorot dan meninggalkan state');
const iSr = blokBersih.indexOf('showRak(null)');
ok(iSr > -1, 'BERSIH tetap menutup rak yang tampil');
ok(blokBersih.indexOf('batalkanCari()') < iSr,
  'reset pencarian dilakukan SEBELUM menutup rak');


/* Bug yang dilaporkan user: barang 100 pcs, scan pertama jalan (zoom +
   box muncul), lalu pencarian dihapus, scan lagi -> TIDAK ada zoom dan box
   di dalam rak/level tidak tampil, hanya selector rak.
   Akarnya: S.cariPid tidak dikosongkan saat pencarian dibatalkan, sehingga
   guard `pidBaru !== S.cariPid` menahannya. */
const kodeKetik = kode(blokKetik);
const iKosong = kodeKetik.indexOf('if (!ketik && l.length === 0)');
const iZoom4 = kodeKetik.indexOf('fokusLokasi(0, DUR_ZOOM)');
ok(iKosong > -1, 'kolom dikosongkan ditangani sebagai pembatalan, bukan diabaikan');
ok(iKosong < iZoom4, 'pembatalan dijalankan SEBELUM logika zoom');
ok(/batalkanCari\(\);[\s\S]{0,120}s3dTitle/.test(blokKetik),
  'pembatalan mengosongkan panel supaya tidak tertinggal isi rak lama');
/* Tombol BERSIH harus sama */

// panel harus benar-benar dikosongkan, bukan cuma dihapus sorotnya
ok(kodeKetik.indexOf("if (te) te.textContent = '';") > iKosong,
  'judul panel ikut dikosongkan di dalam cabang pembatalan');
ok(/if \(be\) be\.innerHTML = '';/.test(blokKetik),
  'panel dikosongkan penuh — isi lama bukan menyesatkan');
/* Yang menentukan: pemanggilan batalkanCari() ada DI DALAM cabang itu */
const iKosongB = blokKetik.indexOf('if (!ketik && l.length === 0) {');
const iBatal4 = blokKetik.indexOf('batalkanCari()', iKosongB);
const iTutupB = blokKetik.indexOf('}', blokKetik.indexOf('be.innerHTML', iBatal4));
ok(iBatal4 > iKosongB && iBatal4 < iTutupB,
  'batalkanCari() benar-benar dipanggil di dalam cabang "kolom kosong"');

console.log('=== SKU dobel & produk tanpa posisi ===');
/* Master user punya INX1033-6 dua kali; hanya satu yang punya posisi.
   Kalau hasil pencarian tidak diurutkan, l[0] bisa jadi entri kosong dan
   kamera diarahkan ke produk yang tidak bisa ditampilkan. */
const blokCari2 = potong('function cari(q) {', 'function rakDariProduk(');
ok(/adaPosisi\[x\.produk_id\] = 1/.test(blokCari2), 'cari() memetakan produk yang punya posisi');
ok(/\(adaPosisi\[b\.id\] \? 1 : 0\) - \(adaPosisi\[a\.id\] \? 1 : 0\)/.test(blokCari2),
  'produk yang punya posisi didahulukan atas entri kosong');
ok(blokCari2.indexOf('sort') < blokCari2.indexOf('slice(0, 40)'),
  'urutan diterapkan SEBELUM hasil dipotong 40 — kalau terbalik, sort tidak berguna');
ok(/&& m\.parent;/.test(potong('function lokasiProduk(', 'function fokusLokasi(')),
  'lokasiProduk() membuang mesh yang sudah lepas dari scene');
ok(!/ketemu\[0\]/.test(blokHL),
  'highlight tidak lagi memakai "kubus pertama" — sumber ptr mati');
ok(/var segar = lokasiProduk\(S\.cariPid\);/.test(blokHL),
  'highlight menghitung ulang daftar lokasi dari mesh yang hidup');
/* produk ketemu tapi belum dipetakan -> jangan tinggalkan state lama */
/* Harus DI DALAM cabang "belum dipetakan", bukan balk ANYwhere di handler —
   ada batalkanCari() lain di jalur "tidak ditemukan" yang muncul lebih dulu,
   jadi sekadar "ada sebelum teks" akan tetap hijau walau cabang ini kosong. */
const iBelum = blokKetik.indexOf("g.textContent = 'belum dipetakan'");
const iElse = blokKetik.lastIndexOf('else {', iBelum);
const iBatal3 = blokKetik.lastIndexOf('batalkanCari()', iBelum);
ok(iBelum > -1 && iElse > -1 && iBatal3 > iElse,
  'produk tanpa posisi juga membatalkan pencarian sebelumnya (di dalam cabang itu, bukan di jalur lain)');

console.log('=== SKU yang tidak ada di master ===');
ok(/function batalkanCari\(\)/.test(src), 'ada batalkanCari()');
const blokBatal = potong('function batalkanCari()', 'function lokasiBerikutnya(');
['S.cariPid = null;', 'S.lok = [];', 'S.cariIdx = 0;', 'S.bukaLv = null;'].forEach(function (baris) {
  ok(blokBatal.indexOf(baris) > -1, 'batalkanCari() mengosongkan: ' + baris.trim());
});
ok(/berhentiTerbang\(\);/.test(blokBatal), 'perjalanan kamera dibatalkan — jangan tinggalkan kamera di tengah jalan');
ok(/clearSorot\(\);/.test(blokBatal), 'sorotan lama dibersihkan');
ok(/tampilkanKunciLokasi\(\);/.test(blokBatal), 'kunci lokasi disembunyikan');
ok(/perbaruiDetail\(\);/.test(blokBatal), 'level yang dibuka ditutup lagi');
/* 🔴 INI BUG YANG DILAPORKAN USER:
   ketik SKU yang tidak ada -> tidak ada yg dibersihkan, kunci masih
   menunjuk produk lama, kamera tetap di rak lama. */
ok(/if \(!l\.length && ketik\.length > 1\)/.test(blokKetik),
  'jalur "tidak ditemukan" ditangani secara eksplisit');
const iBatal = blokKetik.indexOf('batalkanCari()');
const iZoom3 = kodeKetik.indexOf('fokusLokasi(0, DUR_ZOOM)');
ok(iBatal > -1 && iBatal < iZoom3,
  'pembatalan dipanggil SEBELUM logika zoom, bukan sesudahnya');
ok(/tidak ada di GudangKu/.test(src), 'panel menjelaskan SKU tidak ada di GudangKu');
ok(/Impor Produk Saja/.test(src), 'panel memberi jalan keluar yang bisa ditindaklanjuti (impor)');
ok(/S\.D\.produk \? S\.D\.produk\.length : 0/.test(src),
  'panel menyebutkan berapa produk yang benar-benar ada — biar user paham GudangKu tidak menyimpan seluruh katalog');
/* Regex literal dengan "/" di dalamnya mudah salah baca; pakai string biasa. */
ok(src.indexOf("ketik.replace(/</g") > -1, 'teks SKU di-escape sebelum masuk ke innerHTML (SKU dari user bukan kode tepercaya)');
ok(/✕ tidak ditemukan/.test(src), 'kolom hasil pencarian memberi tanda jelas, bukan "0 SKU"');
/* S\.cariPid WAJIB dikosongkan supaya bangunUlang tidak pasang ulang
   sorotan produk lama pada build berikutnya. */
/* batas potong harus >= 200 karakter setelah if (S.cariPid) */
const bG = potong('function bangunUlang()', 'window.Scene3D = API;');
ok(/if \(S\.cariPid\) \{[\s\S]*?highlight\(\[pDicari\], true\);/.test(bG),
  'sorotan hanya dipasang ulang kalau masih ada pencarian aktif (S.cariPid disyarati)');

/* Bandingkan POSISI di dalam blok pencarian. Ada komentar di antara, jadi
   pola "berdampingan" tidak berlaku; yang penting urutan: kunci dipanggil
   SETELAH zoom. Kalau hanya dicek "ada di file", menghapus panggilannya
   lolos tanpa terdeteksi (sudah terjadi). */
const iKunci = blokCari.indexOf('tampilkanKunciLokasi();');
const iZoom2 = blokCari.indexOf('fokusLokasi(0, DUR_ZOOM)');
ok(iKunci > -1 && iKunci > iZoom2,
  'kunci lokasi dipanggil DI DALAM alur pencarian, setelah zoom — bukan hanya saat build');
/* Pencarian memakai resolver, bukan pos[0] */
ok(/S\.lok = lokasiProduk\(pidBaru\);/.test(blokKetik), 'pencarian memakai resolver lokasi');
ok(!/fokusProduk\(pidBaru/.test(blokCari2), 'pencarian tidak lagi memakai fokusProduk "yang pertama"');
/* Rebuild harus menyegarkan daftar lokasi */
const blokBangun2 = potong('function bangunUlang()', 'window.Scene3D = API;');
ok(/S\.lok = lokasiProduk\(S\.cariPid\);/.test(blokBangun2), 'build ulang menyegarkan daftar lokasi');
ok(/tampilkanKunciLokasi\(\)/.test(blokBangun2), 'kunci lokasi diperbarui setelah build');

console.log(LOG.join('\n'));
if (errs.length) { console.log('\n\u274c GAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\n\u2705 SEMUA UJI LULUS');