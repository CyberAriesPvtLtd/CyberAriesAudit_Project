from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database_dependency import get_db
from app.models.user import User
from app.schemas.auth_schema import LoginRequest, LoginResponse, ChangePasswordRequest
from app.services.auth_service import authenticate_user, change_user_password
from app.utils.security import get_current_user, get_role_value

router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)

@router.post("/login", response_model=LoginResponse)
def login(login_data: LoginRequest, db: Session = Depends(get_db)):
    return authenticate_user(db, login_data)

@router.put("/change-password/{user_id}")
def change_password(
    user_id: str,
    password_data: ChangePasswordRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.id != user_id and get_role_value(current_user) != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only change your own password.",
        )
    return change_user_password(db, user_id, password_data)
