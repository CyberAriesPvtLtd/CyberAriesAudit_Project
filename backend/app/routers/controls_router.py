from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from sqlalchemy.orm import Session
from pathlib import Path
import shutil

from app.config import MAX_EXCEL_UPLOAD_BYTES, MAX_EXCEL_UPLOAD_MB
from app.database_dependency import get_db
from app.schemas.controls_schema import (
    ControlsCreate,
    ControlsResponse,
    ControlsUpdate,
)
from app.services.controls_service import (
    create_control,
    get_all_controls,
    get_control_by_id,
    update_control,
    delete_control,
)
from app.services import report_service
from app.utils.security import get_current_user, require_admin
from app.utils.seed_controls import seed_controls, CONTROLS_DIR
from app.utils.seed_report_controls import seed_report_controls, REPORT_CONTROLS_DIR

router = APIRouter(
    prefix="/controls",
    tags=["Controls"],
)


@router.post("/", response_model=ControlsResponse, status_code=201, dependencies=[Depends(require_admin)])
def add_control(
    control: ControlsCreate,
    db: Session = Depends(get_db),
):
    return create_control(db, control)


@router.get("/", response_model=list[ControlsResponse], dependencies=[Depends(get_current_user)])
def fetch_controls(
    audit_type: str | None = None,
    audit_category: str | None = None,
    audit_subcategory: str | None = None,
    db: Session = Depends(get_db),
):
    return get_all_controls(db, audit_type, audit_category, audit_subcategory)


@router.get("/{id}", response_model=ControlsResponse, dependencies=[Depends(get_current_user)])
def fetch_control(
    id: str,
    db: Session = Depends(get_db),
):
    return get_control_by_id(db, id)


@router.put("/{id}", response_model=ControlsResponse, dependencies=[Depends(require_admin)])
def edit_control(
    id: str,
    control: ControlsUpdate,
    db: Session = Depends(get_db),
):
    return update_control(db, id, control)


@router.delete("/{id}", status_code=204, dependencies=[Depends(require_admin)])
def remove_control(
    id: str,
    db: Session = Depends(get_db),
):
    return delete_control(db, id)


def _save_bounded_upload(upload: UploadFile, dest: Path) -> None:
    """Stream upload to disk while enforcing MAX_EXCEL_UPLOAD_BYTES."""
    written = 0
    chunk_size = 64 * 1024
    try:
        with open(dest, "wb") as buffer:
            while True:
                chunk = upload.file.read(chunk_size)
                if not chunk:
                    break
                written += len(chunk)
                if written > MAX_EXCEL_UPLOAD_BYTES:
                    raise HTTPException(
                        status_code=413,
                        detail=f"Excel file exceeds the maximum allowed size of {MAX_EXCEL_UPLOAD_MB} MB.",
                    )
                buffer.write(chunk)
    except HTTPException:
        dest.unlink(missing_ok=True)
        raise
    except Exception as e:
        dest.unlink(missing_ok=True)
        raise HTTPException(
            status_code=500,
            detail=f"Failed to save file: {str(e)}",
        )


@router.post("/upload-excel", dependencies=[Depends(require_admin)])
def upload_controls_excel(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """
    Upload an Excel (.xlsx) file of controls.
    The file is saved to backend/app/data/controls/ and then parsed +
    seeded into the database.
    """
    safe_name = Path(file.filename or "").name
    if not safe_name or not safe_name.lower().endswith(".xlsx"):
        raise HTTPException(
            status_code=400,
            detail="Only .xlsx files are supported.",
        )

    CONTROLS_DIR.mkdir(parents=True, exist_ok=True)
    dest = CONTROLS_DIR / safe_name

    _save_bounded_upload(file, dest)

    try:
        result = seed_controls(db)
        report_sync = seed_report_controls(db)
        report_service.invalidate_all_report_caches()
    except ValueError as e:
        dest.unlink(missing_ok=True)
        raise HTTPException(
            status_code=422,
            detail=f"Failed to parse Excel file: {str(e)}",
        )
    except Exception as e:
        dest.unlink(missing_ok=True)
        raise HTTPException(
            status_code=422,
            detail=f"Failed to process Excel file: {str(e)}",
        )

    return {
        "message": f"Successfully processed {safe_name}",
        "file_saved": safe_name,
        **result,
        "report_sync": report_sync,
    }


@router.post("/upload-report-excel", dependencies=[Depends(require_admin)])
def upload_report_controls_excel(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """
    Upload a GRC report-generation Excel (.xlsx) sheet.
    Saves to backend/app/data/report_control/ and syncs static report columns
    onto existing matching rows in the `controls` table.
    """
    safe_name = Path(file.filename or "").name
    if not safe_name or not safe_name.lower().endswith(".xlsx"):
        raise HTTPException(
            status_code=400,
            detail="Only .xlsx files are supported.",
        )

    REPORT_CONTROLS_DIR.mkdir(parents=True, exist_ok=True)
    dest = REPORT_CONTROLS_DIR / safe_name

    _save_bounded_upload(file, dest)

    try:
        result = seed_report_controls(db)
    except ValueError as e:
        dest.unlink(missing_ok=True)
        raise HTTPException(
            status_code=422,
            detail=f"Failed to parse report Excel file: {str(e)}",
        )
    except Exception as e:
        dest.unlink(missing_ok=True)
        raise HTTPException(
            status_code=422,
            detail=f"Failed to process report Excel file: {str(e)}",
        )

    return {
        "message": f"Successfully processed report metadata from {safe_name}",
        "file_saved": safe_name,
        **result,
    }
