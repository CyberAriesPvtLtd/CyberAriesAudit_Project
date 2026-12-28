from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database_dependency import get_db
from app.models.audit_framework import AuditFramework
from app.models.user import User
from app.schemas.audit_framework_schema import (
    AuditFrameworkCreate,
    AuditFrameworkResponse,
    AuditFrameworkUpdate,
)
from app.services.audit_framework_service import (
    create_audit_framework,
    get_all_audit_frameworks,
    get_audit_frameworks_by_company,
    get_audit_framework_by_id,
    update_audit_framework,
    delete_audit_framework,
)
from app.utils.security import (
    ensure_company_access,
    ensure_framework_access,
    get_auditor_framework_ids,
    get_current_user,
    get_role_value,
    require_admin,
)

router = APIRouter(
    prefix="/audit-framework",
    tags=["Audit Framework"],
)


@router.post("/", response_model=AuditFrameworkResponse, status_code=201, dependencies=[Depends(require_admin)])
def add_audit_framework(
    audit_framework: AuditFrameworkCreate,
    db: Session = Depends(get_db),
):
    return create_audit_framework(db, audit_framework)


@router.get("/", response_model=list[AuditFrameworkResponse])
def fetch_audit_frameworks(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    role = get_role_value(current_user)
    if role == "admin":
        return get_all_audit_frameworks(db)
    if role == "client":
        if not current_user.company_id:
            return []
        return get_audit_frameworks_by_company(db, current_user.company_id)
    if role == "auditor":
        fw_ids = get_auditor_framework_ids(db, current_user)
        if not fw_ids:
            return []
        return (
            db.query(AuditFramework)
            .filter(AuditFramework.id.in_(fw_ids))
            .order_by(AuditFramework.created_at.desc())
            .all()
        )
    return []


@router.get("/company/{company_id}", response_model=list[AuditFrameworkResponse])
def fetch_audit_frameworks_by_company(
    company_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ensure_company_access(db, current_user, company_id)
    frameworks = get_audit_frameworks_by_company(db, company_id)
    if get_role_value(current_user) == "auditor":
        fw_ids = get_auditor_framework_ids(db, current_user)
        return [fw for fw in frameworks if fw.id in fw_ids]
    return frameworks


@router.get("/{audit_framework_id}", response_model=AuditFrameworkResponse)
def fetch_audit_framework(
    audit_framework_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    framework = get_audit_framework_by_id(db, audit_framework_id)
    ensure_framework_access(db, current_user, framework)
    return framework


@router.put("/{audit_framework_id}", response_model=AuditFrameworkResponse, dependencies=[Depends(require_admin)])
def edit_audit_framework(
    audit_framework_id: str,
    audit_framework: AuditFrameworkUpdate,
    db: Session = Depends(get_db),
):
    return update_audit_framework(db, audit_framework_id, audit_framework)


@router.delete("/{audit_framework_id}", status_code=204, dependencies=[Depends(require_admin)])
def remove_audit_framework(
    audit_framework_id: str,
    db: Session = Depends(get_db),
):
    return delete_audit_framework(db, audit_framework_id)
