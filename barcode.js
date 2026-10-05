/* ============================================================
   gudangku/barcode.js — Pembuat barcode Code128 (tanpa pustaka luar)

   Code128 dipilih karena:
   - bisa memuat angka, huruf, dan tanda baca
   - discan semua alat pemindai barcode di pasaran
   - cukup padat untuk label kecil

   Hasil: data URL PNG/atau langsung <canvas>.
   ============================================================ */

const Barcode = (() => {

  /* --- Tabel pola Code128 (107 simbol) ---
     Setiap entri = 6 angka lebar batang/spasi bergantian,
     dimulai dari batang. Index 0..106. */
  const P = [
    '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
    '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
    '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
    '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
    '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
    '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
    '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
    '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
    '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
    '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
    '114131','311141','411131','211412','211214','211232','2331112'
  ];

  const START_B = 104;   // mulai dari Set B (huruf & angka)
  const STOP = 106;

  /* hitung nilai tiap karakter dalam Code128 Set B */
  function nilaiSetB(ch) {
    const c = ch.charCodeAt(0);
    if (c >= 32 && c <= 127) return c - 32;
    return null;
  }

  /* bangun deret lebar batang/spasi */
  function polaCode128(teks) {
    const t = String(teks);
    if (!t) throw new Error('Teks barcode kosong');

    const nilai = [START_B];
    for (const ch of t) {
      const v = nilaiSetB(ch);
      if (v === null) throw new Error(`Karakter "${ch}" tidak didukung Code128 Set B`);
      nilai.push(v);
    }

    // checksum: (start + Σ nilai[i] * i) mod 103
    let jumlah = nilai[0];
    for (let i = 1; i < nilai.length; i++) jumlah += nilai[i] * i;
    nilai.push(jumlah % 103);
    nilai.push(STOP);

    return nilai.map(v => P[v]).join('');
  }

  /* --- Gambar ke canvas ---
     opts: { tinggi, lebarModul, tampilTeks, margin } */
  function gambar(canvas, teks, opts = {}) {
    const tinggi = opts.tinggi || 70;
    const modul = opts.lebarModul || 2;
    const margin = opts.margin != null ? opts.margin : 10;
    const tampilTeks = opts.tampilTeks !== false;

    const pola = polaCode128(teks);
    let totalModul = 0;
    for (const d of pola) totalModul += Number(d);

    const lebar = totalModul * modul + margin * 2;
    const tinggiTotal = tinggi + (tampilTeks ? 16 : 0) + margin * 2;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = lebar * dpr;
    canvas.height = tinggiTotal * dpr;
    canvas.style.width = lebar + 'px';
    canvas.style.height = tinggiTotal + 'px';

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, lebar, tinggiTotal);

    // gambar batang
    let x = margin;
    ctx.fillStyle = '#000';
    for (let i = 0; i < pola.length; i++) {
      const w = Number(pola[i]) * modul;
      if (i % 2 === 0) ctx.fillRect(x, margin, w, tinggi);   // batang
      x += w;                                                // spasi dilewati
    }

    if (tampilTeks) {
      ctx.fillStyle = '#000';
      ctx.font = '12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(teks, lebar / 2, margin + tinggi + 13);
    }
    return { lebar, tinggi: tinggiTotal };
  }

  /* --- Hasil sebagai data URL PNG --- */
  function dataURL(teks, opts = {}) {
    const c = document.createElement('canvas');
    gambar(c, teks, opts);
    return c.toDataURL('image/png');
  }

  /* --- Hasil sebagai SVG (lebih tajam untuk cetak) --- */
  function svg(teks, opts = {}) {
    const tinggi = opts.tinggi || 70;
    const modul = opts.lebarModul || 2;
    const margin = opts.margin != null ? opts.margin : 10;
    const tampilTeks = opts.tampilTeks !== false;

    const pola = polaCode128(teks);
    let totalModul = 0;
    for (const d of pola) totalModul += Number(d);
    const lebar = totalModul * modul + margin * 2;
    const tinggiTotal = tinggi + (tampilTeks ? 16 : 0) + margin * 2;

    let batang = '';
    let x = margin;
    for (let i = 0; i < pola.length; i++) {
      const w = Number(pola[i]) * modul;
      if (i % 2 === 0) {
        batang += `<rect x="${x}" y="${margin}" width="${w}" height="${tinggi}" fill="#000"/>`;
      }
      x += w;
    }
    const teksSvg = tampilTeks
      ? `<text x="${lebar / 2}" y="${margin + tinggi + 13}" font-family="monospace" font-size="12" text-anchor="middle" fill="#000">${escXml(teks)}</text>`
      : '';

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${lebar}" height="${tinggiTotal}" viewBox="0 0 ${lebar} ${tinggiTotal}">` +
           `<rect width="${lebar}" height="${tinggiTotal}" fill="#fff"/>${batang}${teksSvg}</svg>`;
  }

  function escXml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  /* --- Validasi cepat: bisa dibuat atau tidak --- */
  function bisa(teks) {
    try { polaCode128(teks); return true; } catch (e) { return false; }
  }

  return { gambar, dataURL, svg, bisa, polaCode128, SUMBER: ['internal', 'supplier', 'kemasan', 'lain'] };
})();