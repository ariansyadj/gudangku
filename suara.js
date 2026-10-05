/* ============================================================
   gudangku/suara.js — Bunyi & Getar untuk konfirmasi
   - Getar  : pakai navigator.vibrate (iOS mendukung terbatas)
   - Bunyi  : dibangkitkan sendiri via Web Audio (tanpa file)
   ============================================================ */

const Suara = (() => {
  let audioCtx = null;
  let aktif = true;
  let getarAktif = true;
  let volume = 0.35;

  function simpanPreferensi() {
    try {
      localStorage.setItem('gk_suara', JSON.stringify({ aktif, getarAktif, volume }));
    } catch (e) {}
  }
  function muatPreferensi() {
    try {
      const s = localStorage.getItem('gk_suara');
      if (s) {
        const o = JSON.parse(s);
        if (o.aktif !== undefined) aktif = o.aktif;
        if (o.getarAktif !== undefined) getarAktif = o.getarAktif;
        if (o.volume !== undefined) volume = o.volume;
      }
    } catch (e) {}
  }
  muatPreferensi();

  /* AudioContext harus dibuat setelah interaksi user (aturan iOS) */
  function ctx() {
    if (!audioCtx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audioCtx = new AC();
      } catch (e) { return null; }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      try { audioCtx.resume(); } catch (e) {}
    }
    return audioCtx;
  }

  /* buka kunci audio setelah sentuhan pertama user */
  function bukaKunci() {
    const c = ctx();
    if (!c) return;
    if (c.state === 'suspended') {
      c.resume().catch(() => {});
    }
    // mainkan nada sangat pendek tak terdengar untuk membuka izin
    try {
      const o = c.createOscillator();
      const g = c.createGain();
      g.gain.value = 0.0001;
      o.connect(g); g.connect(c.destination);
      o.start(); o.stop(c.currentTime + 0.01);
    } catch (e) {}
  }

  /* nada tunggal */
  function nada(frekuensi, durasi, tunda, jenis) {
    const c = ctx();
    if (!c) return;
    const mulai = c.currentTime + (tunda || 0);
    try {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = jenis || 'sine';
      o.frequency.setValueAtTime(frekuensi, mulai);
      // amplop: naik cepat, turun halus
      g.gain.setValueAtTime(0, mulai);
      g.gain.linearRampToValueAtTime(volume, mulai + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, mulai + durasi);
      o.connect(g);
      g.connect(c.destination);
      o.start(mulai);
      o.stop(mulai + durasi + 0.02);
    } catch (e) {}
  }

  /* ==== pola bunyi ==== */
  const pola = {
    sukses:  () => { nada(880, 0.09, 0); nada(1320, 0.13, 0.08); },
    gagal:   () => { nada(200, 0.22, 0, 'square'); nada(150, 0.22, 0.10, 'square'); },
    peringatan: () => { nada(600, 0.12, 0, 'triangle'); nada(600, 0.12, 0.16, 'triangle'); },
    info:    () => { nada(660, 0.07, 0); },
    scan:    () => { nada(1400, 0.05, 0, 'sine'); nada(1800, 0.06, 0.045); },
    simpan:  () => { nada(700, 0.07, 0); nada(900, 0.07, 0.06); nada(1200, 0.10, 0.12); },
    hapus:   () => { nada(500, 0.09, 0, 'triangle'); nada(320, 0.14, 0.08, 'triangle'); },
    selisih: () => { nada(440, 0.12, 0, 'sawtooth'); nada(330, 0.16, 0.11, 'sawtooth'); },
  };

  /* getar */
  const getarPola = {
    sukses: [35],
    gagal: [90, 60, 90],
    peringatan: [40, 70, 40],
    info: [20],
    scan: [18],
    simpan: [30, 40, 30],
    hapus: [60],
    selisih: [50, 60, 50],
  };

  function bisaGetar() {
    return getarAktif && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  }

  /* ==== API utama ==== */
  function mainkan(jenis) {
    const j = jenis || 'info';
    if (getarAktif && bisaGetar()) {
      try { navigator.vibrate(getarPola[j] || [20]); } catch (e) {}
    }
    if (aktif && pola[j]) {
      try { pola[j](); } catch (e) {}
    }
  }

  function setAktif(v) { aktif = !!v; simpanPreferensi(); }
  function setGetar(v) { getarAktif = !!v; simpanPreferensi(); }
  function setVolume(v) { volume = Math.max(0, Math.min(1, Number(v) || 0)); simpanPreferensi(); }
  function uji() { bukaKunci(); mainkan('simpan'); }

  return {
    mainkan, uji, bukaKunci,
    setAktif, setGetar, setVolume,
    get aktif() { return aktif; },
    get getarAktif() { return getarAktif; },
    get volume() { return volume; },
    get bisaGetar() { return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'; }
  };
})();
