from typing import Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.audit_control import AuditControl
from app.models.audit_control_evidence import AuditControlEvidence
from app.models.audit_framework import AuditFramework
from app.models.company import Company
from app.models.controls import Controls
from app.models.generated_report import GeneratedReport
from app.models.user import User
from app.services import report_service


def compute_framework_status(db: Session, framework_id: str) -> str:
    """
    Single source of truth for AuditFramework.status (Option B):
      - "Completed": at least 1 control, all controls Completed/Approved, AND at least 1 Approved report.
      - "In Progress": any control started/evaluated OR an Approved report exists while controls remain open.
      - "Pending": no controls started/evaluated and no Approved report.
    """
    statuses = [
        row[0]
        for row in db.query(AuditControl.status)
        .filter(AuditControl.framework_id == framework_id)
        .all()
    ]
    total = len(statuses)
    completed = sum(1 for st in statuses if st in ("Completed", "Approved"))
    has_active_work = any(
        st in ("In Progress", "Under AI Analysis", "Completed", "Approved")
        for st in statuses
    )
    approved_report = report_service.has_approved_report(db, framework_id)

    if total > 0 and completed == total and approved_report:
        return "Completed"
    if has_active_work or approved_report:
        return "In Progress"
    return "Pending"


def lock_framework_row(db: Session, framework_id: str) -> Optional[AuditFramework]:
    """
    Acquire a row-level lock on AuditFramework (no outer joins, PostgreSQL-safe)
    to serialize concurrent control evaluations and report status transitions.
    No-op on SQLite; emits SELECT ... FOR UPDATE on PostgreSQL.
    """
    return (
        db.query(AuditFramework)
        .filter(AuditFramework.id == framework_id)
        .with_for_update()
        .first()
    )


def sync_framework_status(
    db: Session,
    framework_id: str,
    commit: bool = True,
) -> Optional[AuditFramework]:
    """Recompute and persist AuditFramework.status for a single framework."""
    audit_framework = (
        db.query(AuditFramework)
        .filter(AuditFramework.id == framework_id)
        .first()
    )
    if not audit_framework:
        return None

    new_status = compute_framework_status(db, framework_id)
    if audit_framework.status != new_status:
        audit_framework.status = new_status
        if commit:
            db.commit()
            db.refresh(audit_framework)
        else:
            db.flush()
    return audit_framework


def sync_all_framework_statuses(db: Session) -> int:
    """Recompute AuditFramework.status for all frameworks; returns count updated."""
    frameworks = db.query(AuditFramework).all()
    updated = 0
    for fw in frameworks:
        new_status = compute_framework_status(db, fw.id)
        if fw.status != new_status:
            fw.status = new_status
            updated += 1
    if updated:
        db.commit()
    return updated


def create_audit_framework(db: Session, audit_data):
    company = db.query(Company).filter(Company.id == audit_data.company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")

    assigned_auditors = audit_data.assigned_auditors or []
    if assigned_auditors:
        found_ids = {
            row[0]
            for row in db.query(User.id).filter(User.id.in_(assigned_auditors)).all()
        }
        missing = [uid for uid in assigned_auditors if uid not in found_ids]
        if missing:
            raise HTTPException(
                status_code=404,
                detail=f"Assigned auditor(s) not found: {', '.join(missing)}",
            )

    existing_audit = db.query(AuditFramework).filter(
        AuditFramework.company_id == audit_data.company_id,
        AuditFramework.audit_type == audit_data.audit_type,
        AuditFramework.audit_category == audit_data.audit_category,
        AuditFramework.audit_subcategory == audit_data.audit_subcategory,
        AuditFramework.target_fy == audit_data.target_fy,
    ).first()

    if existing_audit:
        raise HTTPException(
            status_code=409,
            detail="An audit framework of this type already exists for this company in the target financial year",
        )

    audit_framework = AuditFramework(
        audit_type=audit_data.audit_type,
        audit_category=audit_data.audit_category,
        audit_subcategory=audit_data.audit_subcategory,
        audit_name=audit_data.audit_name,
        target_fy=audit_data.target_fy,
        status="Pending",
        company_id=audit_data.company_id,
        assigned_auditors=assigned_auditors,
    )

    db.add(audit_framework)
    db.flush()

    matching_controls = (
        db.query(Controls)
        .filter(
            Controls.audit_type == audit_framework.audit_type,
            Controls.audit_category == audit_framework.audit_category,
            Controls.audit_subcategory == audit_framework.audit_subcategory,
        )
        .order_by(
            Controls.created_at.asc().nulls_last(),
            Controls.control_id.asc().nulls_last(),
        )
        .all()
    )

    for control in matching_controls:
        db.add(
            AuditControl(
                framework_id=audit_framework.id,
                control_id=control.id,
                status="Pending",
                assigned_to=None,
                auditor_notes=None,
                evaluated_at=None,
            )
        )

    db.commit()
    db.refresh(audit_framework)
    return audit_framework


def get_all_audit_frameworks(db: Session):
    return db.query(AuditFramework).all()


def get_audit_frameworks_by_company(db: Session, company_id: str):
    """Return all audit frameworks assigned to a specific company."""
    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")

    return (
        db.query(AuditFramework)
        .filter(AuditFramework.company_id == company_id)
        .order_by(AuditFramework.created_at.desc())
        .all()
    )


def get_audit_framework_by_id(db: Session, audit_framework_id: str):
    audit_framework = (
        db.query(AuditFramework)
        .filter(AuditFramework.id == audit_framework_id)
        .first()
    )

    if not audit_framework:
        raise HTTPException(status_code=404, detail="Audit Framework not found")

    return audit_framework


def update_audit_framework(db: Session, audit_framework_id: str, audit_data):
    audit_framework = (
        db.query(AuditFramework)
        .filter(AuditFramework.id == audit_framework_id)
        .first()
    )

    if not audit_framework:
        raise HTTPException(status_code=404, detail="Audit Framework not found")

    update_dict = audit_data.model_dump(exclude_unset=True)
    # Status is auto-managed from control evaluations and admin report approval.
    update_dict.pop("status", None)

    if "company_id" in update_dict and update_dict["company_id"] is not None:
        company = db.query(Company).filter(Company.id == update_dict["company_id"]).first()
        if not company:
            raise HTTPException(status_code=404, detail="Company not found")

    old_auditors = set(audit_framework.assigned_auditors or [])
    removed_auditors = set()
    if "assigned_auditors" in update_dict:
        new_auditors_list = list(update_dict["assigned_auditors"] or [])
        if new_auditors_list:
            found_ids = {
                row[0]
                for row in db.query(User.id).filter(User.id.in_(new_auditors_list)).all()
            }
            missing = [uid for uid in new_auditors_list if uid not in found_ids]
            if missing:
                raise HTTPException(
                    status_code=404,
                    detail=f"Assigned auditor(s) not found: {', '.join(missing)}",
                )
        update_dict["assigned_auditors"] = new_auditors_list
        removed_auditors = old_auditors - set(new_auditors_list)

    for key, value in update_dict.items():
        setattr(audit_framework, key, value)

    # Unassign controls that belonged to auditors removed from this framework
    if removed_auditors:
        db.query(AuditControl).filter(
            AuditControl.framework_id == audit_framework_id,
            AuditControl.assigned_to.in_(list(removed_auditors)),
        ).update({AuditControl.assigned_to: None}, synchronize_session=False)

    db.commit()
    sync_framework_status(db, audit_framework_id)
    db.refresh(audit_framework)
    report_service.invalidate_report_cache(audit_framework_id)

    return audit_framework


def delete_audit_framework(db: Session, audit_framework_id: str):
    audit_framework = (
        db.query(AuditFramework)
        .filter(AuditFramework.id == audit_framework_id)
        .first()
    )

    if not audit_framework:
        raise HTTPException(status_code=404, detail="Audit Framework not found")

    # Remove child AuditControlEvidence links and AuditControl rows before deleting framework
    control_ids = [
        row[0]
        for row in db.query(AuditControl.id)
        .filter(AuditControl.framework_id == audit_framework_id)
        .all()
    ]
    if control_ids:
        db.query(AuditControlEvidence).filter(
            AuditControlEvidence.audit_control_id.in_(control_ids)
        ).delete(synchronize_session=False)
        db.query(AuditControl).filter(
            AuditControl.framework_id == audit_framework_id
        ).delete(synchronize_session=False)

    db.query(GeneratedReport).filter(
        GeneratedReport.framework_id == audit_framework_id
    ).delete(synchronize_session=False)

    db.delete(audit_framework)
    db.commit()
    report_service.invalidate_report_cache(audit_framework_id)

    return None
