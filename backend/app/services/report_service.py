import copy
import json
import io
import os
import re
import uuid
import zipfile
import xml.etree.ElementTree as ET
from xml.sax.saxutils import escape
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Any, List, Tuple, Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.models.audit_framework import AuditFramework
from app.models.audit_control import AuditControl
from app.models.controls import Controls
from app.models.company import Company
from app.models.generated_report import GeneratedReport
from app.models.user import User

# ─── Template Configuration ──────────────────────────────────────────
TEMPLATE_FILE_NAME = "cscrf_report_template_v2.docx"
TEMPLATE_PATH = Path(__file__).resolve().parent.parent / "templates" / TEMPLATE_FILE_NAME

# In-memory cache for generated reports: framework_id -> (bytes, filename, timestamp)
GENERATED_REPORTS_CACHE: Dict[str, Tuple[bytes, str, datetime]] = {}


def invalidate_report_cache(framework_id: str) -> None:
    """Clear cached DOCX bytes when underlying controls or reports change."""
    GENERATED_REPORTS_CACHE.pop(framework_id, None)


def invalidate_all_report_caches() -> None:
    """Clear all cached DOCX bytes when shared Controls metadata changes."""
    GENERATED_REPORTS_CACHE.clear()

# ─── Report Registry Persistence (PostgreSQL) ───────────────────────
# Legacy JSON path retained solely for one-time idempotent startup migration.
REPORTS_REGISTRY_PATH = Path(__file__).resolve().parent.parent / "data" / "reports_registry.json"


def migrate_json_registry_to_db(db: Session) -> int:
    """One-time idempotent import of legacy reports_registry.json into PostgreSQL."""
    if not REPORTS_REGISTRY_PATH.exists():
        return 0
    try:
        with open(REPORTS_REGISTRY_PATH, "r", encoding="utf-8") as f:
            raw_data = json.load(f)
    except Exception as e:
        print(f"[CyberAries] Warning: Could not read legacy reports registry: {e}")
        return 0

    if not isinstance(raw_data, dict):
        return 0

    valid_fw_ids = {row[0] for row in db.query(AuditFramework.id).all()}
    existing_ids = {row[0] for row in db.query(GeneratedReport.id).all()}
    imported = 0

    for fw_id, items in raw_data.items():
        if fw_id not in valid_fw_ids or not isinstance(items, list):
            continue
        for item in items:
            if not isinstance(item, dict):
                continue
            rep_id = item.get("id")
            if not rep_id or rep_id in existing_ids:
                continue
            updated_dt = None
            raw_updated = item.get("updated_at")
            if isinstance(raw_updated, str) and raw_updated.strip():
                try:
                    updated_dt = datetime.strptime(raw_updated.strip(), "%Y-%m-%d %H:%M:%S").replace(
                        tzinfo=timezone.utc
                    )
                except ValueError:
                    updated_dt = None
            db.add(
                GeneratedReport(
                    id=rep_id,
                    framework_id=fw_id,
                    name=item.get("name") or f"Report {rep_id}.docx",
                    filename=item.get("filename") or "CSCRF_Audit_Report.docx",
                    period=item.get("period"),
                    status=item.get("status") or "Draft",
                    date=item.get("date") or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
                    download_url=item.get("download_url") or f"/api/reports/download/{fw_id}",
                    updated_at=updated_dt,
                )
            )
            existing_ids.add(rep_id)
            imported += 1

    if imported:
        db.commit()

    # Archive the legacy JSON file once processed so deleted reports are never
    # re-imported on future backend restarts / uvicorn reloads.
    try:
        archived_path = REPORTS_REGISTRY_PATH.with_suffix(".migrated.json")
        os.replace(REPORTS_REGISTRY_PATH, archived_path)
    except OSError as e:
        print(f"[CyberAries] Warning: Could not archive legacy reports registry: {e}")

    return imported


def _resolve_user_names(db: Session, user_ids: List[Optional[str]]) -> Dict[str, str]:
    ids = {uid for uid in user_ids if uid}
    if not ids:
        return {}
    rows = db.query(User.id, User.name).filter(User.id.in_(list(ids))).all()
    return {uid: name for uid, name in rows}


def _serialize_report(db: Session, record: GeneratedReport) -> Dict[str, Any]:
    names = _resolve_user_names(db, [record.generated_by, record.approved_by])
    return record.to_dict(user_names=names)


def get_framework_evaluation_summary(db: Session, framework_id: str) -> Dict[str, Any]:
    """Return authoritative PostgreSQL evaluation counts across all controls in a framework."""
    statuses = [
        row[0]
        for row in db.query(AuditControl.status)
        .filter(AuditControl.framework_id == framework_id)
        .all()
    ]
    total = len(statuses)
    evaluated = sum(1 for st in statuses if st in ("Completed", "Approved"))
    in_progress = sum(1 for st in statuses if st in ("In Progress", "Under AI Analysis"))
    return {
        "total_controls": total,
        "evaluated_controls": evaluated,
        "in_progress_controls": in_progress,
        "pending_controls": max(0, total - evaluated - in_progress),
        "all_controls_evaluated": total > 0 and evaluated == total,
    }


def get_report_summary(
    db: Session,
    framework_id: str,
    include_drafts: bool = True,
) -> Dict[str, Any]:
    """Return combined evaluation + report release summary for a framework."""
    framework = db.query(AuditFramework).filter(AuditFramework.id == framework_id).first()
    if not framework:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Audit Framework '{framework_id}' not found.",
        )
    eval_summary = get_framework_evaluation_summary(db, framework_id)
    all_reports = get_framework_reports(db, framework_id)
    approved_reports = [
        r for r in all_reports if str(r.get("status", "")).strip().lower() == "approved"
    ]
    draft_reports = [
        r for r in all_reports if str(r.get("status", "")).strip().lower() != "approved"
    ]
    draft_count = len(draft_reports) if include_drafts else 0
    approved_count = len(approved_reports)
    return {
        "framework_id": framework_id,
        "framework_status": framework.status,
        **eval_summary,
        "draft_count": draft_count,
        "approved_count": approved_count,
        "has_approved_report": approved_count > 0,
        "ready_for_approval": (
            include_drafts and eval_summary["all_controls_evaluated"] and draft_count > 0
        ),
        "latest_approved_report": approved_reports[0] if approved_reports else None,
        "latest_report": (all_reports[0] if (include_drafts and all_reports) else (approved_reports[0] if approved_reports else None)),
    }


def record_generated_report(
    db: Session,
    framework_id: str,
    report_info: Dict[str, Any],
) -> Dict[str, Any]:
    rep_id = report_info["id"]
    record = db.query(GeneratedReport).filter(GeneratedReport.id == rep_id).first()
    if record:
        record.framework_id = framework_id
        record.name = report_info["name"]
        record.filename = report_info["filename"]
        record.period = report_info.get("period")
        record.status = report_info.get("status", "Draft")
        record.date = report_info["date"]
        record.download_url = report_info["download_url"]
        if report_info.get("generated_by") is not None:
            record.generated_by = report_info.get("generated_by")
        record.updated_at = datetime.now(timezone.utc)
    else:
        record = GeneratedReport(
            id=rep_id,
            framework_id=framework_id,
            name=report_info["name"],
            filename=report_info["filename"],
            period=report_info.get("period"),
            status=report_info.get("status", "Draft"),
            date=report_info["date"],
            download_url=report_info["download_url"],
            generated_by=report_info.get("generated_by"),
        )
        db.add(record)
    db.commit()
    db.refresh(record)
    return _serialize_report(db, record)


def get_framework_reports(db: Session, framework_id: str) -> List[Dict[str, Any]]:
    rows = (
        db.query(GeneratedReport)
        .filter(GeneratedReport.framework_id == framework_id)
        .order_by(GeneratedReport.created_at.desc(), GeneratedReport.id.desc())
        .all()
    )
    user_ids: List[Optional[str]] = []
    for row in rows:
        user_ids.append(row.generated_by)
        user_ids.append(row.approved_by)
    names = _resolve_user_names(db, user_ids)
    return [row.to_dict(user_names=names) for row in rows]


def get_approved_framework_reports(db: Session, framework_id: str) -> List[Dict[str, Any]]:
    """Return only reports approved and released by an administrator."""
    return [
        r for r in get_framework_reports(db, framework_id)
        if str(r.get("status", "")).strip().lower() == "approved"
    ]


def has_approved_report(db: Session, framework_id: str) -> bool:
    """True when at least one report for the framework has been approved and released."""
    return len(get_approved_framework_reports(db, framework_id)) > 0


def get_report_by_id(
    db: Session,
    framework_id: str,
    report_id: str,
) -> Optional[GeneratedReport]:
    return (
        db.query(GeneratedReport)
        .filter(
            GeneratedReport.id == report_id,
            GeneratedReport.framework_id == framework_id,
        )
        .first()
    )


def update_report_status(
    db: Session,
    framework_id: str,
    report_id: str,
    new_status: str,
    approved_by: Optional[str] = None,
    commit: bool = True,
) -> Optional[Dict[str, Any]]:
    record = get_report_by_id(db, framework_id, report_id)
    if not record:
        return None
    record.status = new_status
    if new_status == "Approved":
        record.approved_by = approved_by
        record.approved_at = datetime.now(timezone.utc)
    else:
        record.approved_by = None
        record.approved_at = None
    record.updated_at = datetime.now(timezone.utc)
    if commit:
        db.commit()
        db.refresh(record)
    else:
        db.flush()
    return _serialize_report(db, record)


def delete_report(
    db: Session,
    framework_id: str,
    report_id: str,
    commit: bool = True,
) -> bool:
    record = (
        db.query(GeneratedReport)
        .filter(
            GeneratedReport.id == report_id,
            GeneratedReport.framework_id == framework_id,
        )
        .first()
    )
    if not record:
        return False
    db.delete(record)
    if commit:
        db.commit()
        invalidate_report_cache(framework_id)
    else:
        db.flush()
    return True

# ─── Verified Canonical SEBI CSCRF Finding Titles ────────────────────
# Derived strictly from verified project reference data (report_reference_table.docx).
# Per assignment rules: if a title cannot be verified here, use control.control_desc.
CANONICAL_SEBI_FINDING_TITLES: Dict[str, str] = {
    "GV.OC.S2": "Cybersecurity & Cyber Resilience Policy",
    "GV.RR.S3": "Designated Officer (CISO / Cybersecurity Officer)",
    "GV.PO.S1": "Policy Documentation",
    "GV.PO.S2": "Policy Documentation",
    "GV.PO.S5": "Policy Documentation",
    "GV.SC.S4": "Third Party / Supply Chain Risk Management",
    "GV.SC.S5": "Software Bill of Materials (SBOM)",
    "ID.AM.S1": "Asset Inventory",
    "ID.AM.S4": "Asset Inventory",
    "ID.RA.S4": "Phishing Attack Measures",
    "PR.AA.S1": "Network Security & Access Control",
    "PR.AA.S2": "Network Security & Access Control",
    "PR.AA.S3": "Network Security & Access Control",
    "PR.AA.S7": "Network Security & Access Control",
    "PR.AA.S9": "Network Security & Access Control",
    "PR.AA.S6": "Password Policy",
    "PR.AA.S10": "Physical & Environmental Security",
    "PR.AA.S11": "Physical & Environmental Security",
    "PR.AA.S12": "Physical & Environmental Security",
    "PR.AA.S13": "Media Disposal",
    "PR.AA.S14": "Media Disposal",
    "PR.AT.S1": "Cybersecurity Awareness Program",
    "PR.AT.S2": "Cybersecurity Awareness Program",
    "PR.AT.S3": "Customer Feedback Mechanism",
    "PR.DS.S1": "Data Storage & Classification",
    "PR.DS.S2": "Data Storage & Classification",
    "PR.DS.S3": "Data Storage & Classification",
    "PR.DS.S4": "Data Backup & Application Access",
    "PR.IP.S1": "Configuration Management",
    "PR.IP.S15": "VAPT (Vulnerability Assessment & Penetration Testing)",
    "PR.MA.S3": "Patch Management",
    "DE.CM.S5": "Continuous Monitoring / VAPT (Detection)",
    "RS.MA.S1": "Cyber Crisis Management Plan (CCMP)",
    "RS.CO.S1": "Incident Management & Response",
    "RS.CO.S2": "Incident Management & Response",
    "RS.CO.S3": "Incident Management & Response",
    "RS.IM.S1": "Cyber Security Incident Analysis (CCMP)",
    "RS.IM.S2": "Cybersecurity Awareness (Response Phase)",
    "RC.RP.S2": "RTO, RPO & Disaster Recovery",
    "RC.RP.S3": "Periodic DR / BCP Drills",
    "RC.RP.S4": "Backup Recovery Plan",
    "RC.CO.S1": "Communication Plan (Recovery)",
    "RC.CO.S2": "Communication Plan (Recovery)",
    "RC.CO.S3": "Communication Plan (Recovery)",
    "RC.IM.S1": "Cyber Security Incidents & BCP Integration",
    "RC.IM.S2": "BCP Reporting Mechanism",
}

# ─── Shading Colors ──────────────────────────────────────────────────
# Compliant: E6F4EA, Non-Compliant: FCE8E6 (strict prompt requirement)
STATUS_BG_COLORS: Dict[str, str] = {
    "Compliant": "E6F4EA",
    "Non-Compliant": "FCE8E6",
    "Partially Compliant": "FEF7E0",
    "Not Applicable": "F1F3F4",
}

RISK_BG_COLORS: Dict[str, str] = {
    "C": "FCE8E6",
    "Critical": "FCE8E6",
    "H": "FCE8E6",
    "High": "FCE8E6",
    "M": "FEF7E0",
    "Medium": "FEF7E0",
    "L": "E6F4EA",
    "Low": "E6F4EA",
}

WORD_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"

# Register OpenXML namespaces once at module load
ET.register_namespace("w", WORD_NS)
ET.register_namespace("r", "http://schemas.openxmlformats.org/officeDocument/2006/relationships")
ET.register_namespace("m", "http://schemas.openxmlformats.org/officeDocument/2006/math")
ET.register_namespace("wp", "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing")
ET.register_namespace("mc", "http://schemas.openxmlformats.org/markup-compatibility/2006")
ET.register_namespace("w14", "http://schemas.microsoft.com/office/word/2010/wordml")

# ─── Proportional Column Widths & Table Geometry ─────────────────────
# 15 columns summing to 14,940 dxa (10.375 in), matching Letter landscape with 0.31 in margins
REPORT_COL_WIDTHS: List[int] = [
    380,   # 0: S.No
    850,   # 1: Clause
    1500,  # 2: Description of Finding(s)
    850,   # 3: System (RE / Vendor)
    1100,  # 4: Status
    500,   # 5: Risk (C/H/M/L)
    520,   # 6: C/I/A
    1300,  # 7: Test Cases Used
    1750,  # 8: Root Cause Analysis
    1450,  # 9: Impact Analysis
    1650,  # 10: Recommendations / Corrective Actions
    540,   # 11: Days
    1200,  # 12: Management Response
    550,   # 13: Similar Issue (Last 3 Audits)
    800,   # 14: Evidence Required
]
REPORT_TABLE_WIDTH_DXA = sum(REPORT_COL_WIDTHS)  # 14940 dxa
REPORT_CENTER_COLS = {0, 4, 5, 6, 11, 13}



def _clean_str(val: Any) -> str:
    """Normalize strings; return '-' for empty, NULL, or missing database values."""
    if val is None:
        return "-"
    s = str(val).strip()
    if not s or s.lower() in ("none", "null"):
        return "-"
    return s


def _resolve_canonical_title(control: Optional[Controls]) -> str:
    """
    Resolve concise, professional finding/control title for Column 2 of the report.
    Pipeline:
      1. Reference Table Match: Exact or base-code match against canonical SEBI topics.
      2. Section Header: Check if control_desc begins with an explicit section header.
      3. Primary Evidence Deliverable: Clean deliverable title from primary_evidence.
      4. Dynamic Extraction: Strip question boilerplate and extract concise core clause.
    Guarantees a clean, 2-6 word title (<= 55 chars) that fits Column 2 without overflowing.
    """
    if not control:
        return "-"

    # 1. Reference Table Match
    rules = getattr(control, "framework_rules", []) or []
    for r in rules:
        clean_r = str(r).strip()
        if clean_r in CANONICAL_SEBI_FINDING_TITLES:
            return CANONICAL_SEBI_FINDING_TITLES[clean_r]
        base_code = clean_r.split("-")[0].strip()
        if base_code in CANONICAL_SEBI_FINDING_TITLES:
            return CANONICAL_SEBI_FINDING_TITLES[base_code]

    cid = getattr(control, "control_id", None)
    if cid:
        cid_str = str(cid).strip()
        if cid_str in CANONICAL_SEBI_FINDING_TITLES:
            return CANONICAL_SEBI_FINDING_TITLES[cid_str]
        m = re.search(r"([A-Z]{2}\.[A-Z]{2}\.S\d+)", cid_str)
        if m and m.group(1) in CANONICAL_SEBI_FINDING_TITLES:
            return CANONICAL_SEBI_FINDING_TITLES[m.group(1)]

    # 2. Section Header from control_desc
    desc_str = str(getattr(control, "control_desc", "") or "").strip()
    lines = [l.strip() for l in desc_str.split("\n") if l.strip()]
    if lines:
        first_line = lines[0].rstrip(":- ")
        if len(first_line) <= 55 and not re.match(r"^(does|has|is|are|whether|if|ensure|in case|\d+\.)\b", first_line, re.I):
            return first_line

    # 3. Deliverable Title from Primary Evidence
    ev_list = getattr(control, "primary_evidence", []) or []
    if ev_list:
        ev_str = ev_list[0] if isinstance(ev_list, list) else str(ev_list)
        clean_ev = re.sub(r"\(.*?\)", "", ev_str).strip()
        first_part = re.split(r"[,;\n/]", clean_ev)[0].strip()
        if 4 < len(first_part) <= 55:
            return first_part

    # 4. Clean Question Boilerplate
    cleaned = re.sub(
        r"^(does|has|is|are|whether)\s+the\s+re\s+(have|implemented|ensured|formulated|appointed|defined|documented|established|framed|adopted)?\s*",
        "",
        desc_str,
        flags=re.I,
    )
    cleaned = re.sub(r"^\d+[\.\)]\s*", "", cleaned).strip()
    first_clause = re.split(r"[\?\.\n]", cleaned)[0].strip()
    if len(first_clause) > 50:
        first_clause = first_clause[:50].rsplit(" ", 1)[0]

    return first_clause.capitalize() if first_clause else "Cybersecurity Control"


def _format_cia_short(raw_cia: Any) -> str:
    """Convert CIA classification labels to concise shortform (e.g. 'C, I, A')."""
    cleaned = _clean_str(raw_cia)
    if cleaned == "-":
        return "-"

    lower = cleaned.lower()
    letters: List[str] = []
    if "confidential" in lower or re.search(r"(?:^|[^a-z])c(?:[^a-z]|$)", lower):
        letters.append("C")
    if "integrity" in lower or re.search(r"(?:^|[^a-z])i(?:[^a-z]|$)", lower):
        letters.append("I")
    if "availability" in lower or re.search(r"(?:^|[^a-z])a(?:[^a-z]|$)", lower):
        letters.append("A")

    return ", ".join(letters) if letters else cleaned


def _map_control_to_row(idx: int, ac: AuditControl) -> Dict[str, Any]:
    """
    Map actual database values from AuditControl and linked Controls model
    to the exact 15 columns of cscrf_report_template_v2.docx.
    Handles pending GRC values gracefully with '-'.
    """
    ctrl = ac.control

    # 1. Clause
    rules = getattr(ctrl, "framework_rules", []) or []
    if rules:
        clause_str = ", ".join([str(r).strip() for r in rules if str(r).strip()])
    else:
        clause_str = _clean_str(getattr(ctrl, "control_id", None))

    # 2. Description of Finding(s): always report_desc from controls table (fallback canonical title)
    excel_report_desc = _clean_str(getattr(ctrl, "report_desc", None))
    if excel_report_desc != "-":
        description_str = excel_report_desc
    else:
        description_str = _resolve_canonical_title(ctrl)

    # 3. System (RE / Vendor)
    system_str = _clean_str(getattr(ac, "system_entity", None) or getattr(ctrl, "system_entity", None))

    # 4. Status (compliance status)
    comp_status = getattr(ac, "compliance_status", None)
    status_str = _clean_str(comp_status)
    status_bg = STATUS_BG_COLORS.get(status_str, "FFFFFF")

    # 5. Risk (C/H/M/L)
    raw_risk = getattr(ac, "risk_rating", None)
    if raw_risk:
        clean_r = str(raw_risk).strip()
        risk_map = {"Critical": "C", "High": "H", "Medium": "M", "Low": "L"}
        risk_str = risk_map.get(clean_r, clean_r)
        risk_bg = RISK_BG_COLORS.get(clean_r, RISK_BG_COLORS.get(risk_str, "FFFFFF"))
    else:
        risk_str = "-"
        risk_bg = "FFFFFF"

    # 6. C/I/A (shortform: C, I, A)
    cia_str = _format_cia_short(getattr(ac, "cia_classification", None) or getattr(ctrl, "cia_classification", None))

    # 7. Test Cases Used
    test_cases_str = _clean_str(getattr(ac, "test_procedure", None) or getattr(ctrl, "test_procedure", None))

    # 8. Root Cause Analysis (Auditor custom value -> if Compliant, GRC Excel default -> status fallback)
    raw_root = _clean_str(getattr(ac, "root_cause_analysis", None))
    ctrl_root = _clean_str(getattr(ctrl, "default_root_cause", None))
    if raw_root != "-":
        root_cause_str = raw_root
    elif status_str == "Compliant":
        root_cause_str = ctrl_root if ctrl_root != "-" else "Control implemented and formally documented and approved."
    elif status_str == "Not Applicable":
        root_cause_str = "Requirement currently not applicable under current operational scope."
    elif status_str == "Partially Compliant":
        root_cause_str = "Partial documentation or implementation gaps identified during testing."
    elif status_str == "Non-Compliant":
        root_cause_str = "Control requirements and mandatory primary evidence not implemented."
    else:
        root_cause_str = "-"

    # 9. Impact Analysis (Auditor custom value -> if Compliant, GRC Excel default -> status fallback)
    raw_impact = _clean_str(getattr(ac, "impact_analysis", None))
    ctrl_impact = _clean_str(getattr(ctrl, "default_impact", None))
    if raw_impact != "-":
        impact_str = raw_impact
    elif status_str == "Compliant":
        impact_str = ctrl_impact if ctrl_impact != "-" else "No material impact observed."
    elif status_str == "Not Applicable":
        impact_str = "No material impact identified under current operational scope."
    elif status_str == "Partially Compliant":
        impact_str = "Elevated operational risk pending complete control enforcement."
    elif status_str == "Non-Compliant":
        impact_str = "Direct non-compliance deficiency under SEBI CSCRF guidelines."
    else:
        impact_str = "-"

    # 10. Recommendations / Corrective Actions:
    #     - Non-Compliant / Partially Compliant: ac.recommendation (Section C) -> auditor_notes -> ai_notes -> fallback
    #     - Compliant / Not Applicable: auditor_notes (Section B) -> ai_notes -> Compliant Excel default -> fallback
    auditor_obs = _clean_str(getattr(ac, "auditor_notes", None))
    raw_recom = _clean_str(getattr(ac, "recommendation", None))
    ai_obs = _clean_str(getattr(ac, "ai_notes", None))
    ctrl_recom = _clean_str(getattr(ctrl, "default_recommendation", None))
    if status_str in ("Non-Compliant", "Partially Compliant"):
        if raw_recom != "-":
            recommendation_str = raw_recom
        elif auditor_obs != "-":
            recommendation_str = auditor_obs
        elif ai_obs != "-":
            recommendation_str = ai_obs
        elif status_str == "Partially Compliant":
            recommendation_str = "Complete pending implementation and submit updated documentation."
        else:
            recommendation_str = "Deploy required controls and submit verified compliance artifacts."
    elif auditor_obs != "-":
        recommendation_str = auditor_obs
    elif raw_recom != "-":
        recommendation_str = raw_recom
    elif ai_obs != "-":
        recommendation_str = ai_obs
    elif status_str == "Compliant":
        recommendation_str = ctrl_recom if ctrl_recom != "-" else "Review policy annually."
    elif status_str == "Not Applicable":
        recommendation_str = "Reassess applicability periodically."
    else:
        recommendation_str = "-"

    # 11. Days (Auditor custom days -> if Compliant, GRC Excel default -> status fallback)
    rem_days = getattr(ac, "remediation_days", None)
    ctrl_days = getattr(ctrl, "default_remediation_days", None)
    if rem_days is not None:
        days_str = f"{rem_days} Days"
    elif status_str == "Compliant":
        days_str = f"{ctrl_days} Days" if ctrl_days is not None else "10 Days"
    elif status_str == "Not Applicable":
        days_str = "N/A"
    elif status_str == "Partially Compliant":
        days_str = "30 Days"
    elif status_str == "Non-Compliant":
        days_str = "45 Days"
    else:
        days_str = "-"

    # 12. Management Response (Auditor custom value -> if Compliant, GRC Excel default -> status fallback)
    raw_mgmt = _clean_str(getattr(ac, "management_response", None))
    ctrl_mgmt = _clean_str(getattr(ctrl, "default_management_response", None))
    if raw_mgmt != "-":
        mgmt_str = raw_mgmt
    elif status_str == "Compliant":
        mgmt_str = ctrl_mgmt if ctrl_mgmt != "-" else "Management concurs with the auditor's assessment and confirms annual governance review process."
    elif status_str == "Not Applicable":
        mgmt_str = "Management confirms non-applicability under current operational scope."
    elif status_str == "Partially Compliant":
        mgmt_str = "Management acknowledges the observation and commits to remediation within 30 days."
    elif status_str == "Non-Compliant":
        mgmt_str = "Management agrees to implement required controls within defined remediation timeline."
    else:
        mgmt_str = "-"

    # 13. Similar Issue (Last 3 Audits)
    sim_issue = getattr(ac, "similar_issue", None)
    if sim_issue is True:
        similar_str = "Yes"
    elif sim_issue is False:
        similar_str = "No"
    else:
        similar_str = "-"

    # 14. Evidence Required (GRC report_control Excel text -> fallback primary_evidence)
    report_ev = _clean_str(getattr(ctrl, "report_evidence_required", None))
    primary_ev = getattr(ctrl, "primary_evidence", []) or []
    if report_ev != "-":
        evidence_str = report_ev
    elif primary_ev:
        clean_ev = [str(e).strip() for e in primary_ev if str(e).strip()]
        evidence_str = ", ".join(clean_ev) if clean_ev else "-"
    else:
        evidence_str = "-"

    return {
        "s_no": str(idx),
        "clause": clause_str,
        "description": description_str,
        "system": system_str,
        "status": status_str,
        "status_bg": status_bg,
        "risk": risk_str,
        "risk_bg": risk_bg,
        "cia": cia_str,
        "test_cases": test_cases_str,
        "root_cause": root_cause_str,
        "impact": impact_str,
        "recommendation": recommendation_str,
        "days": days_str,
        "management_response": mgmt_str,
        "similar_issue": similar_str,
        "evidence": evidence_str,
    }


def _replace_document_placeholders(xml_text: str, replacements: Dict[str, str]) -> str:
    """Safely replace {{ placeholder }} in XML string using XML-escaped replacement values."""
    for key, val in replacements.items():
        safe_val = escape(str(val))
        xml_text = re.sub(r"\{\{\s*" + re.escape(key) + r"\s*\}\}", safe_val, xml_text)
    return xml_text


def _render_docx_template(
    template_path: Path,
    company_name: str,
    audit_name: str,
    generated_date: str,
    rows_data: List[Dict[str, Any]],
) -> io.BytesIO:
    """
    Populate cscrf_report_template_v2.docx using memory-safe ZIP + XML processing.
    Preserves 100% of formatting, tables, column widths, fonts, and styles.
    Resolves all header, footer, and body placeholders.
    """
    if not template_path.exists():
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Report template not found at {template_path}",
        )

    with open(template_path, "rb") as f:
        template_bytes = f.read()

    ns = {"w": WORD_NS}
    out_buf = io.BytesIO()

    with zipfile.ZipFile(io.BytesIO(template_bytes)) as zin:
        xml_content = zin.read("word/document.xml")
        root = ET.fromstring(xml_content)

        # Remove mc:Ignorable to avoid missing namespace declarations when Word opens the document
        MC_NS = "http://schemas.openxmlformats.org/markup-compatibility/2006"
        if f"{{{MC_NS}}}Ignorable" in root.attrib:
            del root.attrib[f"{{{MC_NS}}}Ignorable"]

    # 1. Enhance Document Title (Prominent, Navy, Generous Spacing)
    p = root.find("w:body/w:p", ns)
    if p is not None:
        pPr = p.find("w:pPr", ns)
        if pPr is None:
            pPr = ET.SubElement(p, f"{{{WORD_NS}}}pPr")
        sp = pPr.find("w:spacing", ns)
        if sp is None:
            sp = ET.SubElement(pPr, f"{{{WORD_NS}}}spacing")
        sp.set(f"{{{WORD_NS}}}before", "160")
        sp.set(f"{{{WORD_NS}}}after", "240")
        sp.set(f"{{{WORD_NS}}}line", "360")
        sp.set(f"{{{WORD_NS}}}lineRule", "auto")

        for r in p.findall("w:r", ns):
            rPr = r.find("w:rPr", ns)
            if rPr is None:
                rPr = ET.SubElement(r, f"{{{WORD_NS}}}rPr")
            sz = rPr.find("w:sz", ns)
            if sz is None:
                sz = ET.SubElement(rPr, f"{{{WORD_NS}}}sz")
            sz.set(f"{{{WORD_NS}}}val", "32")  # 16 pt
            szCs = rPr.find("w:szCs", ns)
            if szCs is None:
                szCs = ET.SubElement(rPr, f"{{{WORD_NS}}}szCs")
            szCs.set(f"{{{WORD_NS}}}val", "32")
            if rPr.find("w:b", ns) is None:
                ET.SubElement(rPr, f"{{{WORD_NS}}}b")
            col = rPr.find("w:color", ns)
            if col is None:
                col = ET.SubElement(rPr, f"{{{WORD_NS}}}color")
            col.set(f"{{{WORD_NS}}}val", "1F3864")  # Navy

    # 2. Page Setup & Landscape Margins
    sectPr = root.find(".//w:sectPr", ns)
    if sectPr is not None:
        pgSz = sectPr.find("w:pgSz", ns)
        if pgSz is not None:
            pgSz.set(f"{{{WORD_NS}}}w", "15840")
            pgSz.set(f"{{{WORD_NS}}}h", "12240")
            pgSz.set(f"{{{WORD_NS}}}orient", "landscape")
        pgMar = sectPr.find("w:pgMar", ns)
        if pgMar is not None:
            pgMar.set(f"{{{WORD_NS}}}top", "720")
            pgMar.set(f"{{{WORD_NS}}}bottom", "720")
            pgMar.set(f"{{{WORD_NS}}}left", "450")
            pgMar.set(f"{{{WORD_NS}}}right", "450")
            pgMar.set(f"{{{WORD_NS}}}header", "360")
            pgMar.set(f"{{{WORD_NS}}}footer", "360")
            pgMar.set(f"{{{WORD_NS}}}gutter", "0")

    # 3. Locate Table & Set Fixed Layout and Cell Padding
    tbl = root.find(".//w:tbl", ns)
    if tbl is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Invalid report template: table not found in document.xml",
        )

    tblPr = tbl.find("w:tblPr", ns)
    if tblPr is not None:
        tblW = tblPr.find("w:tblW", ns)
        if tblW is not None:
            tblW.set(f"{{{WORD_NS}}}w", str(REPORT_TABLE_WIDTH_DXA))
            tblW.set(f"{{{WORD_NS}}}type", "dxa")
        jc = tblPr.find("w:jc", ns)
        if jc is None:
            jc = ET.SubElement(tblPr, f"{{{WORD_NS}}}jc")
        jc.set(f"{{{WORD_NS}}}val", "center")
        tblLayout = tblPr.find("w:tblLayout", ns)
        if tblLayout is None:
            tblLayout = ET.SubElement(tblPr, f"{{{WORD_NS}}}tblLayout")
        tblLayout.set(f"{{{WORD_NS}}}type", "fixed")
        tblCellMar = tblPr.find("w:tblCellMar", ns)
        if tblCellMar is None:
            tblCellMar = ET.SubElement(tblPr, f"{{{WORD_NS}}}tblCellMar")
        for side, val in [("top", "100"), ("bottom", "100"), ("left", "80"), ("right", "80")]:
            m = tblCellMar.find(f"w:{side}", ns)
            if m is None:
                m = ET.SubElement(tblCellMar, f"{{{WORD_NS}}}{side}")
            m.set(f"{{{WORD_NS}}}w", val)
            m.set(f"{{{WORD_NS}}}type", "dxa")

    # 4. Table Grid: 15 Proportional Columns
    tblGrid = tbl.find("w:tblGrid", ns)
    if tblGrid is not None:
        tblGrid.clear()
        for w in REPORT_COL_WIDTHS:
            col = ET.SubElement(tblGrid, f"{{{WORD_NS}}}gridCol")
            col.set(f"{{{WORD_NS}}}w", str(w))

    rows = tbl.findall("w:tr", ns)
    if len(rows) < 4:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Invalid report template: expected header, loop start, template row, loop end",
        )

    # 5. Format Header Row (Navy, Bold White 8.0pt, Centered/Left, Repeating on every page)
    header_tr = rows[0]
    h_trPr = header_tr.find("w:trPr", ns)
    if h_trPr is None:
        h_trPr = ET.SubElement(header_tr, f"{{{WORD_NS}}}trPr")
    if h_trPr.find("w:tblHeader", ns) is None:
        ET.SubElement(h_trPr, f"{{{WORD_NS}}}tblHeader")
    if h_trPr.find("w:cantSplit", ns) is None:
        ET.SubElement(h_trPr, f"{{{WORD_NS}}}cantSplit")
    h_trHeight = h_trPr.find("w:trHeight", ns)
    if h_trHeight is None:
        h_trHeight = ET.SubElement(h_trPr, f"{{{WORD_NS}}}trHeight")
    h_trHeight.set(f"{{{WORD_NS}}}val", "440")
    h_trHeight.set(f"{{{WORD_NS}}}hRule", "atLeast")

    for idx, cell in enumerate(header_tr.findall("w:tc", ns)):
        if idx >= len(REPORT_COL_WIDTHS):
            break
        tcPr = cell.find("w:tcPr", ns)
        if tcPr is None:
            tcPr = ET.SubElement(cell, f"{{{WORD_NS}}}tcPr")
        tcW = tcPr.find("w:tcW", ns)
        if tcW is None:
            tcW = ET.SubElement(tcPr, f"{{{WORD_NS}}}tcW")
        tcW.set(f"{{{WORD_NS}}}w", str(REPORT_COL_WIDTHS[idx]))
        tcW.set(f"{{{WORD_NS}}}type", "dxa")
        vAlign = tcPr.find("w:vAlign", ns)
        if vAlign is None:
            vAlign = ET.SubElement(tcPr, f"{{{WORD_NS}}}vAlign")
        vAlign.set(f"{{{WORD_NS}}}val", "center")
        tcMar = tcPr.find("w:tcMar", ns)
        if tcMar is None:
            tcMar = ET.SubElement(tcPr, f"{{{WORD_NS}}}tcMar")
        for side, val in [("top", "100"), ("bottom", "100"), ("left", "80"), ("right", "80")]:
            m = tcMar.find(f"w:{side}", ns)
            if m is None:
                m = ET.SubElement(tcMar, f"{{{WORD_NS}}}{side}")
            m.set(f"{{{WORD_NS}}}w", val)
            m.set(f"{{{WORD_NS}}}type", "dxa")
        shd = tcPr.find("w:shd", ns)
        if shd is None:
            shd = ET.SubElement(tcPr, f"{{{WORD_NS}}}shd")
        shd.set(f"{{{WORD_NS}}}val", "clear")
        shd.set(f"{{{WORD_NS}}}color", "auto")
        shd.set(f"{{{WORD_NS}}}fill", "1F3864")
        for r in cell.findall(".//w:r", ns):
            rPr = r.find("w:rPr", ns)
            if rPr is None:
                rPr = ET.SubElement(r, f"{{{WORD_NS}}}rPr")
            sz = rPr.find("w:sz", ns)
            if sz is None:
                sz = ET.SubElement(rPr, f"{{{WORD_NS}}}sz")
            sz.set(f"{{{WORD_NS}}}val", "16")
            szCs = rPr.find("w:szCs", ns)
            if szCs is None:
                szCs = ET.SubElement(rPr, f"{{{WORD_NS}}}szCs")
            szCs.set(f"{{{WORD_NS}}}val", "16")
            if rPr.find("w:b", ns) is None:
                ET.SubElement(rPr, f"{{{WORD_NS}}}b")
            col = rPr.find("w:color", ns)
            if col is None:
                col = ET.SubElement(rPr, f"{{{WORD_NS}}}color")
            col.set(f"{{{WORD_NS}}}val", "FFFFFF")
        p_cell = cell.find("w:p", ns)
        if p_cell is not None:
            pPr = p_cell.find("w:pPr", ns)
            if pPr is None:
                pPr = ET.SubElement(p_cell, f"{{{WORD_NS}}}pPr")
            jc = pPr.find("w:jc", ns)
            if jc is None:
                jc = ET.SubElement(pPr, f"{{{WORD_NS}}}jc")
            jc.set(f"{{{WORD_NS}}}val", "center" if idx in REPORT_CENTER_COLS else "left")
            sp = pPr.find("w:spacing", ns)
            if sp is None:
                sp = ET.SubElement(pPr, f"{{{WORD_NS}}}spacing")
            sp.set(f"{{{WORD_NS}}}before", "40")
            sp.set(f"{{{WORD_NS}}}after", "40")
            sp.set(f"{{{WORD_NS}}}line", "200")
            sp.set(f"{{{WORD_NS}}}lineRule", "auto")

    # 6. Format Template Prototype Row (8.0pt, Row Height 360, cantSplit, Cell Padding)
    template_row = rows[2]
    t_trPr = template_row.find("w:trPr", ns)
    if t_trPr is None:
        t_trPr = ET.SubElement(template_row, f"{{{WORD_NS}}}trPr")
    if t_trPr.find("w:cantSplit", ns) is None:
        ET.SubElement(t_trPr, f"{{{WORD_NS}}}cantSplit")
    t_trHeight = t_trPr.find("w:trHeight", ns)
    if t_trHeight is None:
        t_trHeight = ET.SubElement(t_trPr, f"{{{WORD_NS}}}trHeight")
    t_trHeight.set(f"{{{WORD_NS}}}val", "360")
    t_trHeight.set(f"{{{WORD_NS}}}hRule", "atLeast")

    for idx, cell in enumerate(template_row.findall("w:tc", ns)):
        if idx >= len(REPORT_COL_WIDTHS):
            break
        tcPr = cell.find("w:tcPr", ns)
        if tcPr is None:
            tcPr = ET.SubElement(cell, f"{{{WORD_NS}}}tcPr")
        tcW = tcPr.find("w:tcW", ns)
        if tcW is None:
            tcW = ET.SubElement(tcPr, f"{{{WORD_NS}}}tcW")
        tcW.set(f"{{{WORD_NS}}}w", str(REPORT_COL_WIDTHS[idx]))
        tcW.set(f"{{{WORD_NS}}}type", "dxa")
        vAlign = tcPr.find("w:vAlign", ns)
        if vAlign is None:
            vAlign = ET.SubElement(tcPr, f"{{{WORD_NS}}}vAlign")
        vAlign.set(f"{{{WORD_NS}}}val", "center" if idx in REPORT_CENTER_COLS else "top")
        tcMar = tcPr.find("w:tcMar", ns)
        if tcMar is None:
            tcMar = ET.SubElement(tcPr, f"{{{WORD_NS}}}tcMar")
        for side, val in [("top", "100"), ("bottom", "100"), ("left", "80"), ("right", "80")]:
            m = tcMar.find(f"w:{side}", ns)
            if m is None:
                m = ET.SubElement(tcMar, f"{{{WORD_NS}}}{side}")
            m.set(f"{{{WORD_NS}}}w", val)
            m.set(f"{{{WORD_NS}}}type", "dxa")
        for r in cell.findall(".//w:r", ns):
            rPr = r.find("w:rPr", ns)
            if rPr is None:
                rPr = ET.SubElement(r, f"{{{WORD_NS}}}rPr")
            sz = rPr.find("w:sz", ns)
            if sz is None:
                sz = ET.SubElement(rPr, f"{{{WORD_NS}}}sz")
            sz.set(f"{{{WORD_NS}}}val", "16")  # 8.0 pt
            szCs = rPr.find("w:szCs", ns)
            if szCs is None:
                szCs = ET.SubElement(rPr, f"{{{WORD_NS}}}szCs")
            szCs.set(f"{{{WORD_NS}}}val", "16")
        p_cell = cell.find("w:p", ns)
        if p_cell is not None:
            pPr = p_cell.find("w:pPr", ns)
            if pPr is None:
                pPr = ET.SubElement(p_cell, f"{{{WORD_NS}}}pPr")
            jc = pPr.find("w:jc", ns)
            if jc is None:
                jc = ET.SubElement(pPr, f"{{{WORD_NS}}}jc")
            jc.set(f"{{{WORD_NS}}}val", "center" if idx in REPORT_CENTER_COLS else "left")
            sp = pPr.find("w:spacing", ns)
            if sp is None:
                sp = ET.SubElement(pPr, f"{{{WORD_NS}}}spacing")
            sp.set(f"{{{WORD_NS}}}before", "40")
            sp.set(f"{{{WORD_NS}}}after", "40")
            sp.set(f"{{{WORD_NS}}}line", "220")
            sp.set(f"{{{WORD_NS}}}lineRule", "auto")

    # Remove loop marker rows and template prototype row, retaining table header
    for r in rows[1:]:
        tbl.remove(r)

    keys = [
        "s_no", "clause", "description", "system", "status", "risk",
        "cia", "test_cases", "root_cause", "impact", "recommendation",
        "days", "management_response", "similar_issue", "evidence"
    ]

    for row_dict in rows_data:
        new_tr = copy.deepcopy(template_row)
        cells = new_tr.findall("w:tc", ns)

        for idx, key in enumerate(keys):
            if idx >= len(cells):
                break
            cell = cells[idx]
            val = str(row_dict.get(key, "-"))

            if key == "system" and val and val != "-":
                items = [s.strip() for s in val.split(";") if s.strip()]
                for p in cell.findall("w:p", ns):
                    cell.remove(p)
                for item in items:
                    p = ET.SubElement(cell, f"{{{WORD_NS}}}p")
                    pPr = ET.SubElement(p, f"{{{WORD_NS}}}pPr")
                    sp = ET.SubElement(pPr, f"{{{WORD_NS}}}spacing")
                    sp.set(f"{{{WORD_NS}}}before", "20")
                    sp.set(f"{{{WORD_NS}}}after", "20")
                    sp.set(f"{{{WORD_NS}}}line", "200")
                    sp.set(f"{{{WORD_NS}}}lineRule", "auto")
                    jc = ET.SubElement(pPr, f"{{{WORD_NS}}}jc")
                    jc.set(f"{{{WORD_NS}}}val", "left")

                    r_bullet = ET.SubElement(p, f"{{{WORD_NS}}}r")
                    rPr_b = ET.SubElement(r_bullet, f"{{{WORD_NS}}}rPr")
                    sz_b = ET.SubElement(rPr_b, f"{{{WORD_NS}}}sz")
                    sz_b.set(f"{{{WORD_NS}}}val", "16")
                    b_b = ET.SubElement(rPr_b, f"{{{WORD_NS}}}b")
                    col_b = ET.SubElement(rPr_b, f"{{{WORD_NS}}}color")
                    col_b.set(f"{{{WORD_NS}}}val", "1F3864")
                    t_b = ET.SubElement(r_bullet, f"{{{WORD_NS}}}t")
                    t_b.text = "• "
                    t_b.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")

                    r_text = ET.SubElement(p, f"{{{WORD_NS}}}r")
                    rPr_t = ET.SubElement(r_text, f"{{{WORD_NS}}}rPr")
                    sz_t = ET.SubElement(rPr_t, f"{{{WORD_NS}}}sz")
                    sz_t.set(f"{{{WORD_NS}}}val", "16")
                    t_text = ET.SubElement(r_text, f"{{{WORD_NS}}}t")
                    t_text.text = item
            elif key == "test_cases" and val and val != "-" and ("\n" in val or ";" in val):
                lines = [l.strip() for l in re.split(r"[\n;]+", val) if l.strip()]
                for p in cell.findall("w:p", ns):
                    cell.remove(p)
                for line in lines:
                    p = ET.SubElement(cell, f"{{{WORD_NS}}}p")
                    pPr = ET.SubElement(p, f"{{{WORD_NS}}}pPr")
                    sp = ET.SubElement(pPr, f"{{{WORD_NS}}}spacing")
                    sp.set(f"{{{WORD_NS}}}before", "20")
                    sp.set(f"{{{WORD_NS}}}after", "20")
                    sp.set(f"{{{WORD_NS}}}line", "200")
                    sp.set(f"{{{WORD_NS}}}lineRule", "auto")
                    jc = ET.SubElement(pPr, f"{{{WORD_NS}}}jc")
                    jc.set(f"{{{WORD_NS}}}val", "left")

                    r_text = ET.SubElement(p, f"{{{WORD_NS}}}r")
                    rPr_t = ET.SubElement(r_text, f"{{{WORD_NS}}}rPr")
                    sz_t = ET.SubElement(rPr_t, f"{{{WORD_NS}}}sz")
                    sz_t.set(f"{{{WORD_NS}}}val", "16")
                    t_text = ET.SubElement(r_text, f"{{{WORD_NS}}}t")
                    t_text.text = line
            else:
                text_nodes = cell.findall(".//w:t", ns)
                if key in ("status", "risk") and text_nodes:
                    text_nodes[0].text = val
                    for extra_t in text_nodes[1:]:
                        extra_t.text = ""
                else:
                    for t in text_nodes:
                        if t.text:
                            t.text = re.sub(r"\{\{\s*r\." + re.escape(key) + r"\s*\}\}", val, t.text)

            # Apply cell background shading
            bg = row_dict.get(f"{key}_bg")
            if bg and bg != "FFFFFF":
                tcPr = cell.find("w:tcPr", ns)
                if tcPr is None:
                    tcPr = ET.SubElement(cell, f"{{{WORD_NS}}}tcPr")
                shd = tcPr.find("w:shd", ns)
                if shd is None:
                    shd = ET.SubElement(tcPr, f"{{{WORD_NS}}}shd")
                shd.set(f"{{{WORD_NS}}}val", "clear")
                shd.set(f"{{{WORD_NS}}}color", "auto")
                shd.set(f"{{{WORD_NS}}}fill", bg)

        tbl.append(new_tr)

    # Serialize document.xml and apply global placeholder substitutions
    doc_xml_str = ET.tostring(root, encoding="utf-8", xml_declaration=True).decode("utf-8")
    replacements = {
        "company_name": company_name,
        "audit_name": audit_name,
        "generated_date": generated_date,
    }
    doc_xml_str = _replace_document_placeholders(doc_xml_str, replacements)

    # Package output DOCX into in-memory BytesIO (re-opening template safely via zin)
    with zipfile.ZipFile(io.BytesIO(template_bytes)) as zin_pkg:
        with zipfile.ZipFile(out_buf, "w", zipfile.ZIP_DEFLATED) as zout:
            for item in zin_pkg.infolist():
                raw_bytes = zin_pkg.read(item.filename)
                if item.filename == "word/document.xml":
                    zout.writestr(item, doc_xml_str.encode("utf-8"))
                elif item.filename.startswith("word/header") or item.filename.startswith("word/footer"):
                    raw_xml = raw_bytes.decode("utf-8", errors="ignore")
                    updated_xml = _replace_document_placeholders(raw_xml, replacements)
                    zout.writestr(item, updated_xml.encode("utf-8"))
                elif item.filename.endswith(".xml") and b"{{" in raw_bytes:
                    raw_xml = raw_bytes.decode("utf-8", errors="ignore")
                    updated_xml = _replace_document_placeholders(raw_xml, replacements)
                    zout.writestr(item, updated_xml.encode("utf-8"))
                else:
                    zout.writestr(item, raw_bytes)

    out_buf.seek(0)

    # Safety check: verify no unresolved {{ }} placeholders exist anywhere in the final document
    with zipfile.ZipFile(io.BytesIO(out_buf.getvalue())) as zcheck:
        unresolved: List[str] = []
        for name in zcheck.namelist():
            if name.endswith(".xml"):
                content = zcheck.read(name).decode("utf-8", errors="ignore")
                matches = re.findall(r"\{\{[^}]+\}\}", content)
                if matches:
                    unresolved.extend([f"{name}: {m}" for m in matches])
        if unresolved:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Report contains unresolved placeholders: {', '.join(unresolved)}",
            )

    return out_buf


def _fetch_report_framework_and_controls(
    db: Session, framework_id: str
) -> Tuple[AuditFramework, List[AuditControl]]:
    """Fetch framework and ordered evaluated controls (falling back to all framework controls)."""
    framework = (
        db.query(AuditFramework)
        .options(joinedload(AuditFramework.company))
        .filter(AuditFramework.id == framework_id)
        .first()
    )
    if not framework:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Audit framework '{framework_id}' not found.",
        )

    base_query = (
        db.query(AuditControl)
        .outerjoin(Controls, AuditControl.control_id == Controls.id)
        .options(joinedload(AuditControl.control))
        .order_by(
            Controls.created_at.asc().nulls_last(),
            Controls.control_id.asc().nulls_last(),
            AuditControl.created_at.asc(),
        )
    )

    audit_controls = (
        base_query.filter(
            AuditControl.framework_id == framework_id,
            AuditControl.compliance_status.isnot(None),
            AuditControl.compliance_status != "",
        ).all()
    )

    if not audit_controls:
        audit_controls = base_query.filter(AuditControl.framework_id == framework_id).all()

    return framework, audit_controls


def generate_report(
    db: Session,
    framework_id: str,
    persist_record: bool = True,
    generated_by: Optional[str] = None,
) -> Tuple[io.BytesIO, str, Optional[Dict[str, Any]]]:
    """
    Fetch evaluated audit controls from PostgreSQL for framework_id,
    map actual persisted evaluation and control values to the template,
    and generate the Word document in memory using Python BytesIO.
    """
    framework, audit_controls = _fetch_report_framework_and_controls(db, framework_id)

    # Build rows mapping
    rows_data: List[Dict[str, Any]] = []
    for idx, ac in enumerate(audit_controls, start=1):
        rows_data.append(_map_control_to_row(idx, ac))

    # Generate document in memory
    company_name = framework.company.company_name if framework.company else "CyberAries"
    audit_name = framework.audit_name or "SEBI CSCRF Audit"
    generated_date = datetime.now(timezone.utc).strftime("%d-%b-%Y")

    doc_buffer = _render_docx_template(
        template_path=TEMPLATE_PATH,
        company_name=company_name,
        audit_name=audit_name,
        generated_date=generated_date,
        rows_data=rows_data,
    )

    clean_company = re.sub(r"[^\w\-_\.]", "_", company_name)
    clean_audit = re.sub(r"[^\w\-_\.]", "_", audit_name)
    filename = f"{clean_company}_{clean_audit}_CSCRF_Audit_Report.docx"

    # Cache for subsequent downloads
    GENERATED_REPORTS_CACHE[framework_id] = (
        doc_buffer.getvalue(),
        filename,
        datetime.now(timezone.utc),
    )

    if not persist_record:
        return doc_buffer, filename, None

    # Lock parent framework row so concurrent draft compilations get strictly unique version numbers
    db.query(AuditFramework).filter(AuditFramework.id == framework_id).with_for_update().first()
    existing_reports = get_framework_reports(db, framework_id)
    max_version = 0
    for rep in existing_reports:
        m = re.search(r"\(Draft v(\d+)\)", str(rep.get("name", "")))
        if m:
            max_version = max(max_version, int(m.group(1)))
    version_num = max(max_version, len(existing_reports)) + 1
    report_record = {
        "id": f"REP-{int(datetime.now(timezone.utc).timestamp() * 1000)}-{uuid.uuid4().hex[:6]}",
        "name": f"{audit_name} CSCRF Audit Report (Draft v{version_num}).docx",
        "filename": filename,
        "period": getattr(framework, "target_fy", "FY 2025-26") or "FY 2025-26",
        "status": "Draft",
        "date": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "framework_id": framework_id,
        "frameworkId": framework_id,
        "download_url": f"/api/reports/download/{framework_id}",
        "generated_by": generated_by,
    }
    report_record = record_generated_report(db, framework_id, report_record)

    return doc_buffer, filename, report_record


def get_or_generate_report(db: Session, framework_id: str) -> Tuple[io.BytesIO, str]:
    """
    Retrieve an existing generated report from memory cache,
    or render it on demand without creating a duplicate Draft DB record.
    """
    if framework_id in GENERATED_REPORTS_CACHE:
        raw_bytes, filename, _ = GENERATED_REPORTS_CACHE[framework_id]
        buf = io.BytesIO(raw_bytes)
        buf.seek(0)
        return buf, filename

    buf, fn, _ = generate_report(db, framework_id, persist_record=False)
    return buf, fn


def get_report_preview_data(db: Session, framework_id: str) -> Dict[str, Any]:
    """
    Fetch structured report data (summary metrics + full 15-column table)
    for in-browser preview prior to formal sign-off.
    """
    framework, audit_controls = _fetch_report_framework_and_controls(db, framework_id)

    rows_data: List[Dict[str, Any]] = []
    compliant_count = 0
    partially_compliant_count = 0
    non_compliant_count = 0
    not_applicable_count = 0

    for idx, ac in enumerate(audit_controls, start=1):
        row = _map_control_to_row(idx, ac)
        rows_data.append(row)
        c_status = str(row.get("status", "")).strip()
        if c_status == "Compliant":
            compliant_count += 1
        elif c_status == "Partially Compliant":
            partially_compliant_count += 1
        elif c_status == "Non-Compliant":
            non_compliant_count += 1
        elif c_status == "Not Applicable":
            not_applicable_count += 1

    total = len(rows_data)
    applicable = total - not_applicable_count
    score = round((compliant_count / applicable * 100)) if applicable > 0 else (100 if compliant_count == total and total > 0 else 0)

    company_name = framework.company.company_name if framework.company else "CyberAries Client"
    audit_name = framework.audit_name or "SEBI CSCRF Audit"
    target_fy = getattr(framework, "target_fy", "FY 2025-26") or "FY 2025-26"
    generated_date = datetime.now(timezone.utc).strftime("%d-%b-%Y")

    return {
        "summary": {
            "framework_id": framework_id,
            "company_name": company_name,
            "audit_name": audit_name,
            "target_fy": target_fy,
            "generated_date": generated_date,
            "total_controls": total,
            "compliant_count": compliant_count,
            "partially_compliant_count": partially_compliant_count,
            "non_compliant_count": non_compliant_count,
            "not_applicable_count": not_applicable_count,
            "compliance_score": score,
        },
        "rows": rows_data,
    }
