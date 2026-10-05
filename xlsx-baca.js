/* ============================================================
   gudangku/xlsx-baca.js — Pembaca file Excel (.xlsx) & CSV
   Tanpa pustaka luar. XLSX = arsip ZIP berisi XML.

   Dipakai untuk "Impor dari File" — pilih file CSV atau XLSX
   langsung, tidak perlu paste teks lagi.

   Butuh DecompressionStream('deflate-raw') untuk XLSX.
   Safari 16.4+ / iOS 16.4+ sudah mendukung.
   ============================================================ */

const XLSXBaca = (() => {

  /* ---------- 1. BACA CSV ---------- */
  function dariCSV(teks) {
    return String(teks).replace(/^\uFEFF/, ''); // buang BOM
  }

  /* ---------- 2. UNZIP (baca ZIP dari XLSX) ---------- */
  async function unzip(arrayBuffer) {
    const dv = new DataView(arrayBuffer);
    const u8 = new Uint8Array(arrayBuffer);
    const berkas = {};

    // cari End of Central Directory (EOCD)
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('Bukan file XLSX yang sah (EOCD tidak ditemukan)');

    const jmlEntri = dv.getUint16(eocd + 10, true);
    let off = dv.getUint32(eocd + 16, true);

    for (let n = 0; n < jmlEntri; n++) {
      if (dv.getUint32(off, true) !== 0x02014b50) break;
      const metode = dv.getUint16(off + 10, true);
      const ukuranKomp = dv.getUint32(off + 20, true);
      const ukuranAsli = dv.getUint32(off + 24, true);
      const namaPanjang = dv.getUint16(off + 28, true);
      const extraPanjang = dv.getUint16(off + 30, true);
      const komentarPanjang = dv.getUint16(off + 32, true);
      const offsetLokal = dv.getUint32(off + 42, true);

      const nama = new TextDecoder('utf-8')
        .decode(u8.subarray(off + 46, off + 46 + namaPanjang));

      // masuk ke local file header
      const lo = offsetLokal;
      const lNamaPanjang = dv.getUint16(lo + 26, true);
      const lExtraPanjang = dv.getUint16(lo + 28, true);
      const dataMulai = lo + 30 + lNamaPanjang + lExtraPanjang;

      const dataKomp = u8.subarray(dataMulai, dataMulai + ukuranKomp);

      if (metode === 0) {
        // stored
        berkas[nama] = new TextDecoder('utf-8').decode(dataKomp);
      } else if (metode === 8) {
        // deflate — pakai DecompressionStream
        const ds = new DecompressionStream('deflate-raw');
        const stream = new Blob([dataKomp]).stream().pipeThrough(ds);
        const buf = await new Response(stream).arrayBuffer();
        berkas[nama] = new TextDecoder('utf-8').decode(buf);
      } else {
        throw new Error('Metode kompresi ZIP tidak didukung: ' + metode);
      }

      off += 46 + namaPanjang + extraPanjang + komentarPanjang;
    }
    return berkas;
  }

  /* ---------- 3. BACA XLSX -> baris ---------- */
  async function dariXLSX(arrayBuffer) {
    const berkas = await unzip(arrayBuffer);

    // shared strings
    const shared = [];
    const ssXml = berkas['xl/sharedStrings.xml'];
    if (ssXml) {
      const items = ssXml.match(/<si>[\s\S]*?<\/si>/g) || [];
      items.forEach(si => {
        // gabungkan semua <t> di dalam <si> (bisa ada <r> berlapis)
        const ts = si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || [];
        const teks = ts.map(t => dekodeXml(t.replace(/<[^>]*>/g, ''))).join('');
        shared.push(teks);
      });
    }

    // ambil sheet pertama yang bukan "Ringkasan"-nya Excel sendiri
    let sheetNama = Object.keys(berkas)
      .filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k))
      .sort((a, b) => {
        const na = parseInt(a.match(/sheet(\d+)/)[1], 10);
        const nb = parseInt(b.match(/sheet(\d+)/)[1], 10);
        return na - nb;
      })[0];
    if (!sheetNama) throw new Error('Tidak ada worksheet di dalam file');
    const sheetXml = berkas[sheetNama];

    const baris = [];
    const rows = sheetXml.match(/<row[^>]*>[\s\S]*?<\/row>/g) || [];
    rows.forEach(rowXml => {
      const sel = [];
      const cells = rowXml.match(/<c[^>]*\/>|<c[^>]*>[\s\S]*?<\/c>/g) || [];
      cells.forEach(cXml => {
        const mRef = cXml.match(/r="([A-Z]+)\d+"/);
        const mTipe = cXml.match(/t="([^"]+)"/);
        const mStyle = cXml.match(/s="(\d+)"/);
        let idx = sel.length;
        if (mRef) idx = kolomKeAngka(mRef[1]);

        let nilai = '';
        if (mTipe && mTipe[1] === 'inlineStr') {
          const m = cXml.match(/<t[^>]*>([\s\S]*?)<\/t>/);
          nilai = m ? dekodeXml(m[1]) : '';
        } else {
          const mV = cXml.match(/<v>([\s\S]*?)<\/v>/);
          const v = mV ? mV[1] : '';
          if (mTipe && mTipe[1] === 's') nilai = shared[parseInt(v, 10)] ?? '';
          else if (mTipe && mTipe[1] === 'b') nilai = v === '1' ? 'TRUE' : 'FALSE';
          else nilai = v;
        }
        while (sel.length < idx) sel.push('');
        sel[idx] = String(nilai);
      });
      // abaikan baris kosong total
      if (sel.some(x => String(x).trim() !== '')) baris.push(sel);
    });
    return baris;
  }

  function kolomKeAngka(huruf) {
    let n = 0;
    for (let i = 0; i < huruf.length; i++) n = n * 26 + (huruf.charCodeAt(i) - 64);
    return n - 1;
  }

  function dekodeXml(s) {
    return String(s)
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d))
      .replace(/&amp;/g, '&');
  }

  /* ---------- 4. XLSX/XLS LAIN (format lama .xls) ---------- */
  function adalahXlsLama(nama) {
    return /\.xls$/i.test(nama) && !/\.xlsx$/i.test(nama);
  }

  /* ---------- 5. API UTAMA ---------- */
  /* Baca File object -> { teks, baris } */
  async function bacaFile(file) {
    const nama = file.name || '';
    const ext = (nama.match(/\.([a-z0-9]+)$/i) || [, ''])[1].toLowerCase();

    if (ext === 'xlsx') {
      const buf = await file.arrayBuffer();
      const baris = await dariXLSX(buf);
      // ubah jadi teks ber-TAB supaya masuk ke pipeline pecahTeks
      const teks = baris.map(r => r.join('\t')).join('\n');
      return { teks, baris, jenis: 'xlsx', nama };
    }

    if (ext === 'csv' || ext === 'txt' || ext === '' || ext === 'tsv') {
      const buf = await file.arrayBuffer();
      // deteksi encoding: UTF-8 dulu; kalau ada karakter rusak, coba windows-1252
      let teks = new TextDecoder('utf-8').decode(buf);
      if (teks.includes('\uFFFD')) {
        try { teks = new TextDecoder('windows-1252').decode(buf); } catch (e) {}
      }
      return { teks: dariCSV(teks), baris: null, jenis: 'csv', nama };
    }

    if (adalahXlsLama(nama)) {
      throw new Error('Format .xls (Excel lama) belum didukung. ' +
                      'Buka di Excel lalu Simpan Sebagai → .xlsx atau .csv.');
    }

    throw new Error('Jenis file tidak dikenal: .' + ext);
  }

  return { bacaFile, dariXLSX, unzip };
})();