/* ============================================================
   gudangku/xlsx.js — Pembuat file Excel (.xlsx) asli
   Tanpa pustaka luar. XLSX = arsip ZIP berisi XML.

   Pendekatan: ZIP "stored" (tanpa kompresi) — cukup untuk
   file kecil, dan bisa ditulis manual tanpa zlib.

   Hasilnya file .xlsx standar yang dibuka Excel, Numbers,
   dan Google Sheets tanpa peringatan.
   ============================================================ */

const XLSX = (() => {

  /* ---- CRC32 (wajib untuk ZIP) ---- */
  let tabelCRC = null;
  function buatTabelCRC() {
    tabelCRC = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      tabelCRC[n] = c >>> 0;
    }
  }
  function crc32(bytes) {
    if (!tabelCRC) buatTabelCRC();
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = tabelCRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function strKeBytes(str) {
    // UTF-8 encode
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 128) out.push(c);
      else if (c < 2048) { out.push(192 | (c >> 6), 128 | (c & 63)); }
      else if (c < 0xD800 || c >= 0xE000) { out.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63)); }
      else {
        i++;
        c = 0x10000 + (((c & 0x3FF) << 10) | (str.charCodeAt(i) & 0x3FF));
        out.push(240 | (c >> 18), 128 | ((c >> 12) & 63), 128 | ((c >> 6) & 63), 128 | (c & 63));
      }
    }
    return new Uint8Array(out);
  }

  function tulisU16(arr, v) { arr.push(v & 0xFF, (v >> 8) & 0xFF); }
  function tulisU32(arr, v) { arr.push(v & 0xFF, (v >> 8) & 0xFF, (v >> 16) & 0xFF, (v >> 24) & 0xFF); }

  /* ---- Bangun ZIP (stored, tanpa kompresi) ---- */
  function buatZip(berkas) {
    // berkas: [{nama, isi(string)}]
    const lokal = [];
    const pusat = [];
    let offset = 0;

    berkas.forEach(f => {
      const namaBytes = strKeBytes(f.nama);
      const isiBytes = strKeBytes(f.isi);
      const crc = crc32(isiBytes);

      // === header lokal ===
      const h = [];
      tulisU32(h, 0x04034b50);       // signature
      tulisU16(h, 20);               // versi
      tulisU16(h, 0);                // flag
      tulisU16(h, 0);                // metode: 0 = stored
      tulisU16(h, 0);                // waktu
      tulisU16(h, 0);                // tanggal
      tulisU32(h, crc);
      tulisU32(h, isiBytes.length);  // ukuran terkompresi
      tulisU32(h, isiBytes.length);  // ukuran asli
      tulisU16(h, namaBytes.length);
      tulisU16(h, 0);                // extra
      const headBytes = new Uint8Array(h);

      // catat untuk central directory
      pusat.push({ nama: namaBytes, crc, ukuran: isiBytes.length, offset });

      lokal.push(headBytes, namaBytes, isiBytes);
      offset += headBytes.length + namaBytes.length + isiBytes.length;
    });

    const ukuranLokal = offset;

    // === central directory ===
    const cd = [];
    pusat.forEach(p => {
      const h = [];
      tulisU32(h, 0x02014b50);
      tulisU16(h, 20); tulisU16(h, 20);
      tulisU16(h, 0); tulisU16(h, 0);
      tulisU16(h, 0); tulisU16(h, 0);
      tulisU32(h, p.crc);
      tulisU32(h, p.ukuran); tulisU32(h, p.ukuran);
      tulisU16(h, p.nama.length);
      tulisU16(h, 0); tulisU16(h, 0);
      tulisU16(h, 0); tulisU16(h, 0);
      tulisU32(h, 0);
      tulisU32(h, p.offset);
      cd.push(new Uint8Array(h), p.nama);
    });

    let ukuranCD = 0;
    cd.forEach(x => ukuranCD += x.length);

    // === end of central directory ===
    const eocd = [];
    tulisU32(eocd, 0x06054b50);
    tulisU16(eocd, 0); tulisU16(eocd, 0);
    tulisU16(eocd, pusat.length); tulisU16(eocd, pusat.length);
    tulisU32(eocd, ukuranCD);
    tulisU32(eocd, ukuranLokal);
    tulisU16(eocd, 0);

    // gabung
    const semua = [...lokal, ...cd, new Uint8Array(eocd)];
    let total = 0;
    semua.forEach(x => total += x.length);
    const hasil = new Uint8Array(total);
    let pos = 0;
    semua.forEach(x => { hasil.set(x, pos); pos += x.length; });
    return hasil;
  }

  /* ---- XML helper ---- */
  function xs(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }
  function kolomHuruf(n) {
    // 0 -> A, 25 -> Z, 26 -> AA
    let s = '';
    n++;
    while (n > 0) {
      const m = (n - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  /* ---- Bangun XLSX ---- */
  function buat(namaSheet, baris, opts) {
    const o = opts || {};
    const gayaZona = o.gayaZona || 1;   // index style untuk ZONA
    const gayaRak = o.gayaRak || 2;
    const gayaTotal = o.gayaTotal || 3;
    const gayaKepala = o.gayaKepala || 4;

    let sheetRows = '';
    let barisKe = 0;
    baris.forEach(r => {
      barisKe++;
      if (!r || !r.length) { sheetRows += '<row/>'; return; }
      const tingkat = String(r[0] || '');
      let sIdx = 0;
      if (tingkat === 'ZONA') sIdx = gayaZona;
      else if (tingkat === '  RAK' || tingkat === 'RAK') sIdx = gayaRak;
      else if (tingkat === 'TOTAL' || tingkat === 'LAPORAN ISI RAK — BERSARANG') sIdx = gayaTotal;
      else if (tingkat === 'Tingkat') sIdx = gayaKepala;

      sheetRows += '<row>';
      r.forEach((v, ci) => {
        const angka = typeof v === 'number';
        const ref = kolomHuruf(ci) + barisKe;   // contoh: A1, B1
        sheetRows += `<c r="${ref}" t="${angka ? 'n' : 'inlineStr'}"` +
          (sIdx ? ` s="${sIdx}"` : '') + '>';
        if (angka) sheetRows += `<v>${v}</v>`;
        else sheetRows += `<is><t xml:space="preserve">${xs(v)}</t></is>`;
        sheetRows += '</c>';
      });
      sheetRows += '</row>';
    });

    // lebar kolom
    const lebar = [14, 16, 14, 34, 16, 7, 8, 8, 10];
    let cols = '<cols>';
    lebar.forEach((w, i) => {
      cols += `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`;
    });
    cols += '</cols>';

    const berkas = [
      {
        nama: '[Content_Types].xml',
        isi: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
          '<Default Extension="xml" ContentType="application/xml"/>' +
          '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
          '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
          '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
          '</Types>'
      },
      {
        nama: '_rels/.rels',
        isi: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
          '</Relationships>'
      },
      {
        nama: 'xl/workbook.xml',
        isi: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
          'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
          '<sheets><sheet name="' + xs(namaSheet.slice(0, 31)) + '" sheetId="1" r:id="rId1"/></sheets>' +
          '</workbook>'
      },
      {
        nama: 'xl/_rels/workbook.xml.rels',
        isi: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
          '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
          '</Relationships>'
      },
      {
        nama: 'xl/styles.xml',
        isi: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
          '<fonts count="4">' +
            '<font><sz val="11"/><name val="Calibri"/></font>' +
            '<font><b/><sz val="11"/><color rgb="FF1B4B8F"/><name val="Calibri"/></font>' +
            '<font><b/><sz val="11"/><name val="Calibri"/></font>' +
            '<font><b/><sz val="11"/><color rgb="FF15803D"/><name val="Calibri"/></font>' +
          '</fonts>' +
          '<fills count="5">' +
            '<fill><patternFill patternType="none"/></fill>' +
            '<fill><patternFill patternType="gray125"/></fill>' +
            '<fill><patternFill patternType="solid"><fgColor rgb="FFE8F0FC"/></patternFill></fill>' +
            '<fill><patternFill patternType="solid"><fgColor rgb="FFF4F7FB"/></patternFill></fill>' +
            '<fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill>' +
          '</fills>' +
          '<borders count="1"><border/></borders>' +
          '<cellStyleXfs count="1"><xf/></cellStyleXfs>' +
          '<cellXfs count="5">' +
            '<xf/>' +
            '<xf fontId="1" fillId="2" applyFont="1" applyFill="1"/>' +
            '<xf fontId="2" fillId="3" applyFont="1" applyFill="1"/>' +
            '<xf fontId="3" fillId="4" applyFont="1" applyFill="1"/>' +
            '<xf fontId="2" applyFont="1"/>' +
          '</cellXfs>' +
          '</styleSheet>'
      },
      {
        nama: 'xl/worksheets/sheet1.xml',
        isi: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
          '<sheetFormatPr defaultRowHeight="15"/>' +
          cols +
          '<sheetData>' + sheetRows + '</sheetData>' +
          '</worksheet>'
      }
    ];

    return buatZip(berkas);
  }

  /* ---- Unduh ---- */
  function unduh(namaFile, namaSheet, baris, opts) {
    const bytes = buat(namaSheet, baris, opts);
    const blob = new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = namaFile;
    a.click();
    return bytes.length;
  }

  return { buat, unduh, crc32, buatZip };
})();
