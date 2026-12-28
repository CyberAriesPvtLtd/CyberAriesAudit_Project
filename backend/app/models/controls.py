from sqlalchemy.orm import relationship
from sqlalchemy.ext.mutable import MutableList
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy import Column, String, Integer, DateTime, Index
from datetime import datetime, timezone

from app.database import Base
from app.utils.nanoid import generate_control_id


class Controls(Base):
    __tablename__ = "controls"

    id = Column(String, primary_key=True, default=generate_control_id)
    audit_type = Column(String, nullable=False)          # e.g. "SEBI CSCRF"
    audit_category = Column(String, nullable=False)      # e.g. "PMS" | "AIF"
    audit_subcategory = Column(String, nullable=False)   # e.g. "Self-Certified RE"
    control_id = Column(String, unique=True, nullable=False) # e.g. CSCRF-AIF-Selfcert-GV.PO.S1
    framework_rules = Column(
        MutableList.as_mutable(ARRAY(String)), 
        nullable=False,
        server_default="{}"
    ) # array of SEBI codes like ["GV.PO.S1", "GV.PO.S2"]
    control_domain = Column(String, nullable=True)       # Governance / Identify / Protect / Detect / Respond / Recover
    control_desc = Column(String, nullable=False)
    primary_evidence = Column(
        MutableList.as_mutable(ARRAY(String)),
        nullable=False,
        server_default="{}",
        default=list,
    )
    secondary_evidence = Column(
        MutableList.as_mutable(ARRAY(String)),
        nullable=False,
        server_default="{}",
        default=list,
    )

    # ── Static report columns (seeded from report_control/*.xlsx) ──
    system_entity = Column(String, nullable=True)              # Col 4: System (RE / Vendor)
    cia_classification = Column(String, nullable=True)         # Col 7: C/I/A
    test_procedure = Column(String, nullable=True)             # Col 8: Test Cases Used
    report_desc = Column(String, nullable=True)                # Col 3: Description of Finding(s) (short canonical title)
    default_root_cause = Column(String, nullable=True)         # Col 9: Default Compliant Root Cause Analysis
    default_impact = Column(String, nullable=True)             # Col 10: Default Compliant Impact Analysis
    default_recommendation = Column(String, nullable=True)     # Col 11: Default Compliant Corrective Measures / Recommendations
    default_remediation_days = Column(Integer, nullable=True)  # Col 12: Default Compliant Days
    default_management_response = Column(String, nullable=True) # Col 13: Default Compliant Management Response
    report_evidence_required = Column(String, nullable=True)   # Col 15: Report-specific Evidence Required text

    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    audit_controls = relationship("AuditControl", back_populates="control")

    # Convenience for display / exports. Read-only — never write through these.
    @property
    def primary_evidence_text(self) -> str:
        return ", ".join(self.primary_evidence or [])

    @property
    def secondary_evidence_text(self) -> str:
        return ", ".join(self.secondary_evidence or [])

    __table_args__ = (
        Index(
            "ix_controls_scope",
            "audit_type",
            "audit_category",
            "audit_subcategory",
        ),
    )