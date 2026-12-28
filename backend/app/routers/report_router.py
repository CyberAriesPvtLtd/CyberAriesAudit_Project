from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.database_dependency import get_db
from app.models.audit_framework import AuditFramework
from app.models.user import User
from app.services import report_service
from app.services.audit_framework_service import sync_framework_status
from app.utils.security import ensure_framework_access, get_current_user, get_role_value, require_auditor

router = APIRouter(
    prefix="/api/reports",
    tags=["Reports"],
)

DOCX_MEDIA_TYPE = (
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
)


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
    Generate the CSCRF Word audit report (.docx) for the selected framework ID.
    """
    _get_authorized_framework(db, framework_id, current_user)
    _buffer, filename, report_record = report_service.generate_report(db, framework_id)

    return {
        "message": "Report generated successfully",
        "framework_id": framework_id,
        "filename": filename,
        "download_url": f"/api/reports/download/{framework_id}",
        "report": report_record,
    }


def _ensure_report_released_or_auditor(db: Session, framework_id: str, current_user: User) -> None:
    """Admins and clients may only view/download a report after an auditor approves it."""
    if get_role_value(current_user) == "auditor":
        return
    if not report_service.has_approved_report(db, framework_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Report is not available until approved by the auditor.",
        )


def _require_strict_auditor(current_user: User) -> None:
    """Only an auditor (not admin or client) may approve/release a report."""
    if get_role_value(current_user) != "auditor":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only an assigned auditor can approve or update report release status.",
        )


@router.get("/download/{framework_id}")
def download_report_endpoint(
    framework_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Download the generated CSCRF Word report (.docx) for the selected framework ID.
    Admins and clients can download only after the auditor approves a report.
    """
    _get_authorized_framework(db, framework_id, current_user)
    _ensure_report_released_or_auditor(db, framework_id, current_user)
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
    """List reports: auditors see all drafts/approved; admins and clients see approved only."""
    _get_authorized_framework(db, framework_id, current_user)
    if get_role_value(current_user) == "auditor":
        return report_service.get_framework_reports(db, framework_id)
    return report_service.get_approved_framework_reports(db, framework_id)


@router.put("/{framework_id}/{report_id}/status")
def update_report_status_endpoint(
    framework_id: str,
    report_id: str,
    payload: ReportStatusPayload,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_auditor),
):
    """Update the status of a specific draft report (e.g. 'Draft' -> 'Approved'). Auditor only."""
    _require_strict_auditor(current_user)
    _get_authorized_framework(db, framework_id, current_user)
    updated = report_service.update_report_status(db, framework_id, report_id, payload.status)
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Report '{report_id}' not found in framework '{framework_id}'.",
        )
    synced_fw = sync_framework_status(db, framework_id)
    return {
        "message": "Status updated successfully",
        "report": updated,
        "framework_status": synced_fw.status if synced_fw else None,
    }


@router.delete("/{framework_id}/{report_id}")
def delete_report_endpoint(
    framework_id: str,
    report_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_auditor),
):
    """Delete a specific report draft from the framework registry."""
    _get_authorized_framework(db, framework_id, current_user)
    deleted = report_service.delete_report(db, framework_id, report_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Report '{report_id}' not found in framework '{framework_id}'.",
        )
    synced_fw = sync_framework_status(db, framework_id)
    return {
        "message": "Report deleted successfully",
        "deleted": True,
        "framework_status": synced_fw.status if synced_fw else None,
    }


@router.get("/preview/{framework_id}")
def preview_report_endpoint(
    framework_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Fetch structured report data for in-browser preview prior to sign-off."""
    _get_authorized_framework(db, framework_id, current_user)
    _ensure_report_released_or_auditor(db, framework_id, current_user)
    return report_service.get_report_preview_data(db, framework_id)
