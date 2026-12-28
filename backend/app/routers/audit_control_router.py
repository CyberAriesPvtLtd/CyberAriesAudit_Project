from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload

from app.database_dependency import get_db
from app.models.audit_control import AuditControl
from app.models.audit_framework import AuditFramework
from app.models.controls import Controls
from app.models.user import User
from app.schemas.audit_control_schema import (
    AuditControlCreate,
    AuditControlUpdate,
    AuditControlEvaluate,
    AuditControlResponse,
    AISynthesizeRequest,
    AISynthesizeResponse,
)
from app.services.audit_control_service import (
    create_audit_control,
    get_all_audit_controls,
    get_audit_control_by_id,
    get_audit_controls_by_framework,
    update_audit_control,
    delete_audit_control,
    evaluate_audit_control,
    synthesize_control_ai,
)
from app.services.audit_framework_service import get_audit_framework_by_id
from app.utils.security import (
    ensure_audit_control_access,
    ensure_framework_access,
    get_auditor_framework_ids,
    get_current_user,
    get_role_value,
    require_admin,
    require_auditor,
)

router = APIRouter(
    prefix="/audit-control",
    tags=["Audit Control"],
)


@router.post("/", response_model=AuditControlResponse, dependencies=[Depends(require_admin)], status_code=201)
def add_audit_control(
    audit_control: AuditControlCreate,
    db: Session = Depends(get_db),
):
    return create_audit_control(db, audit_control)


@router.get("/", response_model=list[AuditControlResponse])
def fetch_audit_controls(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    role = get_role_value(current_user)
    if role == "admin":
        return get_all_audit_controls(db)

    query = (
        db.query(AuditControl)
        .outerjoin(Controls, AuditControl.control_id == Controls.id)
        .options(joinedload(AuditControl.control))
    )

    if role == "client":
        if not current_user.company_id:
            return []
        query = query.join(AuditFramework, AuditControl.framework_id == AuditFramework.id).filter(
            AuditFramework.company_id == current_user.company_id
        )
    elif role == "auditor":
        fw_ids = get_auditor_framework_ids(db, current_user)
        if fw_ids:
            query = query.filter(
                (AuditControl.assigned_to == current_user.id)
                | (AuditControl.framework_id.in_(fw_ids))
            )
        else:
            query = query.filter(AuditControl.assigned_to == current_user.id)
    else:
        return []

    return query.order_by(
        Controls.created_at.asc().nulls_last(),
        Controls.control_id.asc().nulls_last(),
        AuditControl.created_at.asc(),
    ).all()


@router.get("/framework/{framework_id}", response_model=list[AuditControlResponse])
def fetch_audit_controls_by_framework(
    framework_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    framework = get_audit_framework_by_id(db, framework_id)
    ensure_framework_access(db, current_user, framework)
    return get_audit_controls_by_framework(db, framework_id)


@router.get("/{audit_control_id}", response_model=AuditControlResponse)
def fetch_audit_control(
    audit_control_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    audit_control = get_audit_control_by_id(db, audit_control_id)
    ensure_audit_control_access(db, current_user, audit_control)
    return audit_control


@router.put("/{audit_control_id}", response_model=AuditControlResponse, dependencies=[Depends(require_admin)])
def edit_audit_control(
    audit_control_id: str,
    audit_control: AuditControlUpdate,
    db: Session = Depends(get_db),
):
    return update_audit_control(db, audit_control_id, audit_control)


@router.patch("/{audit_control_id}/evaluate", response_model=AuditControlResponse)
def evaluate_control(
    audit_control_id: str,
    evaluation: AuditControlEvaluate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_auditor),
):
    return evaluate_audit_control(
        db,
        audit_control_id,
        evaluation,
        current_user,
    )


@router.post("/{audit_control_id}/ai-synthesize", response_model=AISynthesizeResponse)
def ai_synthesize_control(
    audit_control_id: str,
    payload: AISynthesizeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_auditor),
):
    return synthesize_control_ai(
        db=db,
        audit_control_id=audit_control_id,
        raw_note=payload.raw_note or "",
        compliance_status=payload.compliance_status or "Non-Compliant",
        current_user=current_user,
        refresh_count=payload.refresh_count or 0,
    )


@router.delete("/{audit_control_id}", status_code=204, dependencies=[Depends(require_admin)])
def remove_audit_control(
    audit_control_id: str,
    db: Session = Depends(get_db),
):
    return delete_audit_control(db, audit_control_id)
