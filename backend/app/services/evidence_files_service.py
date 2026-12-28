from datetime import datetime, timezone
from pathlib import Path
from fastapi import HTTPException
from sqlalchemy.orm import Session, joinedload

from app.config import MAX_EVIDENCE_FILE_SIZE_BYTES, MAX_EVIDENCE_FILE_SIZE_MB
from app.models.audit_control import AuditControl
from app.models.audit_control_evidence import AuditControlEvidence
from app.models.company import Company
from app.models.control_cross_reference import ControlCrossReference
from app.models.evidence_files import EvidenceItem
from app.models.user import User
from app.services import storage_service
from app.utils.nanoid import generate_evidence_file_id

ALLOWED_EVIDENCE_MIME_MAP = {
    "pdf": {"application/pdf"},
    "doc": {"application/msword", "application/octet-stream"},
    "docx": {
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/octet-stream",
    },
    "png": {"image/png"},
    "jpg": {"image/jpeg", "image/jpg", "image/pjpeg"},
    "jpeg": {"image/jpeg", "image/jpg", "image/pjpeg"},
    "zip": {
        "application/zip",
        "application/x-zip-compressed",
        "application/x-zip",
        "multipart/x-zip",
        "application/octet-stream",
    },
}


def _validate_evidence_file_metadata(file_name: str, mime_type: str | None) -> str:
    ext = Path(file_name or "").suffix.lower().lstrip(".")
    if not ext or ext not in ALLOWED_EVIDENCE_MIME_MAP:
        allowed = ", ".join(sorted(ALLOWED_EVIDENCE_MIME_MAP.keys())).upper()
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format. Allowed formats: {allowed}.",
        )
    normalized_mime = (mime_type or "").strip().lower().split(";", 1)[0]
    if normalized_mime and normalized_mime not in ALLOWED_EVIDENCE_MIME_MAP[ext]:
        raise HTTPException(
            status_code=400,
            detail=f"MIME type '{normalized_mime}' does not match '.{ext}' extension.",
        )
    return ext


def create_presigned_upload(
    db: Session,
    company_id: str,
    file_name: str,
    mime_type: str | None,
    file_size: int | None = None,
):
    """
    Step 1 of upload: validate file metadata & size, then generate an id,
    storage key, and S3 presigned POST policy enforcing the max file size.
    """
    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")

    _validate_evidence_file_metadata(file_name, mime_type)

    if file_size is not None:
        if file_size <= 0:
            raise HTTPException(status_code=400, detail="File cannot be empty.")
        if file_size > MAX_EVIDENCE_FILE_SIZE_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"File limit exceeded. Maximum allowed size is {MAX_EVIDENCE_FILE_SIZE_MB} MB.",
            )

    evidence_item_id = generate_evidence_file_id()
    storage_key = storage_service.build_storage_key(company_id, evidence_item_id, file_name)
    upload_url, upload_fields = storage_service.get_presigned_post_upload(
        storage_key=storage_key,
        mime_type=mime_type,
        max_size_bytes=MAX_EVIDENCE_FILE_SIZE_BYTES,
    )

    return evidence_item_id, storage_key, upload_url, upload_fields


def confirm_evidence_upload(db: Session, evidence_item_id: str, data):
    """
    Step 2 of upload: confirm the file was PUT to MinIO, create EvidenceItem,
    and link to the direct AuditControl plus any ControlCrossReference targets.
    """
    user = db.query(User).filter(User.id == data.uploaded_by).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    company = db.query(Company).filter(Company.id == data.company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")

    _validate_evidence_file_metadata(data.file_name, data.mime_type)

    expected_prefix = f"evidence/{data.company_id}/{evidence_item_id}/"
    if not data.storage_key.startswith(expected_prefix) or ".." in data.storage_key:
        raise HTTPException(
            status_code=400,
            detail="Invalid storage_key for this company or evidence item.",
        )

    existing_ev = db.query(EvidenceItem).filter(
        (EvidenceItem.id == evidence_item_id) | (EvidenceItem.storage_key == data.storage_key)
    ).first()
    if existing_ev:
        raise HTTPException(status_code=409, detail="Evidence item already confirmed.")

    uploaded_ac = None
    if data.audit_control_id:
        uploaded_ac = (
            db.query(AuditControl)
            .options(joinedload(AuditControl.audit_framework), joinedload(AuditControl.control))
            .filter(AuditControl.id == data.audit_control_id)
            .first()
        )
        if not uploaded_ac:
            raise HTTPException(status_code=404, detail="Audit Control not found")
        if uploaded_ac.audit_framework and uploaded_ac.audit_framework.company_id != data.company_id:
            raise HTTPException(
                status_code=403,
                detail="Audit Control does not belong to the specified company.",
            )

    obj_stat = storage_service.get_object_stat(data.storage_key)
    if obj_stat is None:
        raise HTTPException(
            status_code=400,
            detail="Upload not found in storage. The presigned upload may have failed or expired.",
        )

    actual_size = int(obj_stat.get("size") or 0)
    if actual_size <= 0:
        storage_service.delete_object(data.storage_key)
        raise HTTPException(status_code=400, detail="Uploaded file cannot be empty.")
    if actual_size > MAX_EVIDENCE_FILE_SIZE_BYTES:
        storage_service.delete_object(data.storage_key)
        raise HTTPException(
            status_code=413,
            detail=f"Uploaded file exceeds the {MAX_EVIDENCE_FILE_SIZE_MB} MB limit and was removed.",
        )

    evidence = EvidenceItem(
        id=evidence_item_id,
        file_name=storage_service.sanitize_file_name(data.file_name),
        storage_key=data.storage_key,
        file_size=actual_size,
        mime_type=data.mime_type or obj_stat.get("content_type"),
        status="Pending Review",
        is_superseded=False,
        company_id=data.company_id,
        uploaded_by=data.uploaded_by,
    )
    db.add(evidence)
    db.flush()

    links_created = []

    if uploaded_ac:
        links_created.append(
            _link_evidence_to_control(
                db,
                evidence.id,
                uploaded_ac.id,
                linked_by_type="manual",
                linked_by_user=data.uploaded_by,
            )
        )

        # Auto-link using GRC Cross-Mapping when ControlCrossReference data is present
        uploaded_control = uploaded_ac.control
        if uploaded_control:
            cross_refs = db.query(ControlCrossReference).filter(
                ControlCrossReference.source_control_code == uploaded_control.control_id
            ).all()
            target_codes = [cr.target_control_code for cr in cross_refs]

            if target_codes:
                matching_audit_controls = (
                    db.query(AuditControl)
                    .join(AuditControl.control)
                    .join(AuditControl.audit_framework)
                    .filter(
                        AuditControl.control.has(
                            AuditControl.control.property.mapper.class_.control_id.in_(target_codes)
                        ),
                        AuditControl.audit_framework.has(company_id=data.company_id),
                    )
                    .all()
                )

                for target_ac in matching_audit_controls:
                    links_created.append(
                        _link_evidence_to_control(
                            db,
                            evidence.id,
                            target_ac.id,
                            linked_by_type="auto",
                            linked_by_user=None,
                        )
                    )

    db.commit()
    db.refresh(evidence)

    return {
        "evidence": evidence,
        "linked_audit_control_ids": [link.audit_control_id for link in links_created if link],
    }


def _link_evidence_to_control(
    db: Session,
    evidence_item_id: str,
    audit_control_id: str,
    linked_by_type: str,
    linked_by_user,
):
    """Idempotent: does nothing if this exact link already exists."""
    existing = (
        db.query(AuditControlEvidence)
        .filter(
            AuditControlEvidence.evidence_item_id == evidence_item_id,
            AuditControlEvidence.audit_control_id == audit_control_id,
        )
        .first()
    )
    if existing:
        return existing

    link = AuditControlEvidence(
        audit_control_id=audit_control_id,
        evidence_item_id=evidence_item_id,
        linked_by_type=linked_by_type,
        linked_by_user=linked_by_user,
    )
    db.add(link)
    db.flush()
    return link


def get_company_evidence(db: Session, company_id: str):
    return (
        db.query(EvidenceItem)
        .filter(EvidenceItem.company_id == company_id)
        .filter(EvidenceItem.is_superseded == False)
        .order_by(EvidenceItem.created_at.desc())
        .all()
    )


def get_evidence_for_audit_control(db: Session, audit_control_id: str):
    return (
        db.query(AuditControlEvidence)
        .options(joinedload(AuditControlEvidence.evidence_item))
        .join(AuditControlEvidence.evidence_item)
        .filter(AuditControlEvidence.audit_control_id == audit_control_id)
        .filter(EvidenceItem.is_superseded == False)
        .all()
    )


def get_evidence_for_multiple_controls(db: Session, audit_control_ids: list[str]):
    return (
        db.query(AuditControlEvidence)
        .options(
            joinedload(AuditControlEvidence.evidence_item).joinedload(EvidenceItem.user)
        )
        .join(AuditControlEvidence.evidence_item)
        .filter(AuditControlEvidence.audit_control_id.in_(audit_control_ids))
        .filter(EvidenceItem.is_superseded == False)
        .all()
    )


def manually_link_evidence(db: Session, data):
    audit_control = (
        db.query(AuditControl)
        .options(joinedload(AuditControl.audit_framework))
        .filter(AuditControl.id == data.audit_control_id)
        .first()
    )
    if not audit_control:
        raise HTTPException(status_code=404, detail="Audit Control not found")

    evidence = db.query(EvidenceItem).filter(EvidenceItem.id == data.evidence_item_id).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence Item not found")

    if evidence.is_superseded:
        raise HTTPException(status_code=400, detail="Cannot link a superseded evidence item")

    if audit_control.audit_framework and evidence.company_id != audit_control.audit_framework.company_id:
        raise HTTPException(
            status_code=400,
            detail="Evidence Item and Audit Control must belong to the same company",
        )

    link = _link_evidence_to_control(
        db,
        data.evidence_item_id,
        data.audit_control_id,
        linked_by_type="manual",
        linked_by_user=data.linked_by_user,
    )
    db.commit()
    db.refresh(link)
    return link


def unlink_evidence(db: Session, audit_control_evidence_id: str):
    link = (
        db.query(AuditControlEvidence)
        .filter(AuditControlEvidence.id == audit_control_evidence_id)
        .first()
    )

    if not link:
        raise HTTPException(status_code=404, detail="Link not found")

    db.delete(link)
    db.commit()

    return None


def update_evidence_item(db: Session, evidence_item_id: str, data):
    evidence = db.query(EvidenceItem).filter(EvidenceItem.id == evidence_item_id).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence Item not found")

    update_dict = data.model_dump(exclude_unset=True)

    if "reviewed_by" in update_dict and update_dict["reviewed_by"]:
        reviewer = db.query(User).filter(User.id == update_dict["reviewed_by"]).first()
        if not reviewer:
            raise HTTPException(status_code=404, detail="Reviewer user not found")

    if update_dict.get("status") in ["Approved", "Rejected"]:
        evidence.reviewed_at = datetime.now(timezone.utc)

    for key, value in update_dict.items():
        setattr(evidence, key, value)

    db.commit()
    db.refresh(evidence)
    return evidence


def delete_evidence_item(db: Session, evidence_item_id: str):
    evidence = db.query(EvidenceItem).filter(EvidenceItem.id == evidence_item_id).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence Item not found")

    if evidence.status != "Pending Review":
        evidence.is_superseded = True
        db.commit()
        return {"message": "Evidence Item marked as superseded successfully"}

    storage_service.delete_object(evidence.storage_key)
    db.delete(evidence)
    db.commit()

    return {"message": "Evidence Item deleted successfully"}


def get_presigned_download(db: Session, evidence_item_id: str):
    """Generate a temporary (15 min) MinIO download URL for the given evidence item."""
    evidence = db.query(EvidenceItem).filter(EvidenceItem.id == evidence_item_id).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence Item not found")

    download_url = storage_service.get_presigned_download_url(evidence.storage_key)

    return {
        "download_url": download_url,
        "file_name": evidence.file_name,
        "mime_type": evidence.mime_type,
        "file_size": evidence.file_size,
    }


def update_auditor_notes(db: Session, evidence_item_id: str, data):
    evidence = db.query(EvidenceItem).filter(EvidenceItem.id == evidence_item_id).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence Item not found")

    if data.auditor_notes is not None:
        evidence.auditor_notes = data.auditor_notes

    db.commit()
    db.refresh(evidence)
    return evidence


def update_client_feedback(db: Session, evidence_item_id: str, client_feedback: str | None):
    evidence = db.query(EvidenceItem).filter(EvidenceItem.id == evidence_item_id).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence Item not found")

    if client_feedback is not None:
        evidence.client_feedback = client_feedback

    db.commit()
    db.refresh(evidence)
    return evidence
