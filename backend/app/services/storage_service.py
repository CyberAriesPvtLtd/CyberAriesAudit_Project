"""
Thin wrapper around the MinIO (S3-compatible) SDK. All evidence-storage code
talks to object storage only through this module - nothing else imports the
minio package directly.

Supports local RustFS/MinIO, AWS S3 (e.g. ap-south-1), Oracle Object Storage,
and other S3-compatible providers purely via environment variables.
"""

from datetime import datetime, timedelta, timezone
import logging
from pathlib import Path
import re
from typing import Optional

from minio import Minio
from minio.datatypes import PostPolicy
from minio.error import S3Error

from app.config import (
    MINIO_ENDPOINT,
    MINIO_ACCESS_KEY,
    MINIO_SECRET_KEY,
    MINIO_BUCKET,
    MINIO_SECURE,
    MINIO_REGION,
    MAX_EVIDENCE_FILE_SIZE_BYTES,
)

logger = logging.getLogger(__name__)

_client = Minio(
    MINIO_ENDPOINT,
    access_key=MINIO_ACCESS_KEY,
    secret_key=MINIO_SECRET_KEY,
    secure=MINIO_SECURE,
    region=MINIO_REGION,
)


def _build_bucket_post_url() -> str:
    """Return the browser upload URL (virtual-host style for AWS S3, path-style otherwise)."""
    scheme = "https" if MINIO_SECURE else "http"
    endpoint = MINIO_ENDPOINT.rstrip("/")
    if endpoint.startswith("http://") or endpoint.startswith("https://"):
        endpoint = endpoint.split("://", 1)[1]
    host = endpoint.split("/", 1)[0].lower()
    if host.endswith("amazonaws.com") and not host.startswith(f"{MINIO_BUCKET.lower()}."):
        return f"{scheme}://{MINIO_BUCKET}.{endpoint}"
    return f"{scheme}://{endpoint}/{MINIO_BUCKET}"


def ensure_bucket_exists():
    """
    Called once at app startup. Safe to call repeatedly.
    Under least-privilege IAM (e.g. AWS S3 in production without CreateBucket /
    ListAllMyBuckets permission), AccessDenied is logged instead of crashing boot.
    """
    try:
        if not _client.bucket_exists(MINIO_BUCKET):
            _client.make_bucket(MINIO_BUCKET)
    except S3Error as e:
        if e.code in ("AccessDenied", "Forbidden", "AllAccessDisabled"):
            logger.warning(
                "[storage_service] Skipping bucket create/check (%s) for '%s'; assuming pre-created.",
                e.code,
                MINIO_BUCKET,
            )
            return
        raise


def sanitize_file_name(file_name: str) -> str:
    """Strip directory traversal, control chars, and unsafe characters while keeping extension."""
    raw = Path(file_name or "").name
    # Strip path traversal segments and control chars
    raw = raw.replace("..", "_").replace("/", "_").replace("\\", "_")
    raw = re.sub(r"[\x00-\x1f\x7f]+", "", raw)
    raw = re.sub(r"[^\w.\- ()]+", "_", raw).strip(" .")
    if not raw:
        return "evidence.bin"
    if len(raw) > 120:
        p = Path(raw)
        suffix = p.suffix[:16]
        stem = p.stem[: 120 - len(suffix)]
        raw = f"{stem}{suffix}"
    return raw


def build_storage_key(company_id: str, evidence_item_id: str, file_name: str) -> str:
    """
    Company-scoped key prefix (tenant-isolation boundary): every object lives
    under its owning company's id.
    """
    safe_name = sanitize_file_name(file_name)
    return f"evidence/{company_id}/{evidence_item_id}/{safe_name}"


def get_presigned_post_upload(
    storage_key: str,
    mime_type: Optional[str] = None,
    max_size_bytes: int = MAX_EVIDENCE_FILE_SIZE_BYTES,
    expires_minutes: int = 15,
) -> tuple[str, dict[str, str]]:
    """
    Generate an S3 presigned POST policy enforcing exact object key and strict
    content-length-range (1 .. max_size_bytes) directly at the storage layer.
    """
    policy = PostPolicy(
        MINIO_BUCKET,
        datetime.now(timezone.utc) + timedelta(minutes=expires_minutes),
    )
    policy.add_equals_condition("key", storage_key)
    policy.add_content_length_range_condition(1, max_size_bytes)
    effective_mime = (mime_type or "").strip() or "application/octet-stream"
    policy.add_equals_condition("Content-Type", effective_mime)

    form_data = _client.presigned_post_policy(policy)
    form_data["key"] = storage_key
    form_data.setdefault("Content-Type", effective_mime)
    return _build_bucket_post_url(), form_data


def get_presigned_upload_url(storage_key: str, expires_minutes: int = 15) -> str:
    """Legacy PUT presign helper retained for compatibility."""
    return _client.presigned_put_object(
        MINIO_BUCKET,
        storage_key,
        expires=timedelta(minutes=expires_minutes),
    )


def get_presigned_download_url(storage_key: str, expires_minutes: int = 15) -> str:
    """Returns a temporary, authenticated URL for viewing/downloading a file."""
    return _client.presigned_get_object(
        MINIO_BUCKET,
        storage_key,
        expires=timedelta(minutes=expires_minutes),
    )


def delete_object(storage_key: str):
    try:
        _client.remove_object(MINIO_BUCKET, storage_key)
    except S3Error as e:
        if e.code != "NoSuchKey":
            raise


def get_object_stat(storage_key: str) -> Optional[dict]:
    """Return {'size': int, 'content_type': str | None} for an uploaded object, or None."""
    try:
        stat = _client.stat_object(MINIO_BUCKET, storage_key)
        return {
            "size": int(stat.size) if stat.size is not None else 0,
            "content_type": getattr(stat, "content_type", None),
        }
    except S3Error:
        return None


def object_exists(storage_key: str) -> bool:
    return get_object_stat(storage_key) is not None
