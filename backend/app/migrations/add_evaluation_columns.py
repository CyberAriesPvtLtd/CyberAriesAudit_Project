"""
One-time migration: Add evaluation columns to controls & audit_control tables.

Run this ONCE against your existing database:
    python -m app.migrations.add_evaluation_columns

Safe to re-run — every ALTER TABLE uses IF NOT EXISTS (via exception handling).
"""
from sqlalchemy import text
from app.database import engine


MIGRATION_STATEMENTS = [
    # ── audit_control table: dynamic evaluation columns ──
    "ALTER TABLE audit_control ADD COLUMN IF NOT EXISTS compliance_status VARCHAR",
    "ALTER TABLE audit_control ADD COLUMN IF NOT EXISTS risk_rating VARCHAR",
    "ALTER TABLE audit_control ADD COLUMN IF NOT EXISTS similar_issue BOOLEAN",

    # ── audit_control table: observation columns & AI notes ──
    "ALTER TABLE audit_control ADD COLUMN IF NOT EXISTS root_cause_analysis TEXT",
    "ALTER TABLE audit_control ADD COLUMN IF NOT EXISTS impact_analysis TEXT",
    "ALTER TABLE audit_control ADD COLUMN IF NOT EXISTS recommendation TEXT",
    "ALTER TABLE audit_control ADD COLUMN IF NOT EXISTS remediation_days INTEGER",
    "ALTER TABLE audit_control ADD COLUMN IF NOT EXISTS management_response TEXT",
    "ALTER TABLE audit_control ADD COLUMN IF NOT EXISTS ai_notes TEXT",

    # ── evidence_files table: review and feedback columns ──
    "ALTER TABLE evidence_files ADD COLUMN IF NOT EXISTS client_feedback VARCHAR",
    "ALTER TABLE evidence_files ADD COLUMN IF NOT EXISTS is_superseded BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE evidence_files ADD COLUMN IF NOT EXISTS reviewed_by VARCHAR REFERENCES \"user\"(id)",
    "ALTER TABLE evidence_files ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMP WITH TIME ZONE",
    "ALTER TABLE audit_control ALTER COLUMN evaluated_at TYPE TIMESTAMP WITH TIME ZONE",

    # ── generated_reports table: admin approval & traceability columns ──
    "ALTER TABLE generated_reports ADD COLUMN IF NOT EXISTS generated_by VARCHAR REFERENCES \"user\"(id) ON DELETE SET NULL",
    "ALTER TABLE generated_reports ADD COLUMN IF NOT EXISTS approved_by VARCHAR REFERENCES \"user\"(id) ON DELETE SET NULL",
    "ALTER TABLE generated_reports ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP WITH TIME ZONE",
]


def run_migration():
    print("[Migration] Adding evaluation columns...")
    with engine.begin() as conn:
        for stmt in MIGRATION_STATEMENTS:
            try:
                conn.execute(text(stmt))
                print(f"  [OK] {stmt}")
            except Exception as e:
                print(f"  [WARN] Migration statement skipped: {stmt} -> {e}")
    print("[Migration] Done.")


if __name__ == "__main__":
    run_migration()
