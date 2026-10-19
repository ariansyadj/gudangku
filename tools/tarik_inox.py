#!/usr/bin/env python3
"""Robot iNOX -> GudangKu (lokal, dry-run default).

Bandingkan stok iNOX (CSV) vs stok_sistem di Supabase.
Kalau iNOX lebih sedikit = ada penjualan, cetak selisih.
Pakai --apply untuk benar-benar update Supabase.
"""
import csv
import json
import os
import sys
import urllib.request
import urllib.error

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_KEY", "")
LOKASI_ID = os.environ.get("LOKASI_ID", "")


def supa_get(path, params=""):
    url = f"{SUPABASE_URL}/rest/v1/{path}"
    if params:
        url += "?" + params
    req = urllib.request.Request(url)
    req.add_header("apikey", SUPABASE_KEY)
    req.add_header("Authorization", f"Bearer {SUPABASE_KEY}")
    req.add_header("Accept", "application/json")
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode())


def supa_patch(row_id, data):
    url = f"{SUPABASE_URL}/rest/v1/gk_rows?id=eq.{row_id}"
    body = json.dumps({"data": data}).encode()
    req = urllib.request.Request(url, data=body, method="PATCH")
    req.add_header("apikey", SUPABASE_KEY)
    req.add_header("Authorization", f"Bearer {SUPABASE_KEY}")
    req.add_header("Content-Type", "application/json")
    req.add_header("Prefer", "return=minimal")
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status


def baca_csv(path):
    """Baca CSV stok iNOX (pemisah titik koma)."""
    hasil = {}
    with open(path, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f, delimiter=";")
        for row in reader:
            sku = (row.get("SKU") or "").strip()
            stok = int(float((row.get("Stok (Pc)") or "0").replace(".", "").replace(",", ".") or 0))
            if sku:
                hasil[sku] = stok
    return hasil


def ambil_stok_sistem():
    """Ambil semua stok_sistem untuk lokasi ini dari Supabase."""
    if not SUPABASE_URL or not SUPABASE_KEY:
        print("ERROR: SUPABASE_URL dan SUPABASE_SERVICE_KEY harus di-set.")
        sys.exit(1)
    params = f"kind=eq.stok_sistem&select=*"
    if LOKASI_ID:
        params += f"&lokasi_id=eq.{LOKASI_ID}"
    rows = supa_get("gk_rows", params)
    out = {}
    for r in rows:
        d = r.get("data", {}) or {}
        sku = d.get("sku", "")
        out[sku] = {
            "id": r.get("id") or d.get("id"),
            "lokasi_id": d.get("lokasi_id", ""),
            "stok": int(d.get("stok", 0) or 0),
            "nama": d.get("nama", ""),
            "varian": d.get("varian", ""),
        }
    return out


def main():
    if len(sys.argv) < 2:
        print("Usage: python tools/tarik_inox.py <file.csv> [--apply]")
        sys.exit(1)

    csv_path = sys.argv[1]
    apply_mode = "--apply" in sys.argv

    inox = baca_csv(csv_path)
    sistem = ambil_stok_sistem()

    print(f"iNOX CSV: {len(inox)} baris")
    print(f"Supabase stok_sistem: {len(sistem)} baris (lokasi={LOKASI_ID or '(semua)'})")
    print()

    turun = 0
    for sku, inox_stok in sorted(inox.items()):
        s = sistem.get(sku)
        if not s:
            print(f"  ? {sku}: tidak ada di GudangKu (lewati)")
            continue
        selisih = s["stok"] - inox_stok
        if selisih > 0:
            turun += 1
            nama = s["nama"] or sku
            varian = f" ({s['varian']})" if s["varian"] else ""
            print(f"  - {sku}{varian}: {s['stok']} -> {inox_stok}  (keluar {selisih})  [{nama}]")
            if apply_mode:
                stok_baru = inox_stok
                data = dict(s)
                data["stok"] = stok_baru
                data["diimpor"] = "inox-robot"
                status = supa_patch(s["id"], data)
                print(f"    -> terupdate (HTTP {status})")
        elif selisih < 0:
            print(f"  + {sku}: {s['stok']} -> {inox_stok}  (naik {-selisih}, diabaikan)")

    print()
    print(f"Total SKU yang stoknya turun: {turun}")
    if not apply_mode:
        print("Ini hanya dry-run. Tambah --apply untuk update Supabase.")


if __name__ == "__main__":
    main()
