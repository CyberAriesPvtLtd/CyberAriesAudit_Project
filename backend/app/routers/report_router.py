from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.database_dependency import get_db
from app.models.audit_framework import AuditFramework
from app.models.user import User
from app.services import report_service
from app.services.audit_framework_service import lock_framework_row, sync_framework_status
from app.utils.security import (
    ensure_framework_access,
    get_current_user,
    get_role_value,
    require_admin,
    require_auditor,
)

router = APIRouter(
    prefix="/api/reports",
    tags=["Reports"],
)

DOCX_MEDIA_TYPE = (
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
)

ALLOWED_REPORT_STATUSES = {"draft": "Draft", "approved": "Approved"}


class ReportStatusPayload(BaseModel):
    status: str


def _get_authorized_framework(
    db: Session,
    framework_id: str,
    current_user: User,
) -> AuditFramework:
    framework = (
        db.query(AuditFramework)
        .filter(AuditFramework.id == framework_id)
        .first()
    )
    if not framework:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Audit Framework '{framework_id}' not found.",
        )
    ensure_framework_access(db, current_user, framework)
    return framework


@router.post("/generate/{framework_id}")
def generate_report_endpoint(
    framework_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_auditor),
):
    """
    Generate a full-framework CSCRF Word audit report draft (.docx).
    Both assigned auditors and admins can compile drafts; only admins can approve.
    """
    framework = _get_authorized_framework(db, framework_id, current_user)
    _buffer, filename, report_record = report_service.generate_report(
        db,
        framework_id,
        persist_record=True,
        generated_by=current_user.id,
    )
    eval_summary = report_service.get_framework_evaluation_summary(db, framework_id)

    return {
        "message": "Report generated successfully",
        "framework_id": framework_id,
        "filename": filename,
        "download_url": f"/api/reports/download/{framework_id}",
        "report": report_record,
        "framework_status": framework.status,
        "evaluation_summary": eval_summary,
    }


def _ensure_report_released_or_internal(
    db: Session,
    framework_id: str,
    current_user: User,
) -> None:
    """Clients may only view/download a report after an administrator approves and releases it."""
    if get_role_value(current_user) in ("auditor", "admin"):
        return
    if not report_service.has_approved_report(db, framework_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Report is not available until approved and released by CyberAries.",
        )


@router.get("/summary/{framework_id}")
def get_report_summary_endpoint(
    framework_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return authoritative control-evaluation counts and report approval readiness."""
    _get_authorized_framework(db, framework_id, current_user)
    include_drafts = get_role_value(current_user) in ("auditor", "admin")
    return report_service.get_report_summary(db, framework_id, include_drafts=include_drafts)


@router.get("/download/{framework_id}")
def download_report_endpoint(
    framework_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Download the CSCRF Word report (.docx) for the selected framework ID.
    Admins and auditors can download drafts; clients can download only after admin approval.
    """
    _get_authorized_framework(db, framework_id, current_user)
    _ensure_report_released_or_internal(db, framework_id, current_user)
    buffer, filename = report_service.get_or_generate_report(db, framework_id)

    return StreamingResponse(
        buffer,
        media_type=DOCX_MEDIA_TYPE,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Access-Control-Expose-Headers": "Content-Disposition",
        },
    )


@router.get("/list/{framework_id}")
def list_reports_endpoint(
    framework_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List reports: admins and auditors see all drafts/approved; clients see approved only."""
    _get_authorized_framework(db, framework_id, current_user)
    if get_role_value(current_user) in ("auditor", "admin"):
        return report_service.get_framework_reports(db, framework_id)
    return report_service.get_approved_framework_reports(db, framework_id)


@router.put("/{framework_id}/{report_id}/status")
def update_report_status_endpoint(
    framework_id: str,
    report_id: str,
    payload: ReportStatusPayload,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    """
    Approve/release or revoke a report ('Draft' <-> 'Approved'). Admin only.
    Strictly blocks 'Approved' unless every mapped control on the framework is evaluated.
    """
    _get_authorized_framework(db, framework_id, current_user)

    normalized = ALLOWED_REPORT_STATUSES.get(str(payload.status or "").strip().lower())
    if not normalized:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid report status. Allowed values: 'Draft', 'Approved'.",
        )

    # Lock parent framework row so approval check + report update + status sync are atomic
    lock_framework_row(db, framework_id)

    existing = report_service.get_report_by_id(db, framework_id, report_id)
    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Report '{report_id}' not found in framework '{framework_id}'.",
        )

    eval_summary = report_service.get_framework_evaluation_summary(db, framework_id)
    if normalized == "Approved":
        if eval_summary["total_controls"] == 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot approve report: no controls are mapped to this audit framework.",
            )
        if not eval_summary["all_controls_evaluated"]:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Cannot approve report: only {eval_summary['evaluated_controls']} of "
                    f"{eval_summary['total_controls']} controls have been evaluated. "
                    "All controls must be evaluated before final approval."
                ),
            )

    updated = report_service.update_report_status(
        db,
        framework_id,
        report_id,
        normalized,
        approved_by=current_user.id if normalized == "Approved" else None,
        commit=False,
    )
    synced_fw = sync_framework_status(db, framework_id, commit=False)
    db.commit()
    if synced_fw:
        db.refresh(synced_fw)
    return {
        "message": "Status updated successfully",
        "report": updated,
        "framework_status": synced_fw.status if synced_fw else None,
        "evaluation_summary": eval_summary,
    }


@router.delete("/{framework_id}/{report_id}")
def delete_report_endpoint(
    framework_id: str,
    report_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_auditor),
):
    """Delete a report from the framework registry. Auditors can delete Drafts only; Admins can delete any."""
    _get_authorized_framework(db, framework_id, current_user)
    lock_framework_row(db, framework_id)
    existing = report_service.get_report_by_id(db, framework_id, report_id)
    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Report '{report_id}' not found in framework '{framework_id}'.",
        )
    if (
        get_role_value(current_user) != "admin"
        and str(existing.status or "").strip().lower() == "approved"
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only a CyberAries Administrator can delete an approved report.",
        )

    report_service.delete_report(db, framework_id, report_id, commit=False)
    synced_fw = sync_framework_status(db, framework_id, commit=False)
    eval_summary = report_service.get_framework_evaluation_summary(db, framework_id)
    db.commit()
    report_service.invalidate_report_cache(framework_id)
    if synced_fw:
        db.refresh(synced_fw)
    return {
        "message": "Report deleted successfully",
        "deleted": True,
        "framework_status": synced_fw.status if synced_fw else None,
        "evaluation_summary": eval_summary,
    }


@router.get("/preview/{framework_id}")
def preview_report_endpoint(
    framework_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Fetch structured report data for in-browser preview prior to or after sign-off."""
    _get_authorized_framework(db, framework_id, current_user)
    _ensure_report_released_or_internal(db, framework_id, current_user)
    return report_service.get_report_preview_data(db, framework_id)
