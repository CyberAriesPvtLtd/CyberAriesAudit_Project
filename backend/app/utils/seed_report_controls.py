"""
Loads static report-generation metadata from app/data/report_control/*.xlsx
onto matching rows in the `controls` table.

Controls themselves (UI checklist, full description, primary/secondary evidence)
are owned by app/utils/seed_controls.py (reading app/data/controls/*.xlsx).
All report columns — system_entity, cia_classification, test_procedure,
report_desc, default_* (Compliant baseline), and report_evidence_required —
are owned exclusively by this loader.

Matching uses the exact same deterministic key as seed_controls.py:
    {audit_type}-{audit_category}-{audit_subcategory}-{first_rule}-{pointer_index}

Idempotent: re-running updates only changed report fields and invalidates the
in-memory DOCX cache when any row changes.

Usage:
    python -m app.utils.seed_report_controls
    python -m app.utils.seed_report_controls --dry-run
"""

import argparse
import re
from collections import defaultdict
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import openpyxl
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.controls import Controls
from app.utils.seed_controls import (
    _normalize_key,
    canonicalize,
    clean_text,
    split_framework_rules,
)

REPORT_CONTROLS_DIR = Path(__file__).resolve().parents[1] / "data" / "report_control"

REPORT_COLUMN_ALIASES: Dict[str, List[str]] = {
    "framework_rules": [
        "clause", "sebiclausestandardcode", "sebiclause",
        "standardcode", "frameworkrules", "frameworkrule",
    ],
    "report_desc": [
        "descriptionoffindings", "descriptionoffinding",
        "reportdesc", "reportdescription", "findingtitle",
    ],
    "system_entity": [
        "systemrevendor", "systementity", "system", "revendor",
    ],
    "cia_classification": [
        "cia", "ciaclassification", "ciatriad", "ciaimpact",
    ],
    "test_procedure": [
        "testcasesused", "testcases", "testprocedure", "testprocedureused", "teststeps",
    ],
    "default_root_cause": [
        "rootcauseanalysis", "rootcause",
    ],
    "default_impact": [
        "impactanalysis", "impact",
    ],
    "default_recommendation": [
        "recommendationscorrectiveactions",
        "correctivemeasures",
        "correctiveactions",
        "recommendations",
        "recommendation",
        "auditorscomment",
        "auditorcomment",
    ],
    "default_remediation_days": [
        "days", "remediationdays",
    ],
    "default_management_response": [
        "managementresponse",
    ],
    "report_evidence_required": [
        "evidencerequired", "reportevidencerequired",
    ],
}

REPORT_FIELDS = (
    "report_desc",
    "system_entity",
    "cia_classification",
    "test_procedure",
    "default_root_cause",
    "default_impact",
    "default_recommendation",
    "default_remediation_days",
    "default_management_response",
    "report_evidence_required",
)

# Category & Subcategory patterns matched against normalized sheet name or filename
_CATEGORY_TOKENS = [
    ("aif", "AIF"),
    ("pms", "PMS"),
    ("stockbroker", "Stock Broker"),
    ("mutualfund", "Mutual Fund"),
    ("depository", "Depository"),
]

_SUBCATEGORY_TOKENS = [
    ("selfcertified", "Self-Certified"),
    ("selfcert", "Self-Certified"),
    ("mediumsize", "Medium-Size"),
    ("midsize", "Medium-Size"),
    ("smallsize", "Small-Size"),
    ("qualified", "Qualified"),
]


def _resolve_scope(sheet_name: str, file_stem: str) -> Tuple[str, str, str]:
    """Derive canonical (audit_type, audit_category, audit_subcategory) from sheet/file name."""
    candidates = [_normalize_key(sheet_name), _normalize_key(file_stem)]

    audit_category = None
    audit_subcategory = None
    for norm in candidates:
        if audit_category is None:
            for token, canonical in _CATEGORY_TOKENS:
                if token in norm:
                    audit_category = canonical
                    break
        if audit_subcategory is None:
            for token, canonical in _SUBCATEGORY_TOKENS:
                if token in norm:
                    audit_subcategory = canonical
                    break

    if not audit_category or not audit_subcategory:
        raise ValueError(
            f"Could not determine (audit_category, audit_subcategory) for "
            f"sheet='{sheet_name}', file='{file_stem}'."
        )

    audit_type = canonicalize("audit_type", "SEBI CSCRF") or "CSCRF"
    return audit_type, audit_category, audit_subcategory


def _build_report_column_resolver(header_row) -> Dict[str, int]:
    """Resolve header name -> first matching column index (ignores trailing duplicate cols)."""
    normalized = [
        (i, _normalize_key(clean_text(cell) or ""))
        for i, cell in enumerate(header_row)
    ]

    resolver: Dict[str, int] = {}
    for field, aliases in REPORT_COLUMN_ALIASES.items():
        for alias in aliases:
            for col_idx, norm_header in normalized:
                if norm_header == alias:
                    resolver[field] = col_idx
                    break
            if field in resolver:
                break
    return resolver


def _parse_int(value) -> Optional[int]:
    if value is None:
        return None
    text = str(value).strip()
    if not text:
        return None
    try:
        return int(float(text))
    except ValueError:
        m = re.search(r"\d+", text)
        return int(m.group(0)) if m else None


def _normalize_rules(raw_value) -> List[str]:
    """Split clauses and strip stray internal whitespace (e.g. 'PR.IP. S17' -> 'PR.IP.S17')."""
    rules = split_framework_rules(raw_value)
    cleaned: List[str] = []
    seen = set()
    for r in rules:
        code = re.sub(r"\s+", "", r).upper()
        if code and code not in seen:
            seen.add(code)
            cleaned.append(code)
    return cleaned


def parse_report_workbook(path: Path) -> List[Dict]:
    """Parse one GRC report-generation workbook into control-id keyed metadata dicts."""
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb.active

    audit_type, audit_category, audit_subcategory = _resolve_scope(ws.title, path.stem)

    rows_iter = ws.iter_rows(min_row=1, max_row=1, values_only=True)
    header_row = next(rows_iter, None)
    if not header_row:
        return []

    resolver = _build_report_column_resolver(header_row)
    required = ["framework_rules", "report_desc"]
    missing = [f for f in required if f not in resolver]
    if missing:
        found = [clean_text(c) for c in header_row if clean_text(c)]
        raise ValueError(
            f"{path.name}: missing required report columns {missing}. Found headers: {found}"
        )

    def get(row, field):
        idx = resolver.get(field)
        if idx is None or idx >= len(row):
            return None
        return row[idx]

    parsed: List[Dict] = []
    rule_counter = defaultdict(int)

    for row_number, row in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
        framework_rules = _normalize_rules(get(row, "framework_rules"))
        report_desc = clean_text(get(row, "report_desc"))
        if not framework_rules or not report_desc:
            continue

        first_rule = framework_rules[0]
        base_key = f"{audit_type}-{audit_category}-{audit_subcategory}-{first_rule}".replace(" ", "")
        rule_counter[base_key] += 1
        control_id = f"{base_key}-{rule_counter[base_key]}"

        parsed.append({
            "control_id": control_id,
            "report_desc": report_desc,
            "system_entity": clean_text(get(row, "system_entity")),
            "cia_classification": clean_text(get(row, "cia_classification")),
            "test_procedure": clean_text(get(row, "test_procedure")),
            "default_root_cause": clean_text(get(row, "default_root_cause")),
            "default_impact": clean_text(get(row, "default_impact")),
            "default_recommendation": clean_text(get(row, "default_recommendation")),
            "default_remediation_days": _parse_int(get(row, "default_remediation_days")),
            "default_management_response": clean_text(get(row, "default_management_response")),
            "report_evidence_required": clean_text(get(row, "report_evidence_required")),
            "_source": f"{path.name}:{row_number}",
        })

    return parsed


def load_all_report_controls() -> List[Dict]:
    """Parse every .xlsx workbook in data/report_control/ (ignoring ~$ lock files)."""
    parsed: List[Dict] = []
    seen: Dict[str, str] = {}

    if not REPORT_CONTROLS_DIR.exists():
        print(f"[CyberAries] Report controls directory does not exist: {REPORT_CONTROLS_DIR}")
        return parsed

    xlsx_files = sorted(REPORT_CONTROLS_DIR.glob("*.xlsx"))
    if not xlsx_files:
        print(f"[CyberAries] No .xlsx files found in {REPORT_CONTROLS_DIR}")
        return parsed

    for path in xlsx_files:
        if path.name.startswith("~$"):
            continue

        print(f"[CyberAries] Parsing report controls {path.name}...")
        for entry in parse_report_workbook(path):
            key = entry["control_id"]
            if key in seen:
                raise ValueError(
                    f"Duplicate report control_id {key} at {entry['_source']} "
                    f"(already seen at {seen[key]})"
                )
            seen[key] = entry["_source"]
            parsed.append(entry)

    return parsed


def seed_report_controls(db: Session, dry_run: bool = False) -> Dict[str, int]:
    """Update existing `controls` rows with static report metadata from report_control/*.xlsx."""
    parsed = load_all_report_controls()
    if not parsed:
        print("[CyberAries] No report controls to sync.")
        return {"parsed": 0, "updated": 0, "unchanged": 0, "unmatched": 0}

    existing = {row.control_id: row for row in db.query(Controls).all()}
    updated = unchanged = unmatched = 0
    unmatched_samples: List[str] = []

    for entry in parsed:
        key = entry["control_id"]
        row = existing.get(key)
        if row is None:
            unmatched += 1
            if len(unmatched_samples) < 5:
                unmatched_samples.append(f"{key} ({entry['_source']})")
            continue

        changes = {}
        for field in REPORT_FIELDS:
            incoming = entry[field]
            if getattr(row, field) != incoming:
                changes[field] = incoming

        if not changes:
            unchanged += 1
            continue

        if not dry_run:
            for field, val in changes.items():
                setattr(row, field, val)
        updated += 1

    if dry_run:
        db.rollback()
        print("[CyberAries] DRY RUN - nothing written.")
    else:
        db.commit()
        if updated > 0:
            from app.services import report_service
            report_service.invalidate_all_report_caches()

    if unmatched_samples:
        print(
            f"[CyberAries] WARNING: {unmatched} report row(s) had no matching control in DB. "
            f"Examples: {unmatched_samples}"
        )

    print(
        f"[CyberAries] Report controls sync: {len(parsed)} parsed | "
        f"{updated} updated | {unchanged} unchanged | {unmatched} unmatched"
    )
    return {
        "parsed": len(parsed),
        "updated": updated,
        "unchanged": unchanged,
        "unmatched": unmatched,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed report metadata from report_control/*.xlsx.")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    with SessionLocal() as session:
        seed_report_controls(session, dry_run=args.dry_run)
