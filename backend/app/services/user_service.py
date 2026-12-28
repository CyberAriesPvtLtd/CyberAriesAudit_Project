from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.company import Company
from app.models.user import User
from app.utils.security import get_password_hash


def create_user(db: Session, user_data):
    user_email = getattr(user_data, "email", getattr(user_data, "email_id", None))
    existing_user = db.query(User).filter(
        (User.username == user_data.username) | (User.email_id == user_email)
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=409,
            detail="Username or Email already exists",
        )

    company_id = getattr(user_data, "company_id", None)
    if company_id:
        company = db.query(Company).filter(Company.id == company_id).first()
        if not company:
            raise HTTPException(
                status_code=404,
                detail="Company not found",
            )

    user = User(
        name=user_data.name,
        email_id=user_email,
        username=user_data.username,
        password=get_password_hash(user_data.password),
        role=user_data.role,
        company_id=company_id,
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    return user


def get_all_users(db: Session):
    return db.query(User).all()


def get_user_by_id(db: Session, user_id: str):
    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found",
        )

    return user


def update_user(db: Session, user_id: str, user_data):
    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found",
        )

    update_dict = user_data.model_dump(exclude_unset=True)

    if "username" in update_dict and update_dict["username"] != user.username:
        existing_username_user = db.query(User).filter(
            User.username == update_dict["username"], User.id != user_id
        ).first()
        if existing_username_user:
            raise HTTPException(
                status_code=409,
                detail="Username is already in use by another user",
            )

    if "email" in update_dict:
        new_email = update_dict["email"]
        existing_email_user = db.query(User).filter(
            User.email_id == new_email, User.id != user_id
        ).first()
        if existing_email_user:
            raise HTTPException(
                status_code=409,
                detail="Email is already in use by another user",
            )
        update_dict["email_id"] = update_dict.pop("email")

    if "password" in update_dict:
        update_dict["password"] = get_password_hash(update_dict["password"])

    for key, value in update_dict.items():
        if hasattr(user, key):
            setattr(user, key, value)

    db.commit()
    db.refresh(user)

    return user


def admin_reassign_user_company(db: Session, user_id: str, company_data):
    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found",
        )

    company_id = company_data.company_id
    if company_id:
        company = db.query(Company).filter(Company.id == company_id).first()
        if not company:
            raise HTTPException(
                status_code=404,
                detail="Company not found",
            )

    user.company_id = company_id
    db.commit()
    db.refresh(user)

    return user


def delete_user(db: Session, user_id: str):
    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found",
        )

    try:
        db.delete(user)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Cannot delete user referenced by existing controls or evidence records.",
        )

    return None
