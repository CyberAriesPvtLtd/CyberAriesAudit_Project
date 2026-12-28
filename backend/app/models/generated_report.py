from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, ForeignKey, String
from app.database import Base


class GeneratedReport(Base):
    """Persistent registry of generated DOCX reports (replaces local reports_registry.json)."""

    __tablename__ = "generated_reports"

    id = Column(String(64), primary_key=True)
    framework_id = Column(
        String(30),
        ForeignKey("audit_framework.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name = Column(String, nullable=False)
    filename = Column(String, nullable=False)
    period = Column(String, nullable=True)
    status = Column(String, nullable=False, default="Draft")
    date = Column(String, nullable=False)
    download_url = Column(String, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), nullable=True)

    def to_dict(self) -> dict:
        data = {
            "id": self.id,
            "name": self.name,
            "filename": self.filename,
            "period": self.period,
            "status": self.status,
            "date": self.date,
            "framework_id": self.framework_id,
            "frameworkId": self.framework_id,
            "download_url": self.download_url,
        }
        if self.updated_at is not None:
            data["updated_at"] = self.updated_at.strftime("%Y-%m-%d %H:%M:%S")
        return data
