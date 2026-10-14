/* UJI KEPUTUSAN PENEMPATAN PAPAN RIWAYAT (fungsi murni di scene3d.js).
   Jalankan: node test-papan.js

   Logika ini sudah dua kali menyesatkan, jadi diuji terpisah dari scene:
     - ruang kiri & kanan dihitung TERPISAH (logo tidak selalu di tengah)
     - papan tidak boleh PERNAH menimpa logo
     - ruang legas -> samping logo; sempit -> dinding samping
*/
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const LOG = [];
const errs = [];
function ok(c, m) { LOG.push((c ? '  OK  ' : ' FAIL ') + m); if (!c) errs.push(m); return c; }

/* ---- ekstrak fungsi keputusanPapan langsung dari scene3d.js ---- */
const src = fs.readFileSync(path.join(__dirname, 'scene3d.js'), 'utf8');
const i = src.indexOf('function keputusanPapan(');
if (i < 0) { console.log('FAIL: keputusanPapan tidak ditemukan di scene3d.js'); process.exit(1); }
let j = src.indexOf('\n  }', i);
j = j < 0 ? src.length : j + 4;
const kode = src.slice(i, j);
const ctx = {};
vm.createContext(ctx);
vm.runInContext(kode + '\nglobalThis.KP = keputusanPapan;', ctx);
const KP = ctx.KP;

/* papan di samping logo TIDAK boleh menimpa papan logo */
function cekDenganLogo(r, cx) {
  if (r.mode !== 'samping-logo') return true;
  const L = cx - 3.15, Rr = cx + 3.15;
  return (r.xKiri + r.sisiPapan / 2) <= L && (r.xKanan - r.sisiPapan / 2) >= Rr;
}

/* ================= 1. RUANG LEBAR, LOGO DI TENGAH ================= */
{
  const r = KP({ cx: 0, batasKiri: -10.5, batasKanan: 10.5, panjangDinding: 8, zBelakang: -6 });
  ok(r.mode === 'samping-logo',
    'ruang legas & logo di tengah -> samping logo (' + r.mode + '; ' + r.alasan + ')');
  ok(!r.menimpaLogo, 'tidak ada penanda menimpa logo');
  ok(cekDenganLogo(r, 0), 'kedua papan benar-benar di luar papan logo');
  ok(r.sisiPapan <= 4.2, 'lebar papan dibatasi maksimum 4,2 (' + r.sisiPapan.toFixed(2) + ')');
  ok(r.sisiPapan >= 1.5, 'lebar papan tetap terbaca (' + r.sisiPapan.toFixed(2) + ')');
}

/* ================= 2. RUANG LEBAR TAPI LOGO TIDAK DI TENGAH =================
   Ini kasus yang DULU gagal: rumus lama memakai (lebar/2) sehingga ruang
   kosong di satu sisi ikut terhitung dua kali, dan sisi yang sempit papan
   justru jatuh ke dinding samping padahal masih muat di samping logo. */
{
  const r = KP({ cx: -3, batasKiri: -10.5, batasKanan: 10.5, panjangDinding: 8, zBelakang: -6 });
  ok(r.mode === 'samping-logo',
    'logo tak di tengah tapi dua sisi legas -> tetap samping logo (' + r.mode + ')');
  ok(cekDenganLogo(r, -3), 'papan kiri & kanan tidak menimpa logo yang off-center');
  ok(Math.abs(r.ruangKiri - r.ruangKanan) > 0.5,
    'ruang kiri & kanan dihitung TERPISAH (' + r.ruangKiri.toFixed(2) + ' vs ' + r.ruangKanan.toFixed(2) + ')');
}

/* ================= 3. HANYA SATU SISI YANG LEGAS ================= */
{
  /* cx HARUS dekat batas KIRI supaya ruang di sisi kiri sempit. (Dulu test
     memakai cx: 7 yang justru membuat ruang kiri legas — skenario tidak
     fulfill, persis kelas kesalahan yang berulang di sesi ini.) */
  const r = KP({ cx: -7, batasKiri: -10.5, batasKanan: 10.5, panjangDinding: 8, zBelakang: -6 });
  ok(r.ruangKiri < 1.5, 'ruang kiri memang sempit (' + r.ruangKiri.toFixed(2) + ')');
  ok(r.mode === 'dinding-samping',
    'salah satu sisi sempit -> pindah dinding samping (' + r.mode + ')');
  ok(/sisi/.test(r.alasan), 'alasannya jelas: ' + r.alasan);
}

/* ================= 4. RUANG SANGAT SEMPIT ================= */
{
  const r = KP({ cx: 0, batasKiri: -4, batasKanan: 4, panjangDinding: 4, zBelakang: -3 });
  ok(r.mode === 'dinding-samping', 'ruang sempit total -> dinding samping');
  ok(r.sisiPapan <= 3.4, 'lebar papan mode dinding samping dibatasi 3,4 (' + r.sisiPapan.toFixed(2) + ')');
}

/* ================= 5. TEPAT DI BATAS ================= */
{
  /* batasKiri yang dipakai fungsi SUDAH final (R.kiri + 0.3), jadi jangan
     menambah 0,3 lagi di sini — kalau tidak ruang yang diuji bukan 1,5. */
  const sisiLogo = 3.15, batasKiri = -10;
  const cx = batasKiri + sisiLogo + 0.35 + 1.5;
  const r = KP({ cx: cx, batasKiri: batasKiri, batasKanan: 20, panjangDinding: 8, zBelakang: -6 });
  ok(Math.abs(r.ruangKiri - 1.5) < 0.001, 'ruang kiri tepat 1,5 (' + r.ruangKiri.toFixed(3) + ')');
  ok(r.mode === 'samping-logo', 'ruang tepat 1,5 masih dianggap muat (' + r.mode + ')');

  const cx2 = batasKiri + sisiLogo + 0.35 + 1.49;
  const r2 = KP({ cx: cx2, batasKiri: batasKiri, batasKanan: 20, panjangDinding: 8, zBelakang: -6 });
  ok(r2.mode === 'dinding-samping', 'ruang 1,49 sudah tidak muat (' + r2.mode + ')');
}

/* ================= 6. SWEEP: TIDAK PERNAH MENIMPA LOGO =================
  Langkah sapuan HARUS KECIL (0,1 x 0,3). Dengan langkah 0,5 yang dulu dipakai,
   sweep TIDAK PERNAH menyentuh kasus tepi pelampung — board muat pas-pasan di
   batas dinding lalu mode-nya berubah ke dinding samping. Verse tanpa
   SELISIH_AMAN gagal di 246 dari 30.324 kombinasi pada langkah ini. */
{
  let salah = 0, total = 0;
  const contoh = [];
  for (let cx = -18; cx <= 18; cx += 0.1) {
    for (let lebar = 5; lebar <= 30; lebar += 0.3) {
      total++;
      const r = KP({
        cx: cx, batasKiri: -lebar / 2, batasKanan: lebar / 2,
        panjangDinding: 8, zBelakang: -6
      });
      if (!cekDenganLogo(r, cx)) {
        salah++;
        if (contoh.length < 3) contoh.push({ cx: cx, lebar: lebar, mode: r.mode });
      }
    }
  }
  ok(salah === 0,
    'SWEEP: papan tidak pernah menimpa logo di ' + total + ' kombinasi (' + salah +
    ' salah' + (contoh.length ? ', contoh: ' + JSON.stringify(contoh) : '') + ')');

  /* Bila dua sisi memang cukup, mode WAJIB samping logo — inilah gejala yang
     dilaporkan user ("dinding lebar tapi papan malah di sudut samping"). */
  let salahMode = 0; const contohMode = [];
  for (let cx = -18; cx <= 18; cx += 0.1) {
    for (let lebar = 5; lebar <= 30; lebar += 0.3) {
      const r = KP({
        cx: cx, batasKiri: -lebar / 2, batasKanan: lebar / 2,
        panjangDinding: 8, zBelakang: -6
      });
      const cukup = r.ruangKiri >= 1.5 && r.ruangKanan >= 1.5;
      if (cukup && r.mode !== 'samping-logo') {
        salahMode++;
        if (contohMode.length < 3) {
          contohMode.push({ cx: cx, lebar: lebar, kiri: +r.ruangKiri.toFixed(2), kanan: +r.ruangKanan.toFixed(2), mode: r.mode });
        }
      }
    }
  }
  ok(salahMode === 0,
    'SWEEP: dua sisi cukup → WAJIB samping logo (' + salahMode + ' salah' +
    (contohMode.length ? ', contoh: ' + JSON.stringify(contohMode) : '') + ')');
}

/* ================= 7. PANEL DINDING SAMPING TIDAK KELUAR RUANGAN ================= */
{
  let keluar = 0, total = 0;
  for (let d = 3; d <= 40; d += 0.5) {
    total++;
    const r = KP({ cx: 0, batasKiri: -4, batasKanan: 4, panjangDinding: d, zBelakang: -d / 2 });
    if (r.mode === 'dinding-samping' && r.sisiPapan > d + 0.001) keluar++;
  }
  ok(keluar === 0,
    'papan dinding samping tidak pernah lebih panjang dari dinding (' + keluar + '/' + total + ')');
}

console.log(LOG.join('\n'));
if (errs.length) { console.log('\n\u274c GAGAL ' + errs.length + ':\n- ' + errs.join('\n- ')); process.exit(1); }
console.log('\n\u2705 SEMUA UJI LULUS');