from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database_dependency import get_db
from app.models.user import User
from app.schemas.user_schema import (
    UserCreate,
    UserResponse,
    UserUpdate,
    UserAdminCompanyUpdate,
)
from app.services.user_service import (
    create_user,
    get_all_users,
    get_user_by_id,
    update_user,
    admin_reassign_user_company,
    delete_user,
)
from app.utils.security import get_current_user, get_role_value, require_admin

router = APIRouter(
    prefix="/user",
    tags=["User"],
)


@router.post("/", response_model=UserResponse, status_code=201, dependencies=[Depends(require_admin)])
def add_user(
    user: UserCreate,
    db: Session = Depends(get_db),
):
    return create_user(db, user)


@router.get("/", response_model=list[UserResponse], dependencies=[Depends(require_admin)])
def fetch_users(
    db: Session = Depends(get_db),
):
    return get_all_users(db)


@router.get("/{user_id}", response_model=UserResponse)
def fetch_user(
    user_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if get_role_value(current_user) != "admin" and current_user.id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only view your own profile.",
        )
    return get_user_by_id(db, user_id)


@router.put("/{user_id}", response_model=UserResponse)
def edit_user(
    user_id: str,
    user: UserUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    is_admin = get_role_value(current_user) == "admin"
    if not is_admin and current_user.id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only update your own profile.",
        )
    if not is_admin and user.role is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only an administrator can change user roles.",
        )
    return update_user(db, user_id, user)


@router.put("/{user_id}/reassign-company", response_model=UserResponse, dependencies=[Depends(require_admin)])
def reassign_company(
    user_id: str,
    company_data: UserAdminCompanyUpdate,
    db: Session = Depends(get_db),
):
    return admin_reassign_user_company(db, user_id, company_data)


@router.delete("/{user_id}", status_code=204, dependencies=[Depends(require_admin)])
def remove_user(
    user_id: str,
    db: Session = Depends(get_db),
):
    return delete_user(db, user_id)
