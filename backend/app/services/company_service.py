from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.company import Company


def create_company(db: Session, company_data):
    existing_company = db.query(Company).filter(
        (Company.company_name == company_data.company_name)
        | (Company.registration_no == company_data.registration_no)
    ).first()

    if existing_company:
        raise HTTPException(
            status_code=409,
            detail="Company with this name or registration number already exists",
        )

    company = Company(
        company_name=company_data.company_name,
        registration_no=company_data.registration_no,
    )

    db.add(company)
    db.commit()
    db.refresh(company)

    return company


def get_all_companies(db: Session):
    return db.query(Company).all()


def get_company_by_id(db: Session, company_id: str):
    company = db.query(Company).filter(Company.id == company_id).first()

    if not company:
        raise HTTPException(
            status_code=404,
            detail="Company not found",
        )

    return company


def update_company(db: Session, company_id: str, company_data):
    company = db.query(Company).filter(Company.id == company_id).first()

    if not company:
        raise HTTPException(
            status_code=404,
            detail="Company not found",
        )

    update_dict = company_data.model_dump(exclude_unset=True)
    new_name = update_dict.get("company_name")
    new_reg = update_dict.get("registration_no")

    if new_name and new_name != company.company_name:
        if db.query(Company).filter(Company.company_name == new_name, Company.id != company_id).first():
            raise HTTPException(status_code=409, detail="Another company with this name already exists")

    if new_reg and new_reg != company.registration_no:
        if db.query(Company).filter(Company.registration_no == new_reg, Company.id != company_id).first():
            raise HTTPException(status_code=409, detail="Another company with this registration number already exists")

    for key, value in update_dict.items():
        if hasattr(company, key) and value is not None:
            setattr(company, key, value)

    db.commit()
    db.refresh(company)

    return company


def delete_company(db: Session, company_id: str):
    company = db.query(Company).filter(Company.id == company_id).first()

    if not company:
        raise HTTPException(
            status_code=404,
            detail="Company not found",
        )

    try:
        db.delete(company)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Cannot delete company with existing users, audit frameworks, or evidence files.",
        )

    return None
