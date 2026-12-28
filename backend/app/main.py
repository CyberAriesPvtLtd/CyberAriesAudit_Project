from contextlib import asynccontextmanager
import logging
import traceback
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.config import CORS_ORIGINS, DEBUG
from app.database import Base, engine, SessionLocal
from app.utils.seed import seed_default_admin
from app.utils.seed_controls import seed_controls
from app.utils.seed_report_controls import seed_report_controls

# Import Models
from app.models import (
    Company,
    User,
    AuditFramework,
    Controls,
    AuditControl,
    EvidenceItem,
    AuditControlEvidence,
    ControlCrossReference,
    GeneratedReport,
)

# Import Routers
from app.routers.company_router import router as company_router
from app.routers.user_router import router as user_router
from app.routers.auth_router import router as auth_router
from app.routers.audit_framework_router import router as audit_framework_router
from app.routers.controls_router import router as controls_router
from app.routers.audit_control_router import router as audit_control_router
from app.routers.evidence_files_router import router as evidence_files_router
from app.routers.report_router import router as report_router

from app.migrations.add_evaluation_columns import run_migration
from app.services.audit_framework_service import sync_all_framework_statuses
from app.services.report_service import migrate_json_registry_to_db
from app.services.storage_service import ensure_bucket_exists

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Create all database tables and ensure evaluation columns exist
    Base.metadata.create_all(bind=engine)
    run_migration()

    # Seed default admin user and sync controls from Excel files
    with SessionLocal() as db:
        seed_default_admin(db)
        print("[CyberAries] Syncing controls from Excel files...")
        seed_controls(db)
        print("[CyberAries] Syncing report metadata from report_control Excel files...")
        seed_report_controls(db)
        migrated_reports = migrate_json_registry_to_db(db)
        if migrated_reports:
            print(f"[CyberAries] Migrated {migrated_reports} report record(s) into PostgreSQL.")
        synced_count = sync_all_framework_statuses(db)
        print(f"[CyberAries] Synced status for {synced_count} audit framework(s).")

    try:
        print("[CyberAries] Ensuring MinIO bucket exists...")
        ensure_bucket_exists()
    except Exception as exc:
        logger.warning("[CyberAries] MinIO bucket check skipped/failed at startup: %s", exc)

    yield


app = FastAPI(
    title="Aries Audit Backend",
    version="1.0.0",
    lifespan=lifespan,
)

allow_all_origins = CORS_ORIGINS == ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=not allow_all_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register Routers
app.include_router(auth_router)
app.include_router(company_router)
app.include_router(user_router)
app.include_router(audit_framework_router)
app.include_router(controls_router)
app.include_router(audit_control_router)
app.include_router(evidence_files_router)
app.include_router(report_router)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    tb = traceback.format_exc()
    print("SERVER ERROR TRACEBACK:", tb)
    content = {"detail": str(exc) if DEBUG else "Internal server error"}
    if DEBUG:
        content["traceback"] = tb
    return JSONResponse(status_code=500, content=content)


@app.get("/")
def home():
    return {
        "message": "Aries Audit Backend is Running"
    }


@app.get("/test-db")
def test_db():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {
            "message": "PostgreSQL Connected Successfully"
        }
    except Exception as e:
        return JSONResponse(
            status_code=503,
            content={"error": str(e)},
        )