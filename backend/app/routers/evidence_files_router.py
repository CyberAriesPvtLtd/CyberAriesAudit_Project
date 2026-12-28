from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.config import MAX_EVIDENCE_FILE_SIZE_BYTES
from app.database_dependency import get_db
from app.models.audit_control import AuditControl
from app.models.audit_control_evidence import AuditControlEvidence
from app.models.evidence_files import EvidenceItem
from app.models.user import User
from app.schemas.evidence_files_schema import (
    PresignRequest,
    PresignResponse,
    EvidenceItemConfirm,
    EvidenceItemUpdate,
    EvidenceItemResponse,
    AuditControlEvidenceLink,
    AuditControlEvidenceResponse,
)
from app.services.evidence_files_service import (
    create_presigned_upload,
    confirm_evidence_upload,
    get_company_evidence,
    get_evidence_for_audit_control,
    get_presigned_download,
    manually_link_evidence,
    unlink_evidence,
    update_evidence_item,
    delete_evidence_item,
    update_auditor_notes,
    update_client_feedback,
    get_evidence_for_multiple_controls,
)
from app.utils.security import (
    ensure_audit_control_access,
    ensure_company_access,
    get_current_user,
    get_role_value,
    require_auditor,
)

router = APIRouter(
    prefix="/evidence-files",
    tags=["Evidence Files"],
)


def _get_evidence_or_404(db: Session, evidence_item_id: str) -> EvidenceItem:
    evidence = db.query(EvidenceItem).filter(EvidenceItem.id == evidence_item_id).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence Item not found")
    return evidence


def _get_audit_control_or_404(db: Session, audit_control_id: str) -> AuditControl:
    ac = db.query(AuditControl).filter(AuditControl.id == audit_control_id).first()
    if not ac:
        raise HTTPException(status_code=404, detail="Audit Control not found")
    return ac


@router.post("/presign", response_model=PresignResponse)
def presign_evidence_upload(
    company_id: str,
    payload: PresignRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Step 1: client asks for a URL to upload directly to MinIO. Returns the
    storage_key to send back in the confirm step below.
    """
    ensure_company_access(db, current_user, company_id)
    evidence_item_id, storage_key, upload_url, upload_fields = create_presigned_upload(
        db, company_id, payload.file_name, payload.mime_type, payload.file_size
    )
    return PresignResponse(
        upload_url=upload_url,
        storage_key=storage_key,
        evidence_item_id=evidence_item_id,
        upload_method="POST",
        upload_fields=upload_fields,
        max_file_size_bytes=MAX_EVIDENCE_FILE_SIZE_BYTES,
    )


@router.post("/confirm/{evidence_item_id}", status_code=201)
def confirm_upload(
    evidence_item_id: str,
    payload: EvidenceItemConfirm,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Step 2: client confirms the file was PUT to MinIO successfully. Creates
    the EvidenceItem row and runs the auto-link logic across matching
    AuditControl rows in the same company.
    """
    ensure_company_access(db, current_user, payload.company_id)
    if get_role_value(current_user) != "admin" and payload.uploaded_by != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="uploaded_by must match the authenticated user.",
        )
    return confirm_evidence_upload(db, evidence_item_id, payload)


@router.get("/presign-download/{evidence_item_id}")
def presign_evidence_download(
    evidence_item_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Returns a temporary (15 min) MinIO download URL for preview / download."""
    evidence = _get_evidence_or_404(db, evidence_item_id)
    ensure_company_access(db, current_user, evidence.company_id)
    return get_presigned_download(db, evidence_item_id)


@router.get("/company/{company_id}", response_model=list[EvidenceItemResponse])
def fetch_company_evidence(
    company_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """The company's evidence library, for the 'reuse existing evidence?' picker."""
    ensure_company_access(db, current_user, company_id)
    return get_company_evidence(db, company_id)


@router.get("/audit-control/{audit_control_id}", response_model=list[AuditControlEvidenceResponse])
def fetch_evidence_for_audit_control(
    audit_control_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ac = _get_audit_control_or_404(db, audit_control_id)
    ensure_audit_control_access(db, current_user, ac)
    return get_evidence_for_audit_control(db, audit_control_id)


@router.get("/batch", response_model=list[AuditControlEvidenceResponse])
def fetch_evidence_batch(
    audit_control_ids: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ids = [x.strip() for x in audit_control_ids.split(",") if x.strip()]
    if not ids:
        return []
    if get_role_value(current_user) == "admin":
        return get_evidence_for_multiple_controls(db, ids)

    controls = db.query(AuditControl).filter(AuditControl.id.in_(ids)).all()
    allowed_ids: list[str] = []
    for ac in controls:
        try:
            ensure_audit_control_access(db, current_user, ac)
            allowed_ids.append(ac.id)
        except HTTPException:
            continue
    if not allowed_ids:
        return []
    return get_evidence_for_multiple_controls(db, allowed_ids)


@router.post("/link", response_model=AuditControlEvidenceResponse, status_code=201)
def link_evidence(
    payload: AuditControlEvidenceLink,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Manually attach an existing evidence item to an audit control."""
    ac = _get_audit_control_or_404(db, payload.audit_control_id)
    ensure_audit_control_access(db, current_user, ac)
    evidence = _get_evidence_or_404(db, payload.evidence_item_id)
    ensure_company_access(db, current_user, evidence.company_id)
    return manually_link_evidence(db, payload)


@router.delete("/link/{audit_control_evidence_id}", status_code=204)
def remove_evidence_link(
    audit_control_evidence_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    link = (
        db.query(AuditControlEvidence)
        .filter(AuditControlEvidence.id == audit_control_evidence_id)
        .first()
    )
    if not link:
        raise HTTPException(status_code=404, detail="Link not found")
    ac = _get_audit_control_or_404(db, link.audit_control_id)
    ensure_audit_control_access(db, current_user, ac)
    return unlink_evidence(db, audit_control_evidence_id)


@router.put("/{evidence_item_id}", response_model=EvidenceItemResponse)
def edit_evidence_item(
    evidence_item_id: str,
    payload: EvidenceItemUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_auditor),
):
    evidence = _get_evidence_or_404(db, evidence_item_id)
    ensure_company_access(db, current_user, evidence.company_id)
    return update_evidence_item(db, evidence_item_id, payload)


@router.put("/{evidence_item_id}/auditor-notes", response_model=EvidenceItemResponse)
def edit_auditor_notes(
    evidence_item_id: str,
    payload: EvidenceItemUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_auditor),
):
    evidence = _get_evidence_or_404(db, evidence_item_id)
    ensure_company_access(db, current_user, evidence.company_id)
    return update_auditor_notes(db, evidence_item_id, payload)


@router.put("/{evidence_item_id}/client-feedback", response_model=EvidenceItemResponse)
def edit_client_feedback(
    evidence_item_id: str,
    payload: EvidenceItemUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_auditor),
):
    evidence = _get_evidence_or_404(db, evidence_item_id)
    ensure_company_access(db, current_user, evidence.company_id)
    return update_client_feedback(db, evidence_item_id, payload.client_feedback)


@router.delete("/{evidence_item_id}")
def remove_evidence_item(
    evidence_item_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    evidence = _get_evidence_or_404(db, evidence_item_id)
    ensure_company_access(db, current_user, evidence.company_id)
    if get_role_value(current_user) == "client" and str(evidence.status).strip().lower() == "approved":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Approved evidence cannot be deleted or replaced by a client.",
        )
    return delete_evidence_item(db, evidence_item_id)
