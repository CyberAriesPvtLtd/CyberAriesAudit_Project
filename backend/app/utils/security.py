from datetime import datetime, timedelta, timezone
import jwt
import bcrypt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.config import SECRET_KEY, ALGORITHM, ACCESS_TOKEN_EXPIRE_MINUTES
from app.database_dependency import get_db
from app.models.audit_control import AuditControl
from app.models.audit_framework import AuditFramework
from app.models.user import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="auth/login")


def get_role_value(user: User) -> str:
    """Return normalized lowercase role string for a User model."""
    return getattr(user.role, "value", str(user.role)).lower()


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise credentials_exception
    except jwt.PyJWTError:
        raise credentials_exception

    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise credentials_exception
    return user


def require_admin(current_user: User = Depends(get_current_user)):
    if get_role_value(current_user) != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Operation not permitted. Admin role required.",
        )
    return current_user


def require_auditor(current_user: User = Depends(get_current_user)):
    if get_role_value(current_user) not in ["auditor", "admin"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Operation not permitted. Auditor role required.",
        )
    return current_user


def get_auditor_framework_ids(db: Session, user: User) -> set[str]:
    """Return framework IDs where the auditor is assigned on the framework or any control."""
    frameworks = db.query(AuditFramework.id, AuditFramework.assigned_auditors).all()
    fw_ids = {
        fw_id
        for fw_id, assigned in frameworks
        if assigned and user.id in assigned
    }
    ctrl_fw_rows = (
        db.query(AuditControl.framework_id)
        .filter(AuditControl.assigned_to == user.id)
        .distinct()
        .all()
    )
    fw_ids.update(row[0] for row in ctrl_fw_rows if row[0])
    return fw_ids


def get_auditor_company_ids(db: Session, user: User) -> set[str]:
    """Return company IDs accessible to an auditor via direct assignment or frameworks."""
    company_ids: set[str] = set()
    if user.company_id:
        company_ids.add(user.company_id)
    fw_ids = get_auditor_framework_ids(db, user)
    if fw_ids:
        rows = (
            db.query(AuditFramework.company_id)
            .filter(AuditFramework.id.in_(fw_ids))
            .distinct()
            .all()
        )
        company_ids.update(row[0] for row in rows if row[0])
    return company_ids


def ensure_company_access(db: Session, user: User, company_id: str) -> None:
    """Raise 403 if the authenticated user cannot access the specified company."""
    role = get_role_value(user)
    if role == "admin":
        return
    if role == "client":
        if user.company_id and user.company_id == company_id:
            return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this company.",
        )
    if role == "auditor":
        if company_id in get_auditor_company_ids(db, user):
            return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to this company.",
        )
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")


def ensure_framework_access(db: Session, user: User, framework: AuditFramework) -> None:
    """Raise 403 if the authenticated user cannot access the specified AuditFramework."""
    role = get_role_value(user)
    if role == "admin":
        return
    if role == "client":
        if user.company_id and framework.company_id == user.company_id:
            return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this audit framework.",
        )
    if role == "auditor":
        assigned = framework.assigned_auditors or []
        if user.id in assigned:
            return
        has_control = (
            db.query(AuditControl.id)
            .filter(
                AuditControl.framework_id == framework.id,
                AuditControl.assigned_to == user.id,
            )
            .first()
        )
        if has_control:
            return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access this audit framework.",
        )
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")


def ensure_audit_control_access(db: Session, user: User, audit_control: AuditControl) -> None:
    """Raise 403 if the authenticated user cannot access the specified AuditControl."""
    role = get_role_value(user)
    if role == "admin":
        return
    framework = audit_control.audit_framework or (
        db.query(AuditFramework)
        .filter(AuditFramework.id == audit_control.framework_id)
        .first()
    )
    if role == "client":
        if framework and user.company_id and framework.company_id == user.company_id:
            return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this audit control.",
        )
    if role == "auditor":
        if audit_control.assigned_to == user.id:
            return
        fw_auditors = (framework.assigned_auditors if framework else None) or []
        if user.id in fw_auditors and (not audit_control.assigned_to or audit_control.assigned_to == user.id):
            return
        if user.id in fw_auditors:
            # Auditor is assigned at the framework level so can read framework controls
            return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access this audit control.",
        )
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return bcrypt.checkpw(
        plain_password.encode('utf-8'),
        hashed_password.encode('utf-8')
    )


def get_password_hash(password: str) -> str:
    salt = bcrypt.gensalt()
    hashed_bytes = bcrypt.hashpw(password.encode('utf-8'), salt)
    return hashed_bytes.decode('utf-8')


def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt
