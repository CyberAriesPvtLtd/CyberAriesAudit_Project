from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database_dependency import get_db
from app.models.company import Company
from app.models.user import User
from app.schemas.company_schema import CompanyCreate, CompanyUpdate, CompanyResponse
from app.services.company_service import (
    create_company,
    get_all_companies,
    get_company_by_id,
    update_company,
    delete_company,
)
from app.utils.security import (
    ensure_company_access,
    get_auditor_company_ids,
    get_current_user,
    get_role_value,
    require_admin,
)

router = APIRouter(
    prefix="/company",
    tags=["Company"],
)


@router.post("/", response_model=CompanyResponse, status_code=201, dependencies=[Depends(require_admin)])
def add_company(
    company: CompanyCreate,
    db: Session = Depends(get_db),
):
    return create_company(db, company)


@router.get("/", response_model=list[CompanyResponse])
def fetch_companies(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    role = get_role_value(current_user)
    if role == "admin":
        return get_all_companies(db)
    if role == "client":
        if not current_user.company_id:
            return []
        return db.query(Company).filter(Company.id == current_user.company_id).all()
    if role == "auditor":
        company_ids = get_auditor_company_ids(db, current_user)
        if not company_ids:
            return []
        return db.query(Company).filter(Company.id.in_(company_ids)).all()
    return []


@router.get("/{company_id}", response_model=CompanyResponse)
def fetch_company(
    company_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ensure_company_access(db, current_user, company_id)
    return get_company_by_id(db, company_id)


@router.put("/{company_id}", response_model=CompanyResponse, dependencies=[Depends(require_admin)])
def edit_company(
    company_id: str,
    company: CompanyUpdate,
    db: Session = Depends(get_db),
):
    return update_company(db, company_id, company)


@router.delete("/{company_id}", status_code=204, dependencies=[Depends(require_admin)])
def remove_company(
    company_id: str,
    db: Session = Depends(get_db),
):
    return delete_company(db, company_id)
