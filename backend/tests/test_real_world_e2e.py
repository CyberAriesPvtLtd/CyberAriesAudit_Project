import io
import json
import os
import re
import sys
import tempfile
import uuid
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Use an isolated temp SQLite database so no PostgreSQL server is required
_TMP_DB = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_TMP_DB.close()
os.environ["DATABASE_URL"] = f"sqlite:///{_TMP_DB.name}"


# Teach SQLAlchemy SQLite dialect how to store/load PostgreSQL ARRAY(String) columns as JSON text
@compiles(ARRAY, "sqlite")
def _compile_array_sqlite(element, compiler, **kw):
    return "TEXT"


_orig_bind_processor = ARRAY.bind_processor
_orig_result_processor = ARRAY.result_processor


def _sqlite_bind_processor(self, dialect):
    if dialect.name == "sqlite":
        def process(value):
            if value is None:
                return None
            return json.dumps(list(value))
        return process
    return _orig_bind_processor(self, dialect)


def _sqlite_result_processor(self, dialect, coltype):
    if dialect.name == "sqlite":
        def process(value):
            if value is None:
                return []
            if isinstance(value, list):
                return value
            return json.loads(value)
        return process
    return _orig_result_processor(self, dialect, coltype)


ARRAY.bind_processor = _sqlite_bind_processor
ARRAY.result_processor = _sqlite_result_processor

from app.config import ALGORITHM, SECRET_KEY
from app.database import Base
from app.database_dependency import get_db
from app.main import app
from app.models.user import User, UserRole
from app.services import report_service, storage_service
from app.utils.security import get_password_hash


@pytest.fixture(scope="module")
def e2e_env(monkeypatch_module=None):
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    # Seed one Admin user directly
    with TestingSessionLocal() as db:
        admin = User(
            id=str(uuid.uuid4()),
            name="System Admin",
            email_id="sysadmin@cyberaries-test.local",
            username="sysadmin",
            password=get_password_hash("AdminPass!123"),
            role=UserRole.ADMIN,
            company_id=None,
        )
        db.add(admin)
        db.commit()

    def _override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_get_db

    # Mock MinIO / RustFS / S3 storage calls
    mock_state = {"stat_size": 2048, "deleted_keys": []}
    orig_fns = (
        storage_service.ensure_bucket_exists,
        storage_service.get_presigned_upload_url,
        storage_service.get_presigned_post_upload,
        storage_service.get_presigned_download_url,
        storage_service.delete_object,
        storage_service.get_object_stat,
        storage_service.object_exists,
    )
    storage_service.ensure_bucket_exists = lambda: None
    storage_service.get_presigned_upload_url = lambda key, expires_minutes=15: f"https://s3.test/{key}"
    storage_service.get_presigned_post_upload = (
        lambda storage_key, mime_type=None, max_size_bytes=2 * 1024 * 1024, expires_minutes=15: (
            "https://s3.test/bucket",
            {
                "key": storage_key,
                "Content-Type": mime_type or "application/octet-stream",
                "policy": "mock-policy",
            },
        )
    )
    storage_service.get_presigned_download_url = lambda key, expires_minutes=15: f"https://s3.test/download/{key}"
    storage_service.delete_object = lambda key: mock_state["deleted_keys"].append(key)
    storage_service.get_object_stat = lambda key: {
        "size": mock_state["stat_size"],
        "content_type": "application/pdf",
    }
    storage_service.object_exists = lambda key: True

    # Isolate legacy JSON registry path so tests never touch backend/app/data/
    orig_registry_path = report_service.REPORTS_REGISTRY_PATH
    tmp_reg = tempfile.NamedTemporaryFile(suffix=".json", delete=False)
    tmp_reg.close()
    report_service.REPORTS_REGISTRY_PATH = Path(tmp_reg.name)
    report_service.GENERATED_REPORTS_CACHE.clear()

    client = TestClient(app)
    yield {"client": client, "SessionLocal": TestingSessionLocal, "mock_storage": mock_state}

    report_service.REPORTS_REGISTRY_PATH = orig_registry_path
    report_service.GENERATED_REPORTS_CACHE.clear()
    try:
        if os.path.exists(tmp_reg.name):
            os.unlink(tmp_reg.name)
        archived = Path(tmp_reg.name).with_suffix(".migrated.json")
        if archived.exists():
            archived.unlink()
    except OSError:
        pass

    app.dependency_overrides.clear()
    (
        storage_service.ensure_bucket_exists,
        storage_service.get_presigned_upload_url,
        storage_service.get_presigned_post_upload,
        storage_service.get_presigned_download_url,
        storage_service.delete_object,
        storage_service.get_object_stat,
        storage_service.object_exists,
    ) = orig_fns
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    try:
        os.unlink(_TMP_DB.name)
    except OSError:
        pass


def _login(client: TestClient, username: str, password: str) -> str:
    res = client.post("/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def _headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_unauthenticated_and_expired_jwt_rejected(e2e_env):
    client = e2e_env["client"]

    # Unauthenticated requests must return 401
    for path in [
        "/company/",
        "/user/",
        "/controls/",
        "/audit-framework/",
        "/audit-control/",
        "/evidence-files/company/fake-id",
        "/api/reports/list/fake-id",
    ]:
        resp = client.get(path)
        assert resp.status_code == 401, f"{path} returned {resp.status_code}"

    # Expired JWT must return 401
    expired_token = jwt.encode(
        {
            "sub": "nonexistent-or-expired",
            "exp": datetime.now(timezone.utc) - timedelta(minutes=5),
        },
        SECRET_KEY,
        algorithm=ALGORITHM,
    )
    resp = client.get("/company/", headers=_headers(expired_token))
    assert resp.status_code == 401

    # Invalid signature must return 401
    bad_sig = jwt.encode(
        {"sub": "sysadmin", "exp": datetime.now(timezone.utc) + timedelta(minutes=10)},
        "wrong-secret-key",
        algorithm=ALGORITHM,
    )
    assert client.get("/controls/", headers=_headers(bad_sig)).status_code == 401


def test_full_real_world_multi_tenant_audit_and_docx_report_flow(e2e_env):
    client = e2e_env["client"]
    admin_token = _login(client, "sysadmin", "AdminPass!123")

    # 1. Admin creates two unique companies
    comp_a = client.post(
        "/company/",
        json={"company_name": "Meridian Securities Pvt Ltd", "registration_no": "REG-MER-001"},
        headers=_headers(admin_token),
    )
    assert comp_a.status_code == 201, comp_a.text
    comp_a_id = comp_a.json()["id"]

    comp_b = client.post(
        "/company/",
        json={"company_name": "Vertex Clearing Corp", "registration_no": "REG-VER-002"},
        headers=_headers(admin_token),
    )
    assert comp_b.status_code == 201, comp_b.text
    comp_b_id = comp_b.json()["id"]

    # Duplicate company registration returns 409
    dup_comp = client.post(
        "/company/",
        json={"company_name": "Other Co", "registration_no": "REG-MER-001"},
        headers=_headers(admin_token),
    )
    assert dup_comp.status_code == 409

    # 2. Admin creates unique Client A, Client B, Auditor One, Auditor Two
    user_a = client.post(
        "/user/",
        json={
            "name": "Ananya Iyer",
            "email": "ananya@meridian.local",
            "username": "client_ananya",
            "password": "ClientPass!123",
            "role": "client",
            "company_id": comp_a_id,
        },
        headers=_headers(admin_token),
    )
    assert user_a.status_code == 201, user_a.text
    user_a_id = user_a.json()["id"]

    user_b = client.post(
        "/user/",
        json={
            "name": "Rohan Kapoor",
            "email": "rohan@vertex.local",
            "username": "client_rohan",
            "password": "ClientPass!456",
            "role": "client",
            "company_id": comp_b_id,
        },
        headers=_headers(admin_token),
    )
    assert user_b.status_code == 201, user_b.text

    auditor_1 = client.post(
        "/user/",
        json={
            "name": "Vikram Mehta",
            "email": "vikram@cyberaries-test.local",
            "username": "auditor_vikram",
            "password": "AuditorPass!123",
            "role": "auditor",
        },
        headers=_headers(admin_token),
    )
    assert auditor_1.status_code == 201, auditor_1.text
    auditor_1_id = auditor_1.json()["id"]

    auditor_2 = client.post(
        "/user/",
        json={
            "name": "Meera Nair",
            "email": "meera@cyberaries-test.local",
            "username": "auditor_meera",
            "password": "AuditorPass!456",
            "role": "auditor",
        },
        headers=_headers(admin_token),
    )
    assert auditor_2.status_code == 201, auditor_2.text
    auditor_2_id = auditor_2.json()["id"]

    # 3. Admin creates a SEBI CSCRF master control
    ctrl = client.post(
        "/controls/",
        json={
            "control_id": "SEBI-GV-01",
            "framework_rules": ["GV.PO.S1", "GV.RM.S2"],
            "control_desc": "Maintain Board-approved Cybersecurity and Cyber Resilience Policy.",
            "audit_type": "SEBI CSCRF",
            "audit_category": "Governance",
            "audit_subcategory": "Policy Framework",
            "control_domain": "Govern (GV)",
            "primary_evidence": ["Board Approved CSCRF Policy.pdf"],
            "secondary_evidence": ["Annual Review Minutes.pdf"],
            "system_entity": "RE Information Security",
            "cia_classification": "Confidentiality, Integrity",
            "test_procedure": "Verify signed policy and board approval minutes.",
        },
        headers=_headers(admin_token),
    )
    assert ctrl.status_code == 201, ctrl.text
    ctrl_id = ctrl.json()["id"]

    # Verify GET /controls/{id} works
    assert client.get(f"/controls/{ctrl_id}", headers=_headers(admin_token)).status_code == 200

    # 4. Admin creates Frameworks for Meridian (auditor_1) and Vertex (auditor_2)
    fw_a = client.post(
        "/audit-framework/",
        json={
            "audit_type": "SEBI CSCRF",
            "audit_category": "Governance",
            "audit_subcategory": "Policy",
            "audit_name": "Meridian CSCRF FY26",
            "target_fy": "FY 2025-26",
            "status": "In Progress",
            "companyID": comp_a_id,
            "assigned_auditors": [auditor_1_id],
        },
        headers=_headers(admin_token),
    )
    assert fw_a.status_code == 201, fw_a.text
    fw_a_id = fw_a.json()["id"]
    # Option B: new audit always starts as Pending even if caller sends another status
    assert fw_a.json()["status"] == "Pending"
    # Manual status override via PUT is ignored for now
    override_res = client.put(
        f"/audit-framework/{fw_a_id}",
        json={"status": "Completed"},
        headers=_headers(admin_token),
    )
    assert override_res.status_code == 200, override_res.text
    assert override_res.json()["status"] == "Pending"

    fw_b = client.post(
        "/audit-framework/",
        json={
            "audit_type": "SEBI CSCRF",
            "audit_name": "Vertex CSCRF FY26",
            "target_fy": "FY 2025-26",
            "status": "In Progress",
            "companyID": comp_b_id,
            "assigned_auditors": [auditor_2_id],
        },
        headers=_headers(admin_token),
    )
    assert fw_b.status_code == 201, fw_b.text
    fw_b_id = fw_b.json()["id"]

    # Admin attaches control to each framework
    ac_a = client.post(
        "/audit-control/",
        json={
            "status": "Pending Review",
            "assigned_to": auditor_1_id,
            "framework_id": fw_a_id,
            "control_id": ctrl_id,
        },
        headers=_headers(admin_token),
    )
    assert ac_a.status_code == 201, ac_a.text
    ac_a_id = ac_a.json()["id"]
    # Control still Pending Review -> framework remains Pending
    assert client.get(f"/audit-framework/{fw_a_id}", headers=_headers(admin_token)).json()["status"] == "Pending"

    ac_b = client.post(
        "/audit-control/",
        json={
            "status": "Pending Review",
            "assigned_to": auditor_2_id,
            "framework_id": fw_b_id,
            "control_id": ctrl_id,
        },
        headers=_headers(admin_token),
    )
    assert ac_b.status_code == 201, ac_b.text
    ac_b_id = ac_b.json()["id"]

    # Login unique non-admin actors
    client_a_tok = _login(client, "client_ananya", "ClientPass!123")
    client_b_tok = _login(client, "client_rohan", "ClientPass!456")
    aud_1_tok = _login(client, "auditor_vikram", "AuditorPass!123")

    # 5. Strict RBAC cross-tenant & role checks
    # Client A only sees own company in list, never Vertex
    assert [c["id"] for c in client.get("/company/", headers=_headers(client_a_tok)).json()] == [comp_a_id]
    assert [c["id"] for c in client.get("/company/", headers=_headers(aud_1_tok)).json()] == [comp_a_id]
    assert client.get(f"/company/{comp_a_id}", headers=_headers(client_a_tok)).status_code == 200
    assert client.get(f"/company/{comp_b_id}", headers=_headers(client_a_tok)).status_code == 403
    assert client.get(f"/audit-framework/company/{comp_b_id}", headers=_headers(client_a_tok)).status_code == 403
    assert client.get(f"/audit-control/framework/{fw_b_id}", headers=_headers(client_a_tok)).status_code == 403
    # Client A cannot create controls or evaluate controls
    assert client.post("/controls/", json={"control_id": "X"}, headers=_headers(client_a_tok)).status_code == 403
    assert client.patch(
        f"/audit-control/{ac_a_id}/evaluate",
        json={"compliance_status": "Compliant"},
        headers=_headers(client_a_tok),
    ).status_code == 403
    # Auditor 1 cannot access Vertex (assigned to Auditor 2)
    assert client.get(f"/company/{comp_b_id}", headers=_headers(aud_1_tok)).status_code == 403
    assert client.get(f"/audit-framework/{fw_b_id}", headers=_headers(aud_1_tok)).status_code == 403
    assert client.get(f"/audit-control/{ac_b_id}", headers=_headers(aud_1_tok)).status_code == 403

    # 6. Client A uploads evidence (presign POST -> confirm)
    # Disallowed extension, mismatched MIME, and >2 MB size must be rejected at presign
    assert client.post(
        f"/evidence-files/presign?company_id={comp_a_id}",
        json={"file_name": "malware.exe", "mime_type": "application/octet-stream", "file_size": 1024},
        headers=_headers(client_a_tok),
    ).status_code == 400
    assert client.post(
        f"/evidence-files/presign?company_id={comp_a_id}",
        json={"file_name": "fake.pdf", "mime_type": "image/png", "file_size": 1024},
        headers=_headers(client_a_tok),
    ).status_code == 400
    assert client.post(
        f"/evidence-files/presign?company_id={comp_a_id}",
        json={"file_name": "huge_policy.pdf", "mime_type": "application/pdf", "file_size": (2 * 1024 * 1024) + 1},
        headers=_headers(client_a_tok),
    ).status_code == 413

    presign_1 = client.post(
        f"/evidence-files/presign?company_id={comp_a_id}",
        json={"file_name": "draft_policy.pdf", "mime_type": "application/pdf", "file_size": 2048},
        headers=_headers(client_a_tok),
    )
    assert presign_1.status_code == 200, presign_1.text
    p1 = presign_1.json()
    assert p1["upload_method"] == "POST"
    assert p1["upload_fields"]["key"] == p1["storage_key"]
    assert p1["max_file_size_bytes"] == 2 * 1024 * 1024

    # Oversized object uploaded directly to S3 bypassing UI/presign must be deleted & rejected at confirm
    e2e_env["mock_storage"]["stat_size"] = (3 * 1024 * 1024)
    oversized_confirm = client.post(
        f"/evidence-files/confirm/{p1['evidence_item_id']}",
        json={
            "file_name": "draft_policy.pdf",
            "storage_key": p1["storage_key"],
            "file_size": 1024,  # untrusted client claim
            "mime_type": "application/pdf",
            "uploaded_by": user_a_id,
            "company_id": comp_a_id,
            "audit_control_id": ac_a_id,
        },
        headers=_headers(client_a_tok),
    )
    assert oversized_confirm.status_code == 413, oversized_confirm.text
    assert p1["storage_key"] in e2e_env["mock_storage"]["deleted_keys"]
    e2e_env["mock_storage"]["stat_size"] = 2048

    # Cross-tenant presign attempt must fail with 403
    assert client.post(
        f"/evidence-files/presign?company_id={comp_b_id}",
        json={"file_name": "hack.pdf", "mime_type": "application/pdf"},
        headers=_headers(client_a_tok),
    ).status_code == 403

    # Bad storage_key prefix during confirm must be rejected (400/403)
    bad_confirm = client.post(
        f"/evidence-files/confirm/{p1['evidence_item_id']}",
        json={
            "file_name": "draft_policy.pdf",
            "storage_key": f"evidence/{comp_b_id}/wrong/draft_policy.pdf",
            "file_size": 1024,
            "mime_type": "application/pdf",
            "uploaded_by": user_a_id,
            "company_id": comp_a_id,
            "audit_control_id": ac_a_id,
        },
        headers=_headers(client_a_tok),
    )
    assert bad_confirm.status_code in (400, 403)

    # Valid confirm
    confirm_1 = client.post(
        f"/evidence-files/confirm/{p1['evidence_item_id']}",
        json={
            "file_name": "draft_policy.pdf",
            "storage_key": p1["storage_key"],
            "file_size": 2048,
            "mime_type": "application/pdf",
            "uploaded_by": user_a_id,
            "company_id": comp_a_id,
            "audit_control_id": ac_a_id,
        },
        headers=_headers(client_a_tok),
    )
    assert confirm_1.status_code == 201, confirm_1.text
    ev1_id = confirm_1.json()["evidence"]["id"]

    # Client cannot reject/approve own evidence
    assert client.put(
        f"/evidence-files/{ev1_id}",
        json={"status": "Approved"},
        headers=_headers(client_a_tok),
    ).status_code == 403

    # Auditor 1 rejects draft_policy.pdf with feedback
    rej = client.put(
        f"/evidence-files/{ev1_id}",
        json={
            "status": "Rejected",
            "client_feedback": "Missing board approval signature page.",
            "reviewed_by": auditor_1_id,
        },
        headers=_headers(aud_1_tok),
    )
    assert rej.status_code == 200, rej.text
    assert rej.json()["status"] == "Rejected"
    assert rej.json()["client_feedback"] == "Missing board approval signature page."

    # Client sees rejection note, deletes old evidence, uploads signed version
    links = client.get(f"/evidence-files/audit-control/{ac_a_id}", headers=_headers(client_a_tok))
    assert links.status_code == 200
    assert links.json()[0]["evidence_item"]["client_feedback"] == "Missing board approval signature page."

    assert client.delete(f"/evidence-files/{ev1_id}", headers=_headers(client_a_tok)).status_code == 200

    presign_2 = client.post(
        f"/evidence-files/presign?company_id={comp_a_id}",
        json={"file_name": "signed_cscrf_policy.pdf", "mime_type": "application/pdf"},
        headers=_headers(client_a_tok),
    ).json()
    confirm_2 = client.post(
        f"/evidence-files/confirm/{presign_2['evidence_item_id']}",
        json={
            "file_name": "signed_cscrf_policy.pdf",
            "storage_key": presign_2["storage_key"],
            "file_size": 4096,
            "mime_type": "application/pdf",
            "uploaded_by": user_a_id,
            "company_id": comp_a_id,
            "audit_control_id": ac_a_id,
        },
        headers=_headers(client_a_tok),
    )
    assert confirm_2.status_code == 201
    ev2_id = confirm_2.json()["evidence"]["id"]

    # Auditor 1 approves signed_cscrf_policy.pdf
    appr = client.put(
        f"/evidence-files/{ev2_id}",
        json={"status": "Approved", "reviewed_by": auditor_1_id},
        headers=_headers(aud_1_tok),
    )
    assert appr.status_code == 200

    # Client CANNOT delete/supersede already Approved evidence
    assert client.delete(
        f"/evidence-files/{ev2_id}",
        headers=_headers(client_a_tok),
    ).status_code == 403

    # 7. Auditor runs AI synthesis -> persists ai_notes cleanly in DB
    synth = client.post(
        f"/audit-control/{ac_a_id}/ai-synthesize",
        json={"raw_note": "Policy signed, review schedule pending Q4 update", "compliance_status": "Partially Compliant"},
        headers=_headers(aud_1_tok),
    )
    assert synth.status_code == 200, synth.text
    synth_json = synth.json()
    assert synth_json["success"] is True
    assert synth_json["remediation_days"] == 30

    reloaded_ac = client.get(f"/audit-control/{ac_a_id}", headers=_headers(aud_1_tok)).json()
    assert reloaded_ac["ai_notes"] == synth_json["report_note"]

    # 8. Auditor edits final auditor_notes & evaluates control
    final_auditor_note = "Final Auditor Finding: Signed policy verified; quarterly review cadence awaits committee sign-off."
    final_recommendation = "Configure calendar-driven governance review workflow."
    eval_res = client.patch(
        f"/audit-control/{ac_a_id}/evaluate",
        json={
            "compliance_status": "Partially Compliant",
            "risk_rating": "Medium",
            "similar_issue": False,
            "root_cause_analysis": "Quarterly policy review tracker not yet automated.",
            "impact_analysis": "Potential delay in tracking policy amendments.",
            "recommendation": final_recommendation,
            "remediation_days": 30,
            "management_response": "CISO team scheduled Q4 committee review.",
            "auditor_notes": final_auditor_note,
        },
        headers=_headers(aud_1_tok),
    )
    assert eval_res.status_code == 200, eval_res.text
    # Option B: 100% evaluated without an approved report MUST stay "In Progress"
    assert client.get(f"/audit-framework/{fw_a_id}", headers=_headers(aud_1_tok)).json()["status"] == "In Progress"
    assert client.get(f"/audit-framework/{fw_a_id}", headers=_headers(client_a_tok)).json()["status"] == "In Progress"
    assert client.get(f"/audit-framework/{fw_a_id}", headers=_headers(admin_token)).json()["status"] == "In Progress"

    # 9. Preview & generate DOCX report; inspect actual Word XML contents
    preview = client.get(f"/api/reports/preview/{fw_a_id}", headers=_headers(aud_1_tok))
    assert preview.status_code == 200, preview.text
    assert preview.json()["summary"]["company_name"] == "Meridian Securities Pvt Ltd"
    assert preview.json()["rows"][0]["cia"] == "C, I"
    assert preview.json()["rows"][0]["description"] != final_auditor_note
    # On Partially Compliant / Non-Compliant, Section C recommendation takes priority over auditor_notes
    assert preview.json()["rows"][0]["recommendation"] == final_recommendation

    gen = client.post(f"/api/reports/generate/{fw_a_id}", headers=_headers(aud_1_tok))
    assert gen.status_code == 200, gen.text
    rep_id = gen.json()["report"]["id"]
    assert gen.json()["report"]["generated_by"] == auditor_1_id
    assert gen.json()["evaluation_summary"]["all_controls_evaluated"] is True
    # Draft report alone does NOT mark the audit Completed
    assert client.get(f"/audit-framework/{fw_a_id}", headers=_headers(aud_1_tok)).json()["status"] == "In Progress"

    # Before admin approves: CLIENT MUST NOT see/preview/download Draft reports
    assert client.get(f"/api/reports/list/{fw_a_id}", headers=_headers(client_a_tok)).json() == []
    assert client.get(f"/api/reports/preview/{fw_a_id}", headers=_headers(client_a_tok)).status_code == 403
    assert client.get(f"/api/reports/download/{fw_a_id}", headers=_headers(client_a_tok)).status_code == 403
    # Summary hides draft counts from clients
    client_summary = client.get(f"/api/reports/summary/{fw_a_id}", headers=_headers(client_a_tok)).json()
    assert client_summary["draft_count"] == 0
    assert client_summary["has_approved_report"] is False

    # Before admin approves: BOTH Auditor and Admin CAN list, preview, and download Draft reports
    assert len(client.get(f"/api/reports/list/{fw_a_id}", headers=_headers(aud_1_tok)).json()) == 1
    assert len(client.get(f"/api/reports/list/{fw_a_id}", headers=_headers(admin_token)).json()) == 1
    assert client.get(f"/api/reports/preview/{fw_a_id}", headers=_headers(admin_token)).status_code == 200
    assert client.get(f"/api/reports/download/{fw_a_id}", headers=_headers(admin_token)).status_code == 200
    admin_summary = client.get(f"/api/reports/summary/{fw_a_id}", headers=_headers(admin_token)).json()
    assert admin_summary["ready_for_approval"] is True
    assert admin_summary["evaluated_controls"] == 1
    assert admin_summary["total_controls"] == 1

    # Auditor CANNOT approve/release a report (Admin only)
    assert client.put(
        f"/api/reports/{fw_a_id}/{rep_id}/status",
        json={"status": "Approved"},
        headers=_headers(aud_1_tok),
    ).status_code == 403

    # Admin CANNOT approve a report with an invalid status
    assert client.put(
        f"/api/reports/{fw_a_id}/{rep_id}/status",
        json={"status": "Published"},
        headers=_headers(admin_token),
    ).status_code == 400

    # Admin CANNOT approve a partial report (fw_b_id still has unevaluated ac_b_id -> 409)
    gen_b = client.post(f"/api/reports/generate/{fw_b_id}", headers=_headers(admin_token))
    assert gen_b.status_code == 200, gen_b.text
    rep_b_id = gen_b.json()["report"]["id"]
    assert gen_b.json()["evaluation_summary"]["all_controls_evaluated"] is False
    partial_appr = client.put(
        f"/api/reports/{fw_b_id}/{rep_b_id}/status",
        json={"status": "Approved"},
        headers=_headers(admin_token),
    )
    assert partial_appr.status_code == 409, partial_appr.text
    assert client.delete(f"/api/reports/{fw_b_id}/{rep_b_id}", headers=_headers(admin_token)).status_code == 200

    dl = client.get(f"/api/reports/download/{fw_a_id}", headers=_headers(aud_1_tok))
    assert dl.status_code == 200
    assert "wordprocessingml.document" in dl.headers["content-type"]

    with zipfile.ZipFile(io.BytesIO(dl.content)) as zf:
        xml = zf.read("word/document.xml").decode("utf-8")
        all_xml = "\n".join(
            zf.read(name).decode("utf-8", errors="ignore")
            for name in zf.namelist()
            if name.endswith(".xml")
        )
        assert "Meridian CSCRF FY26" in xml
        assert "Meridian Securities Pvt Ltd" in all_xml
        assert final_recommendation in xml
        assert "C, I" in xml
        assert "Confidentiality, Integrity" not in xml
        # Ensure no unreplaced template placeholders remain
        leftover_placeholders = re.findall(r"\{\{[^{}]+\}\}", all_xml)
        assert not leftover_placeholders, f"Unreplaced DOCX placeholders: {leftover_placeholders}"

    # Admin approves the fully evaluated report -> now client A CAN see/download; client B still gets 403
    approve_res = client.put(
        f"/api/reports/{fw_a_id}/{rep_id}/status",
        json={"status": "Approved"},
        headers=_headers(admin_token),
    )
    assert approve_res.status_code == 200, approve_res.text
    assert approve_res.json()["report"]["approved_by"] is not None
    assert approve_res.json()["report"]["approved_by_name"] is not None
    assert approve_res.json()["report"]["approved_at"] is not None
    # Option B: once admin approves the report (and all controls are evaluated), all portals see Completed
    assert approve_res.json()["framework_status"] == "Completed"
    assert client.get(f"/audit-framework/{fw_a_id}", headers=_headers(aud_1_tok)).json()["status"] == "Completed"
    assert client.get(f"/audit-framework/{fw_a_id}", headers=_headers(admin_token)).json()["status"] == "Completed"
    assert client.get(f"/audit-framework/{fw_a_id}", headers=_headers(client_a_tok)).json()["status"] == "Completed"
    assert len(client.get(f"/api/reports/list/{fw_a_id}", headers=_headers(client_a_tok)).json()) == 1
    assert len(client.get(f"/api/reports/list/{fw_a_id}", headers=_headers(admin_token)).json()) == 1
    assert client.get(f"/api/reports/download/{fw_a_id}", headers=_headers(admin_token)).status_code == 200
    assert client.get(f"/api/reports/download/{fw_a_id}", headers=_headers(client_b_tok)).status_code == 403

    # Auditor CANNOT delete an Admin-approved report
    assert client.delete(f"/api/reports/{fw_a_id}/{rep_id}", headers=_headers(aud_1_tok)).status_code == 403

    # Re-evaluating invalidates report cache -> updated note must appear on next download
    updated_note = "Updated Finding: Control upgraded to Compliant after committee minutes uploaded."
    eval_2 = client.patch(
        f"/audit-control/{ac_a_id}/evaluate",
        json={
            "compliance_status": "Compliant",
            "risk_rating": "Low",
            "similar_issue": False,
            "auditor_notes": updated_note,
        },
        headers=_headers(aud_1_tok),
    )
    assert eval_2.status_code == 200
    dl_2 = client.get(f"/api/reports/download/{fw_a_id}", headers=_headers(client_a_tok))
    assert dl_2.status_code == 200
    with zipfile.ZipFile(io.BytesIO(dl_2.content)) as zf:
        xml_2 = zf.read("word/document.xml").decode("utf-8")
        assert updated_note in xml_2
    # On-demand download after cache invalidation must NOT create a ghost Draft row
    assert len(client.get(f"/api/reports/list/{fw_a_id}", headers=_headers(aud_1_tok)).json()) == 1

    # Admin revoking an approved report reverts it to Draft, locks client access, and flips status to In Progress
    revoke_res = client.put(
        f"/api/reports/{fw_a_id}/{rep_id}/status",
        json={"status": "Draft"},
        headers=_headers(admin_token),
    )
    assert revoke_res.status_code == 200, revoke_res.text
    assert revoke_res.json()["report"]["approved_by"] is None
    assert revoke_res.json()["report"]["approved_at"] is None
    assert revoke_res.json()["framework_status"] == "In Progress"
    assert client.get(f"/api/reports/download/{fw_a_id}", headers=_headers(client_a_tok)).status_code == 403

    # Admin re-approves then deletes the approved report -> framework status reverts back to In Progress
    assert client.put(
        f"/api/reports/{fw_a_id}/{rep_id}/status",
        json={"status": "Approved"},
        headers=_headers(admin_token),
    ).status_code == 200
    del_rep = client.delete(f"/api/reports/{fw_a_id}/{rep_id}", headers=_headers(admin_token))
    assert del_rep.status_code == 200, del_rep.text
    assert del_rep.json()["framework_status"] == "In Progress"
    assert client.get(f"/audit-framework/{fw_a_id}", headers=_headers(admin_token)).json()["status"] == "In Progress"

    # Draft save (is_draft=True) must keep a pending control "In Progress", NOT "Completed"
    draft_eval = client.patch(
        f"/audit-control/{ac_b_id}/evaluate",
        json={"compliance_status": "Compliant", "is_draft": True},
        headers=_headers(admin_token),
    )
    assert draft_eval.status_code == 200, draft_eval.text
    assert draft_eval.json()["status"] == "In Progress"

    # Draft version numbers must never collide after deleting an earlier version
    v1 = client.post(f"/api/reports/generate/{fw_a_id}", headers=_headers(aud_1_tok)).json()["report"]
    assert "(Draft v1)" in v1["name"]
    import time
    time.sleep(0.01)
    v2 = client.post(f"/api/reports/generate/{fw_a_id}", headers=_headers(aud_1_tok)).json()["report"]
    assert "(Draft v2)" in v2["name"]
    assert client.delete(f"/api/reports/{fw_a_id}/{v1['id']}", headers=_headers(aud_1_tok)).status_code == 200
    time.sleep(0.01)
    v3 = client.post(f"/api/reports/generate/{fw_a_id}", headers=_headers(aud_1_tok)).json()["report"]
    assert "(Draft v3)" in v3["name"]

    # Deleting missing report returns 404
    assert client.delete(f"/api/reports/{fw_a_id}/missing-report-id", headers=_headers(aud_1_tok)).status_code == 404

    # Verify idempotent legacy JSON -> DB migration helper
    from app.config import GEMINI_MODEL
    assert GEMINI_MODEL == "gemini-3.8-flash"
    legacy_payload = {
        fw_a_id: [
            {
                "id": "REP-LEGACY-001",
                "name": "Legacy Report v1.docx",
                "filename": "Legacy_Report.docx",
                "period": "FY 2025-26",
                "status": "Draft",
                "date": "2026-01-10",
                "framework_id": fw_a_id,
                "frameworkId": fw_a_id,
                "download_url": f"/api/reports/download/{fw_a_id}",
            }
        ]
    }
    report_service.REPORTS_REGISTRY_PATH.write_text(json.dumps(legacy_payload), encoding="utf-8")
    with e2e_env["SessionLocal"]() as db:
        assert report_service.migrate_json_registry_to_db(db) == 1
        assert report_service.migrate_json_registry_to_db(db) == 0
        migrated = report_service.get_framework_reports(db, fw_a_id)
        assert any(r["id"] == "REP-LEGACY-001" for r in migrated)
        # Deleting a migrated report must stay deleted even after restart re-runs migration
        assert report_service.delete_report(db, fw_a_id, "REP-LEGACY-001") is True
        assert report_service.migrate_json_registry_to_db(db) == 0
        assert not any(r["id"] == "REP-LEGACY-001" for r in report_service.get_framework_reports(db, fw_a_id))

    # 10. Real-world password change check
    pwd_res = client.put(
        f"/auth/change-password/{user_a_id}",
        json={"current_password": "ClientPass!123", "new_password": "NewClientPass!789"},
        headers=_headers(client_a_tok),
    )
    assert pwd_res.status_code == 200, pwd_res.text
    assert client.post("/auth/login", json={"username": "client_ananya", "password": "ClientPass!123"}).status_code == 401
    _login(client, "client_ananya", "NewClientPass!789")


def test_real_excel_seed_report_controls_and_docx_defaults(e2e_env):
    """Verify all real controls/*.xlsx and report_control/*.xlsx match 1-to-1 and obey status precedence."""
    from app.models.controls import Controls
    from app.utils.seed_controls import seed_controls
    from app.utils.seed_report_controls import seed_report_controls

    SessionLocal = e2e_env["SessionLocal"]
    client = e2e_env["client"]
    admin_token = _login(client, "sysadmin", "AdminPass!123")

    with SessionLocal() as db:
        ctrl_stats = seed_controls(db)
        assert ctrl_stats["parsed"] > 0
        rep_stats = seed_report_controls(db)
        assert rep_stats["parsed"] == 1235, rep_stats
        assert rep_stats["unmatched"] == 0, rep_stats

        # Re-running seed_controls MUST NOT wipe report metadata
        aif_self = (
            db.query(Controls)
            .filter(
                Controls.audit_category == "AIF",
                Controls.audit_subcategory == "Self-Certified",
            )
            .order_by(Controls.control_id.asc())
            .first()
        )
        assert aif_self is not None
        assert aif_self.report_desc
        assert aif_self.system_entity
        assert aif_self.cia_classification
        assert aif_self.test_procedure
        assert aif_self.default_root_cause
        assert aif_self.default_impact
        assert aif_self.default_recommendation
        assert aif_self.default_remediation_days == 10
        assert aif_self.default_management_response
        assert aif_self.report_evidence_required
        saved_sys = aif_self.system_entity
        saved_desc = aif_self.report_desc
        saved_id = aif_self.id

        # Second pass of seed_controls leaves report fields untouched
        seed_controls(db)
        db.refresh(aif_self)
        assert aif_self.system_entity == saved_sys
        assert aif_self.report_desc == saved_desc

        # Also check PMS Small-Size (duplicate Col 17) synced cleanly without corruption
        pms_small_count = (
            db.query(Controls)
            .filter(
                Controls.audit_category == "PMS",
                Controls.audit_subcategory == "Small-Size",
                Controls.report_desc.isnot(None),
            )
            .count()
        )
        assert pms_small_count == 258

        # Check PMS Medium-Size PR.IP.S15 rows received the corrected DAST/SAST test cases
        pr_ip_rows = (
            db.query(Controls)
            .filter(
                Controls.audit_category == "PMS",
                Controls.audit_subcategory == "Medium-Size",
                Controls.control_id.like("%PR.IP.S15%"),
            )
            .all()
        )
        assert any("DAST" in (r.test_procedure or "") for r in pr_ip_rows)

        # Check ControlsResponse exposes created_at and report_desc cleanly
        api_ctrl = client.get(f"/controls/{saved_id}", headers=_headers(admin_token))
        assert api_ctrl.status_code == 200
        body = api_ctrl.json()
        assert body["created_at"] is not None
        assert body["report_desc"] == saved_desc
        assert body["system_entity"] == saved_sys

        # Build a framework using aif_self to verify Compliant defaults vs Non-Compliant isolation
        comp = client.post(
            "/company/",
            json={"company_name": "Default Check AIF", "registration_no": "REG-DEF-999"},
            headers=_headers(admin_token),
        ).json()
        fw = client.post(
            "/audit-framework/",
            json={
                "audit_type": "CSCRF",
                "audit_category": "AIF",
                "audit_subcategory": "Self-Certified",
                "audit_name": "Default Baseline Audit",
                "target_fy": "FY 2025-26",
                "status": "In Progress",
                "companyID": comp["id"],
            },
            headers=_headers(admin_token),
        ).json()
        # Use our specific control row
        ac_res = client.post(
            "/audit-control/",
            json={
                "status": "Pending Review",
                "framework_id": fw["id"],
                "control_id": saved_id,
            },
            headers=_headers(admin_token),
        )
        assert ac_res.status_code == 201
        ac_id = ac_res.json()["id"]

        # Assign an auditor to test auditor preview/download and strict CIA shortform
        aud_def = client.post(
            "/user/",
            json={
                "name": "Report Test Auditor",
                "email": "reptest_aud@cyberaries-test.local",
                "username": "reptest_aud",
                "password": "AuditorPass!999",
                "role": "auditor",
            },
            headers=_headers(admin_token),
        ).json()
        client.put(
            f"/audit-framework/{fw['id']}",
            json={"assigned_auditors": [aud_def["id"]]},
            headers=_headers(admin_token),
        )
        aud_def_tok = _login(client, "reptest_aud", "AuditorPass!999")

        # 1) Compliant with blank auditor fields -> uses Excel default_* + report_desc + report_evidence_required + short CIA
        assert client.patch(
            f"/audit-control/{ac_id}/evaluate",
            json={"compliance_status": "Compliant"},
            headers=_headers(aud_def_tok),
        ).status_code == 200
        prev_comp = client.get(f"/api/reports/preview/{fw['id']}", headers=_headers(aud_def_tok)).json()
        target_row = next(r for r in prev_comp["rows"] if r["description"] == saved_desc)
        assert target_row["root_cause"] == aif_self.default_root_cause
        assert target_row["impact"] == aif_self.default_impact
        assert target_row["recommendation"] == aif_self.default_recommendation
        assert target_row["days"] == "10 Days"
        assert target_row["management_response"] == aif_self.default_management_response
        assert target_row["evidence"] == aif_self.report_evidence_required
        assert target_row["cia"] in {"C", "I", "A", "C, I", "C, A", "I, A", "C, I, A"}
        assert "Confidentiality" not in target_row["cia"]
        assert "Integrity" not in target_row["cia"]
        assert "Availability" not in target_row["cia"]
        assert target_row["system"] == aif_self.system_entity

        # Render DOCX and verify XML succeeds with zero unresolved placeholders
        dl_comp = client.get(f"/api/reports/download/{fw['id']}", headers=_headers(aud_def_tok))
        assert dl_comp.status_code == 200
        with zipfile.ZipFile(io.BytesIO(dl_comp.content)) as zf:
            all_xml = "\n".join(
                zf.read(n).decode("utf-8", errors="ignore")
                for n in zf.namelist()
                if n.endswith(".xml")
            )
            assert not re.findall(r"\{\{[^{}]+\}\}", all_xml)

        # 1b) When auditor_notes is entered on Compliant, Description stays report_desc and Recommendations shows auditor_notes
        custom_note = "Auditor verified annual board sign-off and confirmed renewal reminder is active."
        assert client.patch(
            f"/audit-control/{ac_id}/evaluate",
            json={"compliance_status": "Compliant", "auditor_notes": custom_note},
            headers=_headers(aud_def_tok),
        ).status_code == 200
        prev_custom = client.get(f"/api/reports/preview/{fw['id']}", headers=_headers(aud_def_tok)).json()
        custom_row = next(r for r in prev_custom["rows"] if r["description"] == saved_desc)
        assert custom_row["description"] == saved_desc
        assert custom_row["recommendation"] == custom_note

        # 2) Non-Compliant with blank auditor fields -> MUST NOT leak Compliant default_* or 10 Days!
        assert client.patch(
            f"/audit-control/{ac_id}/evaluate",
            json={"compliance_status": "Non-Compliant", "auditor_notes": None},
            headers=_headers(aud_def_tok),
        ).status_code == 200
        prev_nc = client.get(f"/api/reports/preview/{fw['id']}", headers=_headers(aud_def_tok)).json()
        nc_row = next(r for r in prev_nc["rows"] if r["description"] == saved_desc)
        assert nc_row["root_cause"] != aif_self.default_root_cause
        assert nc_row["impact"] != aif_self.default_impact
        assert nc_row["recommendation"] != aif_self.default_recommendation
        assert nc_row["days"] == "45 Days"
        assert nc_row["management_response"] != aif_self.default_management_response

        # 3) Editing Controls.report_desc invalidates cached DOCX immediately
        assert client.put(
            f"/controls/{saved_id}",
            json={"report_desc": "Edited Canonical Control Title"},
            headers=_headers(admin_token),
        ).status_code == 200
        dl_updated = client.get(f"/api/reports/download/{fw['id']}", headers=_headers(aud_def_tok))
        assert dl_updated.status_code == 200
        with zipfile.ZipFile(io.BytesIO(dl_updated.content)) as zf:
            doc_xml = zf.read("word/document.xml").decode("utf-8")
            assert "Edited Canonical Control Title" in doc_xml

