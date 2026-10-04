/* ============================================================
   gudangku/qr.js — Pembuat QR Code asli (tanpa pustaka luar)
   Implementasi QR versi 2 (25x25), mode byte, EC level L
   Cukup untuk teks pendek seperti "KWSN-B-B1".
   ============================================================ */

const QR = (() => {
  // --- Tabel QR versi 2, EC level L ---
  // total codeword = 44, data = 34, EC = 10
  const V = 2;
  const SIZE = 25;              // 21 + 4*(V-1)
  const DATA_CW = 34;
  const EC_CW = 10;

  // --- Galois Field untuk Reed-Solomon ---
  const EXP = new Array(512);
  const LOG = new Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  // --- Generator polinomial untuk EC ---
  function genPoly(n) {
    let g = [1];
    for (let i = 0; i < n; i++) {
      const ng = new Array(g.length + 1).fill(0);
      for (let j = 0; j < g.length; j++) {
        ng[j] ^= gfMul(g[j], 1);
        ng[j + 1] ^= gfMul(g[j], EXP[i]);
      }
      g = ng;
    }
    return g;
  }

  function rsEncode(data, ecLen) {
    const g = genPoly(ecLen);
    const res = new Array(ecLen).fill(0);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      res.shift();
      res.push(0);
      if (factor !== 0) {
        for (let j = 0; j < ecLen; j++) {
          res[j] ^= gfMul(g[j + 1], factor);
        }
      }
    }
    return res;
  }

  // --- Mode byte encoding ---
  function encodeData(text) {
    const bytes = [];
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      if (c < 128) bytes.push(c);
      else if (c < 2048) { bytes.push(192 | (c >> 6), 128 | (c & 63)); }
      else { bytes.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63)); }
    }
    const bits = [];
    const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };

    push(0b0100, 4);              // mode byte
    push(bytes.length, 8);        // panjang (8 bit untuk v1-9)
    bytes.forEach(b => push(b, 8));

    // terminator
    const maxBits = DATA_CW * 8;
    for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const cw = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      cw.push(b);
    }
    // padding
    const PAD = [0xEC, 0x11];
    let pi = 0;
    while (cw.length < DATA_CW) { cw.push(PAD[pi % 2]); pi++; }
    return cw;
  }

  // --- Matriks QR ---
  function buatMatriks(text) {
    const data = encodeData(text.slice(0, 30));
    const ec = rsEncode(data, EC_CW);
    const all = data.concat(ec);

    // matriks + masker reserved
    const m = Array.from({ length: SIZE }, () => new Array(SIZE).fill(null));
    const reserved = Array.from({ length: SIZE }, () => new Array(SIZE).fill(false));

    // finder pattern
    function finder(r0, c0) {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const rr = r0 + r, cc = c0 + c;
          if (rr < 0 || rr >= SIZE || cc < 0 || cc >= SIZE) continue;
          const dalam = (r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
                        (c >= 0 && c <= 6 && (r === 0 || r === 6)) ||
                        (r >= 2 && r <= 4 && c >= 2 && c <= 4);
          m[rr][cc] = dalam ? 1 : 0;
          reserved[rr][cc] = true;
        }
      }
    }
    finder(0, 0); finder(0, SIZE - 7); finder(SIZE - 7, 0);

    // timing pattern
    for (let i = 8; i < SIZE - 8; i++) {
      m[6][i] = i % 2 === 0 ? 1 : 0; reserved[6][i] = true;
      m[i][6] = i % 2 === 0 ? 1 : 0; reserved[i][6] = true;
    }

    // alignment pattern (versi 2: tunggal di (18,18))
    const AL = 18;
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        const rr = AL + r, cc = AL + c;
        const dalam = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
        m[rr][cc] = dalam ? 1 : 0;
        reserved[rr][cc] = true;
      }
    }

    // format info area (reserved)
    for (let i = 0; i < 9; i++) {
      if (!reserved[8][i]) { reserved[8][i] = true; m[8][i] = 0; }
      if (!reserved[i][8]) { reserved[i][8] = true; m[i][8] = 0; }
    }
    for (let i = 0; i < 8; i++) {
      if (!reserved[8][SIZE - 1 - i]) { reserved[8][SIZE - 1 - i] = true; m[8][SIZE - 1 - i] = 0; }
      if (!reserved[SIZE - 1 - i][8]) { reserved[SIZE - 1 - i][8] = true; m[SIZE - 1 - i][8] = 0; }
    }
    m[SIZE - 8][8] = 1; reserved[SIZE - 8][8] = true; // dark module

    // place data bits (zigzag dari kanan bawah)
    const bits = [];
    all.forEach(b => { for (let i = 7; i >= 0; i--) bits.push((b >> i) & 1); });

    let bi = 0, naik = true;
    for (let col = SIZE - 1; col > 0; col -= 2) {
      if (col === 6) col--;   // lewati kolom timing
      for (let k = 0; k < SIZE; k++) {
        const row = naik ? SIZE - 1 - k : k;
        for (let c = 0; c < 2; c++) {
          const cc = col - c;
          if (reserved[row][cc]) continue;
          m[row][cc] = bi < bits.length ? bits[bi++] : 0;
        }
      }
      naik = !naik;
    }

    // mask 0: (row + col) % 2 === 0
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (!reserved[r][c] && ((r + c) % 2 === 0)) m[r][c] ^= 1;
      }
    }

    // format info: EC level L (01) + mask 0 → 111011111000100
    const fmt = '111011111000100'.split('').map(Number);
    // salinan 1
    const pos1 = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
    pos1.forEach((p, i) => { m[p[0]][p[1]] = fmt[14 - i]; });
    // salinan 2
    const pos2 = [[SIZE-1,8],[SIZE-2,8],[SIZE-3,8],[SIZE-4,8],[SIZE-5,8],[SIZE-6,8],[SIZE-7,8],
                  [8,SIZE-8],[8,SIZE-7],[8,SIZE-6],[8,SIZE-5],[8,SIZE-4],[8,SIZE-3],[8,SIZE-2],[8,SIZE-1]];
    pos2.forEach((p, i) => { m[p[0]][p[1]] = fmt[i]; });

    return m;
  }

  /* gambar ke elemen (SVG, tajam di semua ukuran) */
  function gambar(el, teks, ukuran) {
    const m = buatMatriks(teks);
    const n = m.length;
    const px = ukuran || 200;
    let path = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (m[r][c]) path += `M${c} ${r}h1v1h-1z`;
      }
    }
    el.innerHTML = `<svg width="${px}" height="${px}" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges">
      <rect width="${n}" height="${n}" fill="#fff"/>
      <path d="${path}" fill="#000"/>
    </svg>`;
  }

  /* data URL untuk cetak / unduh */
  function dataURL(teks, ukuran) {
    const m = buatMatriks(teks);
    const n = m.length, px = ukuran || 200;
    const cv = document.createElement('canvas');
    cv.width = cv.height = n;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, n, n);
    ctx.fillStyle = '#000';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (m[r][c]) ctx.fillRect(c, r, 1, 1);
    const kecil = cv.toDataURL();
    const cv2 = document.createElement('canvas');
    cv2.width = cv2.height = px;
    const ctx2 = cv2.getContext('2d');
    ctx2.imageSmoothingEnabled = false;
    const img = new Image();
    ctx2.fillStyle = '#fff'; ctx2.fillRect(0, 0, px, px);
    // gambar langsung blok per blok supaya tajam
    const skala = px / n;
    ctx2.fillStyle = '#000';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (m[r][c]) ctx2.fillRect(c * skala, r * skala, skala, skala);
    return cv2.toDataURL();
  }

  return { buatMatriks, gambar, dataURL };
})();
