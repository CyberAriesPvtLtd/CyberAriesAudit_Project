from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime


class AuditFrameworkCreate(BaseModel):
    audit_type: str
    audit_category: Optional[str] = None
    audit_subcategory: Optional[str] = None
    audit_name: str
    target_fy: str
    status: Optional[str] = "Pending"
    company_id: str = Field(
        validation_alias="companyID",
        serialization_alias="companyID"
    )
    assigned_auditors: Optional[List[str]] = []

    class Config:
        populate_by_name = True


class AuditFrameworkResponse(BaseModel):
    id: str
    audit_type: str
    audit_category: Optional[str] = None
    audit_subcategory: Optional[str] = None
    audit_name: str
    target_fy: str
    status: str
    company_id: str = Field(
        validation_alias="companyID",
        serialization_alias="companyID"
    )
    assigned_auditors: Optional[List[str]] = []
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True
        populate_by_name = True


class AuditFrameworkUpdate(BaseModel):
    audit_type: Optional[str] = None
    audit_category: Optional[str] = None
    audit_subcategory: Optional[str] = None
    audit_name: Optional[str] = None
    target_fy: Optional[str] = None
    status: Optional[str] = None
    company_id: Optional[str] = Field(
        default=None,
        validation_alias="companyID",
        serialization_alias="companyID"
    )
    assigned_auditors: Optional[List[str]] = None

    class Config:
        populate_by_name = True


class AuditFrameworkStatusOverride(BaseModel):
    status: str