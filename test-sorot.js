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
const blokPerbarui = src.slice(src.indexOf('function perbaruiDetail()'), src.indexOf('function perbaruiDetail()') + 400);
ok(/S\.bukaLv\.rak \+ '@' \+ S\.bukaLv\.lv/.test(blokPerbarui),
  'bukaLv ikut dibandingkan di sigDetail — tanpa ini build() tidak pernah jalan');

console.log('=== urutan: build dulu, baru terbang ===');
const blokCari = src.slice(src.indexOf("q.addEventListener('input'"), src.indexOf("highlight(l, true)"));
const iBuka = blokCari.indexOf('S.bukaLv = {');
const iPerbarui = blokCari.indexOf('perbaruiDetail();', iBuka);
const iTerbang = blokCari.indexOf('fokusProduk(pidBaru, DUR_ZOOM)');
ok(iBuka > -1, 'pencarian menetapkan level yang dibuka');
ok(iPerbarui > iBuka, 'perbaruiDetail() dipanggil SESUDAH bukaLv diisi');
ok(iTerbang > iPerbarui,
  'kamera terbang SESUDAH build — kalau tidak, fokusProduk() tidak menemukan kubus');
ok(/if \(pidBaru !== S\.cariPid\)/.test(blokCari), 'perjalanan tidak diulang untuk barang yang sama');

console.log('=== sorot spesifik ===');
const blok = src.slice(src.indexOf('function sorotSpesifik('), src.indexOf('function redupkanLain('));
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
const blokRedup = src.slice(src.indexOf('function redupkanLain('), src.indexOf('/* sorot semua kubus satu produk'));
ok(/function redupkanLain\(terpilih\)/.test(src), 'ada redupkanLain()');
ok(/m === terpilih/.test(blokRedup), 'barang yang dicari sendiri tidak diredupkan');
ok(/m\.userData\.rak !== rakId \|\| m\.userData\.level !== lv/.test(blokRedup),
  'hanya meredupkan rak+level yang SAMA — kubus rak lain tidak ikut gelap');
ok(/mat\.opacity = 0\.30/.test(blokRedup), 'opasitas dikurangi');
ok(/mat\.transparent = true/.test(blokRedup), 'material dibuat tembus pandang dulu');
/* s reformer Reset WAJIB */
const blokClear = src.slice(src.indexOf('function clearSorot()'), src.indexOf('function posisiDunia('));
ok(/\(S\.pancaran \|\| \[\]\)\.forEach\(lepas\)/.test(blokClear),
  'pancaran & label ikut dilepas — kalau tidak, mereka menumpuk tiap ketikan');
ok(/mt\.opacity = 1;/.test(blokClear),
  'opasitas kubus dikembalikan — tanpa ini rak gelap permanen setelah mengetik');
ok(/mt\.emissive\.set\('#000000'\)/.test(blokClear), 'emissive dikembalikan');

console.log('=== highlight ===');
ok(/function highlight\(list, cariAktif\)/.test(src), 'highlight() menerima penanda asal');
ok(/cariAktif \? sorotSpesifik\(m\) : sorot\(m, '#ffcf33'\)/.test(src),
  'sorot spesifik hanya untuk pencarian; ketukan rak tetap kawat biasa');
ok(/highlight\(l, true\);/.test(src), 'pencarian memanggil highlight dengan penanda');
ok(/S\.bukaLv = null; perbaruiDetail\(\)/.test(src), 'tombol reset menutup level yang dibuka');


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

console.log(LOG.join('\n'));
if (errs.length) { console.log('\n\u274c GAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\n\u2705 SEMUA UJI LULUS');