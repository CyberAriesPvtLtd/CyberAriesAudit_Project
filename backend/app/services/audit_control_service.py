from datetime import datetime, timezone
from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.models.audit_control import AuditControl
from app.models.audit_control_evidence import AuditControlEvidence
from app.models.audit_framework import AuditFramework
from app.models.controls import Controls
from app.models.user import User
from app.services import report_service
from app.services.audit_framework_service import lock_framework_row, sync_framework_status
from app.utils.security import ensure_audit_control_access


def create_audit_control(db: Session, audit_control_data):
    if audit_control_data.assigned_to:
        user = db.query(User).filter(User.id == audit_control_data.assigned_to).first()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")

    framework = db.query(AuditFramework).filter(
        AuditFramework.id == audit_control_data.framework_id
    ).first()
    if not framework:
        raise HTTPException(status_code=404, detail="Audit Framework not found")

    control = db.query(Controls).filter(Controls.id == audit_control_data.control_id).first()
    if not control:
        raise HTTPException(status_code=404, detail="Control not found")

    audit_control = AuditControl(
        status=audit_control_data.status,
        assigned_to=audit_control_data.assigned_to,
        auditor_notes=audit_control_data.auditor_notes,
        evaluated_at=audit_control_data.evaluated_at,
        framework_id=audit_control_data.framework_id,
        control_id=audit_control_data.control_id,
    )

    lock_framework_row(db, audit_control_data.framework_id)
    db.add(audit_control)
    db.flush()
    sync_framework_status(db, audit_control.framework_id, commit=False)
    db.commit()
    db.refresh(audit_control)
    report_service.invalidate_report_cache(audit_control.framework_id)

    return audit_control


def get_all_audit_controls(db: Session):
    return (
        db.query(AuditControl)
        .outerjoin(Controls, AuditControl.control_id == Controls.id)
        .options(joinedload(AuditControl.control))
        .order_by(
            Controls.created_at.asc().nulls_last(),
            Controls.control_id.asc().nulls_last(),
            AuditControl.created_at.asc(),
        )
        .all()
    )


def get_audit_control_by_id(db: Session, audit_control_id: str):
    audit_control = (
        db.query(AuditControl)
        .filter(AuditControl.id == audit_control_id)
        .options(joinedload(AuditControl.control))
        .first()
    )

    if not audit_control:
        raise HTTPException(status_code=404, detail="Audit Control not found")

    return audit_control


def get_audit_controls_by_framework(db: Session, framework_id: str):
    return (
        db.query(AuditControl)
        .outerjoin(Controls, AuditControl.control_id == Controls.id)
        .filter(AuditControl.framework_id == framework_id)
        .options(joinedload(AuditControl.control))
        .order_by(
            Controls.created_at.asc().nulls_last(),
            Controls.control_id.asc().nulls_last(),
            AuditControl.created_at.asc(),
        )
        .all()
    )


def update_audit_control(db: Session, audit_control_id: str, audit_control_data):
    audit_control = (
        db.query(AuditControl)
        .filter(AuditControl.id == audit_control_id)
        .first()
    )

    if not audit_control:
        raise HTTPException(status_code=404, detail="Audit Control not found")

    update_dict = audit_control_data.model_dump(exclude_unset=True)

    if update_dict.get("assigned_to"):
        user = db.query(User).filter(User.id == update_dict["assigned_to"]).first()
        if not user:
            raise HTTPException(status_code=404, detail="Assigned user not found")

    old_framework_id = audit_control.framework_id
    target_framework_id = update_dict.get("framework_id") or old_framework_id
    # Lock parent framework(s) in deterministic sorted order to prevent deadlocks
    for fw_id in sorted({fid for fid in (old_framework_id, target_framework_id) if fid}):
        lock_framework_row(db, fw_id)

    for key, value in update_dict.items():
        setattr(audit_control, key, value)

    db.flush()
    sync_framework_status(db, audit_control.framework_id, commit=False)
    if old_framework_id and old_framework_id != audit_control.framework_id:
        sync_framework_status(db, old_framework_id, commit=False)
    db.commit()
    db.refresh(audit_control)
    report_service.invalidate_report_cache(audit_control.framework_id)
    if old_framework_id and old_framework_id != audit_control.framework_id:
        report_service.invalidate_report_cache(old_framework_id)

    return audit_control


def delete_audit_control(db: Session, audit_control_id: str):
    audit_control = (
        db.query(AuditControl)
        .filter(AuditControl.id == audit_control_id)
        .first()
    )

    if not audit_control:
        raise HTTPException(status_code=404, detail="Audit Control not found")

    framework_id = audit_control.framework_id
    try:
        db.query(AuditControlEvidence).filter(
            AuditControlEvidence.audit_control_id == audit_control_id
        ).delete(synchronize_session=False)
        db.delete(audit_control)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Cannot delete audit control with active dependencies.")

    sync_framework_status(db, framework_id)
    report_service.invalidate_report_cache(framework_id)
    return None


def evaluate_audit_control(
    db: Session,
    audit_control_id: str,
    evaluation_data,
    current_user=None,
):
    """
    Auditor evaluates a control — sets compliance_status, risk_rating,
    auditor_notes, and optionally non-compliance fields.
    """
    # Query base row without outer joins so row-level locking is PostgreSQL-safe
    base_control = (
        db.query(AuditControl)
        .filter(AuditControl.id == audit_control_id)
        .first()
    )

    if not base_control:
        raise HTTPException(status_code=404, detail="Audit Control not found")

    # Serialize concurrent evaluations and report approvals on the parent framework row
    lock_framework_row(db, base_control.framework_id)

    audit_control = (
        db.query(AuditControl)
        .filter(AuditControl.id == audit_control_id)
        .options(joinedload(AuditControl.control), joinedload(AuditControl.audit_framework))
        .first()
    )

    if not audit_control:
        raise HTTPException(status_code=404, detail="Audit Control not found")

    if current_user is not None:
        ensure_audit_control_access(db, current_user, audit_control)

    # If control was not yet explicitly assigned and auditor is assigned to the framework, claim it
    if not audit_control.assigned_to and current_user:
        audit_control.assigned_to = current_user.id

    update_dict = evaluation_data.model_dump(exclude_unset=True)
    is_draft = bool(update_dict.pop("is_draft", False))
    for key, value in update_dict.items():
        setattr(audit_control, key, value)

    audit_control.evaluated_at = datetime.now(timezone.utc)
    if is_draft:
        if audit_control.status != "Completed":
            audit_control.status = "In Progress"
    elif evaluation_data.compliance_status:
        audit_control.status = "Completed"

    # Flush and recompute AuditFramework.status atomically inside ONE commit
    db.flush()
    sync_framework_status(db, audit_control.framework_id, commit=False)
    db.commit()
    db.refresh(audit_control)
    report_service.invalidate_report_cache(audit_control.framework_id)

    return audit_control


def synthesize_control_ai(
    db: Session,
    audit_control_id: str,
    raw_note: str,
    compliance_status: str,
    current_user=None,
    refresh_count: int = 0,
):
    audit_control = (
        db.query(AuditControl)
        .filter(AuditControl.id == audit_control_id)
        .options(joinedload(AuditControl.control), joinedload(AuditControl.audit_framework))
        .first()
    )

    if not audit_control:
        raise HTTPException(status_code=404, detail="Audit Control not found")

    if current_user is not None:
        ensure_audit_control_access(db, current_user, audit_control)

    control = audit_control.control
    control_id = getattr(control, "control_id", "CONTROL") if control else "CONTROL"
    if control:
        control_name = (
            getattr(control, "report_desc", None)
            or getattr(control, "control_domain", None)
            or control_id
        )
    else:
        control_name = "Cybersecurity Control"
    control_requirement = (
        getattr(control, "control_desc", None)
        or "SEBI CSCRF compliance baseline requirement."
    )

    from app.services.ai_service import ai_service

    synthesis = ai_service.synthesize_control_evaluation(
        control_id=control_id,
        control_name=control_name,
        control_requirement=control_requirement,
        compliance_status=compliance_status,
        raw_note=raw_note,
        refresh_count=refresh_count,
    )

    # Persist synthesized note into audit_control.ai_notes so AI tokens aren't wasted across restarts
    if synthesis.get("report_note"):
        audit_control.ai_notes = synthesis["report_note"]
        db.commit()
        db.refresh(audit_control)

    return {
        "success": True,
        "control_id": control_id,
        "compliance_status": compliance_status,
        "report_note": synthesis.get("report_note", ""),
        "root_cause_analysis": synthesis.get("root_cause_analysis"),
        "impact_analysis": synthesis.get("impact_analysis"),
        "recommendation": synthesis.get("recommendation"),
        "remediation_days": synthesis.get("remediation_days"),
        "is_mock": synthesis.get("is_mock", False),
    }
