#!/usr/bin/env python3
"""
Read supabase/seed-review/seed-for-review.xlsx and emit JSON seed files.

Idempotent — regenerates all four output files each run. Re-run after the
manager edits the xlsx to propagate corrections. Rows with status='remove'
are dropped; status='keep'|'change'|'add' are kept.

Outputs:
  supabase/seed-data/places.json
  supabase/seed-data/buses.json
  supabase/seed-data/people.json
  supabase/seed-data/bus_riders.json

FK resolution:
  people.json references buses by bus_code (not UUID); the orchestrator
  (scripts/apply_seed.mjs) resolves to bus_id at upload time.
  bus_riders.json references both by code.
  places.json references departments by department_code; orchestrator resolves.

Guard PINs:
  people.json rows whose kind == 'guard' carry a `pin_plain` field. The
  orchestrator strips this before upload and calls set_person_pin() RPC
  to hash+set each one server-side. PINs never leave this directory in
  plaintext beyond the local JSON files.

Run:
    python3 scripts/import_from_review.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

try:
    from openpyxl import load_workbook
except ImportError:
    sys.exit(
        "openpyxl not installed. Run: pip3 install --user --break-system-packages openpyxl"
    )

REPO = Path(__file__).resolve().parent.parent
XLSX = REPO / "supabase" / "seed-review" / "seed-for-review.xlsx"
OUT = REPO / "supabase" / "seed-data"
OUT.mkdir(parents=True, exist_ok=True)

ADMIN_NOTE = "pre-review snapshot 2026-12-24"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def rows_of(ws, header_row: int = 1):
    """Yield dicts of row cells keyed by header name, skipping README note row if present."""
    # First try: header row at 1. If first cell is a note (merged, bold), header is at row 2.
    first = ws.cell(row=1, column=1).value or ""
    if isinstance(first, str) and ("عدد" in first or "اقتراح" in first or "فاضي" in first or "الأرقام" in first or "مرجعي" in first):
        header_row = 2
    headers = [ws.cell(row=header_row, column=c).value for c in range(1, ws.max_column + 1)]
    for r in range(header_row + 1, ws.max_row + 1):
        if all(ws.cell(row=r, column=c).value is None for c in range(1, ws.max_column + 1)):
            continue
        yield {headers[c - 1]: ws.cell(row=r, column=c).value for c in range(1, ws.max_column + 1) if headers[c - 1]}


def keep(row: dict) -> bool:
    status = (row.get("status") or "").strip().lower()
    return status in ("keep", "change", "add", "")


# ---------------------------------------------------------------------------
# Load
# ---------------------------------------------------------------------------

if not XLSX.exists():
    sys.exit(f"xlsx not found: {XLSX}\nRun scripts/export_seed_for_review.py first.")

wb = load_workbook(XLSX, data_only=True)


# ---------------------------------------------------------------------------
# Places
# ---------------------------------------------------------------------------

places = []
for row in rows_of(wb["Places"]):
    if not keep(row): continue
    places.append({
        "code":              row.get("code"),
        "name_ar":           row.get("name_ar"),
        "department_code":   row.get("department_code") or None,    # FK resolved by orchestrator
        "admin_note":        ADMIN_NOTE,
    })

(OUT / "places.json").write_text(json.dumps(places, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


# ---------------------------------------------------------------------------
# Buses
# ---------------------------------------------------------------------------

def norm_shift(v):
    if not v: return None
    v = str(v).strip().lower()
    if v in ("plain", "s", "سادة"): return "plain"
    if v in ("wafer", "w", "ويفر"): return "wafer"
    return None


def yn(v):
    if v is None: return False
    s = str(v).strip().lower()
    return s in ("yes", "y", "true", "1", "نعم")


buses = []
for row in rows_of(wb["Buses"]):
    if not keep(row): continue
    buses.append({
        "code":                row.get("code"),
        "name_ar":             row.get("name_ar"),
        "origin":              row.get("origin"),
        "shift":               norm_shift(row.get("shift")),
        "driver_name":         row.get("driver_name") or None,
        "daily_fare_egp":      row.get("daily_fare_egp") or None,
        "roster_status":       (row.get("roster_status") or "pending").strip(),
        "is_self_transport":   yn(row.get("is_self_transport")),
        "is_stay_at_factory":  yn(row.get("is_stay_at_factory")),
        "admin_note":          ADMIN_NOTE,
    })

(OUT / "buses.json").write_text(json.dumps(buses, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


# ---------------------------------------------------------------------------
# People (124 rows). The sheet has pin_plain only for guards.
# ---------------------------------------------------------------------------

# Assign codes deterministically from the Python seed order. Sheet has no
# `code` column so we generate here keyed by sheet row order.
def code_for(idx: int, kind: str) -> str:
    if kind == "guard":
        return f"SEC-GRD-{idx+1:02d}"
    if kind == "manager":
        return f"MGR-{idx+1:03d}"
    return f"E-{idx+1:04d}"


people = []
guard_idx = mgr_idx = emp_idx = 0

for row in rows_of(wb["People"]):
    if not keep(row): continue
    kind = (row.get("kind") or "employee").strip()
    if kind == "guard":
        idx = guard_idx; guard_idx += 1
    elif kind == "manager":
        idx = mgr_idx;   mgr_idx += 1
    else:
        idx = emp_idx;   emp_idx += 1

    person = {
        "code":        code_for(idx, kind),
        "name_ar":     row.get("name_ar"),
        "job_ar":      row.get("job_ar"),
        "kind":        kind,
        "role_code":   row.get("role_code_suggested"),
        "shift":       norm_shift(row.get("shift")),
        "bus_code":    row.get("bus_code") or None,    # FK resolved by orchestrator
        "admin_note":  ADMIN_NOTE + (" · stopped " + row.get("notes").replace("متوقف من ", "") if (row.get("notes") or "").startswith("متوقف من ") else ""),
    }
    pin_plain = row.get("pin_plain (guards only)") or row.get("pin_plain") or None
    if pin_plain:
        person["pin_plain"] = str(pin_plain).strip()
    email = row.get("email (managers)") or row.get("email") or None
    if email:
        person["email"] = str(email).strip()
    people.append(person)

(OUT / "people.json").write_text(json.dumps(people, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


# ---------------------------------------------------------------------------
# Bus riders (124 assignments)
# ---------------------------------------------------------------------------

# Need person_code for each rider. Build from people (name_ar → code).
name_to_code = {p["name_ar"]: p["code"] for p in people}

bus_riders = []
for row in rows_of(wb["Bus_Riders"]):
    if not keep(row): continue
    name = row.get("person_name")
    if not name or name not in name_to_code:
        continue  # person was dropped
    bus_riders.append({
        "person_code": name_to_code[name],
        "bus_code":    row.get("bus_code"),
        "admin_note":  ADMIN_NOTE,
    })

(OUT / "bus_riders.json").write_text(json.dumps(bus_riders, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------

print(f"Wrote {len(places):3d} places     → supabase/seed-data/places.json")
print(f"Wrote {len(buses):3d} buses      → supabase/seed-data/buses.json")
print(f"Wrote {len(people):3d} people     → supabase/seed-data/people.json")
print(f"  of which {sum(1 for p in people if p.get('pin_plain'))} guards have pin_plain")
print(f"Wrote {len(bus_riders):3d} bus_riders → supabase/seed-data/bus_riders.json")
